import { randomBytes } from "node:crypto";
import { env } from "./env";

export type ContactRow = {
  id: string;
  name: string;
  phone: string | null;
  telegram_chat_id: string | null;
  telegram_name: string | null;
  link_code: string;
  link_expires_at: Date | null;
  linked_at: Date | null;
  app_code: string | null;
  app_user_id: string | null;
  app_pending_user_id: string | null;
  app_pending_name: string | null;
};

export const LINK_DAYS = 14;
export const newLinkCode = () => randomBytes(9).toString("base64url");
// Code a contact who uses ALEN types into the app: 8 characters, no look-alikes (0/O, 1/I/L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newAppCode = () => Array.from(randomBytes(8), (b) => ALPHABET[b % ALPHABET.length]).join("");
/** Accepts "K7Q2-M9XA", "k7q2m9xa" or a whole pasted invitation; returns the bare code or null. */
export function parseAppCode(input: string): string | null {
  const m = input.toUpperCase().match(/\b([A-Z2-9]{4})-?([A-Z2-9]{4})\b/g);
  if (!m) return null;
  for (const cand of m) {
    const c = cand.replace("-", "");
    if ([...c].every((ch) => ALPHABET.includes(ch))) return c;
  }
  return null;
}
export const fmtAppCode = (c: string | null) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : null);

export function contactJson(c: ContactRow) {
  const expired = !!c.link_expires_at && new Date(c.link_expires_at) < new Date();
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    telegramLinked: !!c.telegram_chat_id,
    // Who actually linked (Telegram first name / @username) so she can check it is the right person.
    telegramName: c.telegram_name,
    // She sends this link to the contact; it works ONCE, expires after LINK_DAYS, and if a phone number is
    // saved the contact must confirm that number in Telegram. Sharing again creates a fresh link.
    telegramLink: env.telegramBotUsername && !c.telegram_chat_id && !expired ? `https://t.me/${env.telegramBotUsername}?start=${c.link_code}` : null,
    linkExpiresAt: c.link_expires_at,
    // Contact uses ALEN: they type this code in their app, then she approves (appPendingName = who asked).
    appLinked: !!c.app_user_id,
    appPendingName: c.app_pending_user_id ? c.app_pending_name || "ALEN user" : null,
    appCode: !c.app_user_id && !expired ? fmtAppCode(c.app_code) : null,
  };
}

/** Last 9 digits of an Ethiopian number (9XXXXXXXX / 7XXXXXXXX) — compares 09…, +2519…, 2519… equally. */
export function phoneKey(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : null;
}
