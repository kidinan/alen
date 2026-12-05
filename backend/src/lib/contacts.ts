import { env } from "./env";

export type ContactRow = { id: string; name: string; phone: string | null; telegram_chat_id: string | null; link_code: string; linked_at: Date | null };

export function contactJson(c: ContactRow) {
  return {
    id: c.id,
    name: c.name,
    phone: c.phone,
    telegramLinked: !!c.telegram_chat_id,
    // She sends this link to the contact; when they tap Start, alerts reach them on Telegram.
    telegramLink: env.telegramBotUsername ? `https://t.me/${env.telegramBotUsername}?start=${c.link_code}` : null,
    linkCode: c.link_code,
  };
}

