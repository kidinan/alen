import { q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { json } from "@/lib/http";
import { newLinkCode, phoneKey } from "@/lib/contacts";
import { telegramSend } from "@/lib/notify";

// Emergency contacts link themselves by tapping t.me/<bot>?start=<code> → Telegram sends "/start <code>" here.
// Register once:  curl "https://api.telegram.org/bot$TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook&secret_token=$TELEGRAM_WEBHOOK_SECRET"
//
// Safety (a forwarded link must not hand her alerts to a stranger):
//  • a link works ONCE and expires; after linking the code is replaced, so pressing it again does nothing;
//  • a contact that is already linked can't be taken over by someone else pressing an old link;
//  • when she saved the contact's phone number, the Telegram account must share THAT number (Telegram's own
//    "share my phone number" button, which only shares the user's own verified number) before it is linked.

type TgUser = { id: number; first_name?: string; last_name?: string; username?: string };
type Update = {
  message?: {
    chat?: { id: number };
    from?: TgUser;
    text?: string;
    contact?: { phone_number: string; user_id?: number };
  };
};

const SHARE_KEYBOARD = {
  keyboard: [[{ text: "📱 Share my phone number · ስልክ ቁጥሬን አጋራ", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};
const REMOVE_KEYBOARD = { remove_keyboard: true };

const MSG = {
  intro: "ALEN safety alerts bot. Open the link your friend or family member sent you to receive her alerts.\nየአለን የደህንነት ማስጠንቀቂያ ቦት። ማስጠንቀቂያዎቿ እንዲደርስዎ የተላከልዎን ሊንክ ይክፈቱ።",
  invalid: "This link is not valid any more (it was already used or has expired). Ask her to send a new one from the ALEN app.\nይህ ሊንክ አያገለግልም (ጥቅም ላይ ውሏል ወይም ጊዜው አልፏል)። ከአለን መተግበሪያ አዲስ እንድትልክልዎ ይጠይቋት።",
  taken: "This contact is already linked to another Telegram account. If that is wrong, ask her to unlink it in the ALEN app and send a new link.\nይህ ተጠሪ ቀድሞ ከሌላ ቴሌግራም ጋር ተገናኝቷል።",
  askPhone: (name: string) =>
    `To confirm you are ${name}, please tap the button below to share your phone number. It must match the number she saved.\nእርስዎ ${name} መሆንዎን ለማረጋገጥ ከታች ያለውን ቁልፍ ተጭነው ስልክ ቁጥርዎን ያጋሩ።`,
  notOwn: "Please use the button to share YOUR OWN phone number.\nእባክዎ ቁልፉን ተጠቅመው የራስዎን ስልክ ቁጥር ያጋሩ።",
  mismatch: "This phone number does not match the number she saved for this contact, so you were not linked. Ask her to check the number in the ALEN app.\nይህ ስልክ ቁጥር ከተቀመጠው ቁጥር ጋር አይመሳሰልም፤ አልተገናኙም።",
  noPending: "Please open the link she sent you first.\nእባክዎ መጀመሪያ የተላከልዎን ሊንክ ይክፈቱ።",
  linked: (name: string) =>
    `✅ You are now an ALEN emergency contact (${name}). If she presses SOS or does not arrive safely, you will get her alert here. Please keep notifications on.\n✅ አሁን የአለን የአደጋ ጊዜ ተጠሪ ነዎት። ማስጠንቀቂያዎቿ እዚህ ይደርስዎታል። እባክዎ ማሳወቂያዎችን አያጥፉ።`,
};

const displayName = (u?: TgUser) =>
  [[u?.first_name, u?.last_name].filter(Boolean).join(" "), u?.username ? `@${u.username}` : ""].filter(Boolean).join(" ").slice(0, 80) || null;

async function link(contactId: string, chatId: number, from?: TgUser) {
  // Replace the code so the same link can never be used again.
  return q1<{ name: string }>(
    `update emergency_contact
        set telegram_chat_id = $2, telegram_name = $3, linked_at = now(), telegram_pending_chat_id = null, link_code = $4
      where id = $1 returning name`,
    [contactId, chatId, displayName(from), newLinkCode()],
  );
}

export async function POST(req: Request) {
  if (!env.telegramWebhookSecret || req.headers.get("x-telegram-bot-api-secret-token") !== env.telegramWebhookSecret) {
    return json({ ok: false }, 401);
  }
  const update = (await req.json().catch(() => null)) as Update | null;
  const msg = update?.message;
  const chatId = msg?.chat?.id;
  if (!chatId || !msg) return json({ ok: true });

  // ── Step 2: the contact shared a phone number with the button ──
  if (msg.contact) {
    if (!msg.from || msg.contact.user_id !== msg.from.id) {
      await telegramSend(chatId, MSG.notOwn, SHARE_KEYBOARD);
      return json({ ok: true });
    }
    const c = await q1<{ id: string; name: string; phone: string | null; telegram_chat_id: string | null }>(
      "select id, name, phone, telegram_chat_id from emergency_contact where telegram_pending_chat_id = $1 and link_expires_at > now() order by created_at desc limit 1",
      [chatId],
    );
    if (!c) {
      await telegramSend(chatId, MSG.noPending, REMOVE_KEYBOARD);
      return json({ ok: true });
    }
    if (c.telegram_chat_id && String(c.telegram_chat_id) !== String(chatId)) {
      await telegramSend(chatId, MSG.taken, REMOVE_KEYBOARD);
      return json({ ok: true });
    }
    if (phoneKey(msg.contact.phone_number) !== phoneKey(c.phone)) {
      await q1("update emergency_contact set telegram_pending_chat_id = null where id = $1", [c.id]);
      await telegramSend(chatId, MSG.mismatch, REMOVE_KEYBOARD);
      return json({ ok: true });
    }
    const done = await link(c.id, chatId, msg.from);
    await telegramSend(chatId, done ? MSG.linked(done.name) : MSG.invalid, REMOVE_KEYBOARD);
    return json({ ok: true });
  }

  // ── Step 1: /start <code> from the link she shared ──
  const m = (msg.text ?? "").match(/^\/start\s+([A-Za-z0-9_-]{6,})/);
  if (!m) {
    await telegramSend(chatId, MSG.intro);
    return json({ ok: true });
  }
  const c = await q1<{ id: string; name: string; phone: string | null; telegram_chat_id: string | null }>(
    "select id, name, phone, telegram_chat_id from emergency_contact where link_code = $1 and link_expires_at > now()",
    [m[1]],
  );
  if (!c) {
    await telegramSend(chatId, MSG.invalid);
    return json({ ok: true });
  }
  if (c.telegram_chat_id) {
    await telegramSend(chatId, String(c.telegram_chat_id) === String(chatId) ? MSG.linked(c.name) : MSG.taken);
    return json({ ok: true });
  }
  if (phoneKey(c.phone)) {
    // A number was saved → ask Telegram to confirm it before linking.
    await q1("update emergency_contact set telegram_pending_chat_id = $2 where id = $1", [c.id, chatId]);
    await telegramSend(chatId, MSG.askPhone(c.name), SHARE_KEYBOARD);
    return json({ ok: true });
  }
  // No number saved: link once (the code is replaced). She sees the Telegram name in the app to check it.
  const done = await link(c.id, chatId, msg.from);
  await telegramSend(chatId, done ? MSG.linked(done.name) : MSG.invalid);
  return json({ ok: true });
}
