import { env } from "./env";

// One function for every SMS the platform sends. Which provider is used is configuration only
// (SMS_PROVIDER + its keys) — adding a real Ethiopian gateway later means adding one case here.

export type SmsResult = { ok: boolean; provider: string; error?: string };

/** E.164 for Ethiopian numbers: 09… / 07… / 9… / 2519… → +2519… ; other +country numbers kept. */
export function toE164(phone: string): string | null {
  const raw = phone.trim();
  const d = raw.replace(/\D/g, "");
  if (raw.startsWith("+") && d.length >= 10) return `+${d}`;
  if (d.startsWith("251") && d.length === 12) return `+${d}`;
  if (d.length === 10 && d.startsWith("0")) return `+251${d.slice(1)}`;
  if (d.length === 9 && /^[79]/.test(d)) return `+251${d}`;
  return null;
}

export function smsEnabled(): boolean {
  switch (env.smsProvider) {
    case "android":
      return !!(env.smsGatewayUser && env.smsGatewayPassword);
    case "africastalking":
      return !!(env.atUsername && env.atApiKey);
    case "twilio":
      return !!(env.twilioSid && env.twilioToken && env.twilioFrom);
    default:
      return false;
  }
}

const basic = (u: string, p: string) => `Basic ${Buffer.from(`${u}:${p}`).toString("base64")}`;

async function fail(res: Response, provider: string): Promise<SmsResult> {
  const text = (await res.text().catch(() => "")).slice(0, 200);
  return { ok: false, provider, error: `HTTP ${res.status} ${text}` };
}

export async function sendSms(phone: string, text: string): Promise<SmsResult> {
  const to = toE164(phone);
  const provider = env.smsProvider || "simulated";
  if (!to) return { ok: false, provider, error: "invalid phone number" };
  if (!smsEnabled()) return { ok: false, provider: "simulated", error: "sms not configured" };

  try {
    const signal = AbortSignal.timeout(15_000);
    switch (env.smsProvider) {
      // A team Android phone running "SMS Gateway for Android" (sms-gate.app): sends from its own SIM,
      // so Ethio Telecom / Safaricom numbers get a normal local SMS. Cloud mode needs no public server.
      case "android": {
        const res = await fetch(env.smsGatewayUrl, {
          method: "POST",
          signal,
          headers: { "content-type": "application/json", authorization: basic(env.smsGatewayUser, env.smsGatewayPassword) },
          body: JSON.stringify({ textMessage: { text }, message: text, phoneNumbers: [to] }),
        });
        return res.ok ? { ok: true, provider } : fail(res, provider);
      }
      case "africastalking": {
        const sandbox = env.atUsername === "sandbox";
        const url = `https://api.${sandbox ? "sandbox." : ""}africastalking.com/version1/messaging`;
        const form = new URLSearchParams({ username: env.atUsername, to, message: text });
        if (env.atSenderId) form.set("from", env.atSenderId);
        const res = await fetch(url, {
          method: "POST",
          signal,
          headers: { apiKey: env.atApiKey, accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
          body: form,
        });
        if (!res.ok) return fail(res, provider);
        const j = (await res.json().catch(() => null)) as { SMSMessageData?: { Recipients?: { status?: string }[] } } | null;
        const st = j?.SMSMessageData?.Recipients?.[0]?.status;
        return st === "Success" ? { ok: true, provider } : { ok: false, provider, error: st ?? "no recipient status" };
      }
      case "twilio": {
        const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.twilioSid}/Messages.json`, {
          method: "POST",
          signal,
          headers: { authorization: basic(env.twilioSid, env.twilioToken), "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ To: to, From: env.twilioFrom, Body: text }),
        });
        return res.ok ? { ok: true, provider } : fail(res, provider);
      }
    }
  } catch (e) {
    return { ok: false, provider, error: (e as Error).message };
  }
  return { ok: false, provider: "simulated", error: "unknown provider" };
}
