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
};

export const LINK_DAYS = 14;
export const newLinkCode = () => randomBytes(9).toString("base64url");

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
  };
}

/** Last 9 digits of an Ethiopian number (9XXXXXXXX / 7XXXXXXXX) — compares 09…, +2519…, 2519… equally. */
export function phoneKey(phone: string | null | undefined): string | null {
  const d = (phone ?? "").replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : null;
}
