// Central place for configuration. Every external service is optional: when its key is missing
// the feature degrades (rules-only AI, console/outbox notifications) instead of crashing.

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  databaseUrl: process.env.DATABASE_URL || "postgres://alen:alen@127.0.0.1:25432/alen",
  appUrl: process.env.APP_URL || "http://localhost:3100",

  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",

  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN || "",
  telegramBotUsername: process.env.TELEGRAM_BOT_USERNAME || "",
  telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || "",

  orsApiKey: process.env.ORS_API_KEY || "",

  // SMS to emergency contacts (see src/lib/sms.ts). Empty = simulated (recorded in the admin Outbox only).
  //   android     — a team Android phone with the free "SMS Gateway for Android" app sends from its own SIM
  //   africastalking — Africa's Talking (username "sandbox" = free test simulator, no real SMS)
  //   twilio      — Twilio (trial can text your own verified number)
  smsProvider: (process.env.SMS_PROVIDER || "").toLowerCase(),
  smsAlsoWhenTelegram: process.env.SMS_ALSO_WHEN_TELEGRAM === "true", // send SMS even when Telegram worked
  smsGatewayUrl: process.env.SMS_GATEWAY_URL || "https://api.sms-gate.app/3rdparty/v1/message",
  smsGatewayUser: process.env.SMS_GATEWAY_USER || "",
  smsGatewayPassword: process.env.SMS_GATEWAY_PASSWORD || "",
  atUsername: process.env.AT_USERNAME || "",
  atApiKey: process.env.AT_API_KEY || "",
  atSenderId: process.env.AT_SENDER_ID || "",
  twilioSid: process.env.TWILIO_ACCOUNT_SID || "",
  twilioToken: process.env.TWILIO_AUTH_TOKEN || "",
  twilioFrom: process.env.TWILIO_FROM || "",

  // JSON of a Firebase service account (one line) — enables real push notifications.
  firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || "",

  cronSecret: process.env.CRON_SHARED_SECRET || "",

  // Arrive Safe: seconds between the 3 "did you arrive?" prompts, and before the alert.
  tripPromptIntervalSec: num("TRIP_PROMPT_INTERVAL_SEC", 180),
  tripMaxPrompts: 3,

  // Safety map: how many DIFFERENT people must agree before a zone is shown.
  zoneMinReporters: num("ZONE_MIN_REPORTERS", 3),
  zoneMaxAgeDays: num("ZONE_MAX_AGE_DAYS", 60),

  sosRadiusM: num("SOS_RADIUS_M", 2000),
  guardianAreaMaxAgeMin: num("GUARDIAN_AREA_MAX_AGE_MIN", 60),
};
