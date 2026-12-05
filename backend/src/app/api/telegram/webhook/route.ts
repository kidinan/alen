import { q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { json } from "@/lib/http";
import { telegramSend } from "@/lib/notify";

// Emergency contacts link themselves by tapping t.me/<bot>?start=<code> → Telegram sends "/start <code>" here.
// Register once:  curl "https://api.telegram.org/bot$TOKEN/setWebhook?url=$APP_URL/api/telegram/webhook&secret_token=$TELEGRAM_WEBHOOK_SECRET"
export async function POST(req: Request) {
  if (!env.telegramWebhookSecret || req.headers.get("x-telegram-bot-api-secret-token") !== env.telegramWebhookSecret) {
    return json({ ok: false }, 401);
  }
  const update = (await req.json().catch(() => null)) as { message?: { chat?: { id: number }; text?: string } } | null;
  const chatId = update?.message?.chat?.id;
  const text = update?.message?.text ?? "";
  if (!chatId) return json({ ok: true });

  const m = text.match(/^\/start\s+([A-Za-z0-9_-]{6,})/);
  if (!m) {
    await telegramSend(chatId, "ALEN safety alerts bot. Open the link your friend sent you to receive her alerts.\nየአለን የደህንነት ማስጠንቀቂያ ቦት።");
    return json({ ok: true });
  }
  const c = await q1<{ name: string }>(
    "update emergency_contact set telegram_chat_id = $2, linked_at = now() where link_code = $1 returning name",
    [m[1], chatId],
  );
  await telegramSend(
    chatId,
    c
      ? `✅ You are now an ALEN emergency contact (${c.name}). If she presses SOS or does not arrive safely, you will get her alert here. Please keep notifications on.\n✅ አሁን የአለን የአደጋ ጊዜ ተጠሪ ነዎት። ማስጠንቀቂያዎቿ እዚህ ይደርስዎታል።`
      : "This link is not valid any more. Ask her to send a new one from the ALEN app.",
  );
  return json({ ok: true });
}
