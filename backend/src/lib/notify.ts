import { env } from "./env";
import { q } from "./db";
import { sendSms, smsEnabled } from "./sms";

// Every message the platform sends goes through here and is written to notification_log, so the
// admin "Outbox" page shows exactly what was sent (or would have been sent without keys).

type LogEntry = {
  channel: "push" | "telegram" | "sms" | "sms_simulated" | "console";
  recipient: string;
  title?: string;
  body: string;
  data?: Record<string, string>;
  ok: boolean;
  error?: string;
};

async function log(e: LogEntry) {
  await q(
    "insert into notification_log (channel, recipient, title, body, data, ok, error) values ($1,$2,$3,$4,$5,$6,$7)",
    [e.channel, e.recipient, e.title ?? null, e.body, e.data ? JSON.stringify(e.data) : null, e.ok, e.error ?? null],
  );
  if (!e.ok || e.channel === "console" || e.channel === "sms_simulated") {
    console.log(`[notify:${e.channel}] → ${e.recipient}: ${e.title ? e.title + " — " : ""}${e.body}${e.error ? " (" + e.error + ")" : ""}`);
  }
}

// ── Firebase Cloud Messaging ────────────────────────────────────────────────
let messagingPromise: Promise<import("firebase-admin/messaging").Messaging | null> | null = null;

function messaging() {
  if (!messagingPromise) {
    messagingPromise = (async () => {
      if (!env.firebaseServiceAccount) return null;
      try {
        const { initializeApp, getApps, cert } = await import("firebase-admin/app");
        const { getMessaging } = await import("firebase-admin/messaging");
        const app = getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(env.firebaseServiceAccount)) });
        return getMessaging(app);
      } catch (e) {
        console.error("[notify] Firebase init failed:", (e as Error).message);
        return null;
      }
    })();
  }
  return messagingPromise;
}

export type PushMessage = {
  title: string;
  body: string;
  /** kind drives what the app opens: trip_prompt | trip_alert | sos_nearby | sos_update | story_status */
  data: Record<string, string> & { kind: string };
};

/**
 * In-app inbox: every notice is stored so the app can show it in the bell list even without Firebase
 * (the app polls /api/me/notices). Returns the notice id, which also rides along in the push.
 */
export async function noticeToUser(userId: string, kind: string, title: string, body: string, data: Record<string, string> = {}) {
  const rows = await q<{ id: string }>(
    "insert into app_notice (user_id, kind, title, body, data) values ($1,$2,$3,$4,$5) returning id",
    [userId, kind, title, body, JSON.stringify(data)],
  );
  return rows[0].id;
}

export async function pushToUser(userId: string, msg: PushMessage): Promise<boolean> {
  // Trip prompts are already scheduled on the phone itself; everything else also goes to the inbox.
  if (msg.data.kind !== "trip_prompt") {
    const { kind, ...rest } = msg.data;
    msg = { ...msg, data: { ...msg.data, noticeId: await noticeToUser(userId, kind, msg.title, msg.body, rest) } };
  }
  const rows = await q<{ fcm_token: string | null }>("select fcm_token from app_profile where user_id = $1", [userId]);
  const token = rows[0]?.fcm_token;
  const m = await messaging();
  if (!token || !m) {
    await log({ channel: "console", recipient: `user:${userId}`, title: msg.title, body: msg.body, data: msg.data, ok: true,
      error: !token ? "no device token" : "push not configured" });
    return false;
  }
  try {
    await m.send({
      token,
      notification: { title: msg.title, body: msg.body },
      data: msg.data,
      android: { priority: "high", notification: { channelId: msg.data.kind.startsWith("sos") || msg.data.kind === "trip_prompt" ? "alen_urgent" : "alen_default" } },
    });
    await log({ channel: "push", recipient: `user:${userId}`, title: msg.title, body: msg.body, data: msg.data, ok: true });
    return true;
  } catch (e) {
    await log({ channel: "push", recipient: `user:${userId}`, title: msg.title, body: msg.body, data: msg.data, ok: false, error: (e as Error).message });
    return false;
  }
}

// ── Telegram ─────────────────────────────────────────────────────────────────
export async function telegramSend(chatId: number | string, text: string, replyMarkup?: Record<string, unknown>): Promise<boolean> {
  if (!env.telegramBotToken) {
    await log({ channel: "console", recipient: `telegram:${chatId}`, body: text, ok: true, error: "telegram not configured" });
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: false, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) }),
    });
    const ok = res.ok;
    await log({ channel: "telegram", recipient: `telegram:${chatId}`, body: text, ok, error: ok ? undefined : `HTTP ${res.status}` });
    return ok;
  } catch (e) {
    await log({ channel: "telegram", recipient: `telegram:${chatId}`, body: text, ok: false, error: (e as Error).message });
    return false;
  }
}

/**
 * Alert all emergency contacts of a user: Telegram when linked; SMS when Telegram is not linked or failed
 * (or always, with SMS_ALSO_WHEN_TELEGRAM=true). Without an SMS provider the SMS is recorded as simulated.
 */
export async function alertContacts(
  userId: string,
  text: string,
  opts: { title?: string; url?: string } = {},
): Promise<{ sent: number; total: number }> {
  const contacts = await q<{ id: string; name: string; phone: string | null; telegram_chat_id: string | null; app_user_id: string | null }>(
    "select id, name, phone, telegram_chat_id, app_user_id from emergency_contact where user_id = $1",
    [userId],
  );
  let sent = 0;
  for (const c of contacts) {
    // In the ALEN app too, when this contact uses the app and she approved it (urgent push + bell list).
    const viaApp = !!c.app_user_id && (await pushToUser(c.app_user_id, {
      title: opts.title ?? "ALEN ⚠️",
      body: text,
      data: { kind: "contact_alert", ...(opts.url ? { url: opts.url } : {}) },
    }).then(() => true, () => false));
    const viaTelegram = !!c.telegram_chat_id && (await telegramSend(c.telegram_chat_id, text));
    let viaSms = false;
    // The app inbox is only seen when they open the app, so it never replaces the SMS fallback.
    if (c.phone && (!viaTelegram || env.smsAlsoWhenTelegram)) {
      viaSms = await smsTo(c.phone, text);
    } else if (!viaTelegram && !viaApp && !c.phone) {
      await log({ channel: "console", recipient: `contact:${c.name}`, body: text, ok: false, error: "no Telegram link and no phone number" });
    }
    if (viaApp || viaTelegram || viaSms) sent++;
  }
  return { sent, total: contacts.length };
}

/** Send one SMS (or record it as simulated when no provider is configured) and log it to the Outbox. */
export async function smsTo(phone: string, text: string): Promise<boolean> {
  if (!smsEnabled()) {
    await log({ channel: "sms_simulated", recipient: `sms:${phone}`, body: text, ok: true, error: "no SMS provider configured" });
    return true; // counted for the demo; the Outbox shows it was simulated
  }
  const r = await sendSms(phone, text);
  await log({ channel: "sms", recipient: `sms:${phone}`, body: text, ok: r.ok, error: r.ok ? undefined : `${r.provider}: ${r.error}` });
  return r.ok;
}

export function mapsLink(lat: number, lng: number) {
  return `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
}
