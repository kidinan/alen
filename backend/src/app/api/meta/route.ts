import { json } from "@/lib/http";
import { env } from "@/lib/env";
import { smsEnabled } from "@/lib/sms";
import { aiEnabled } from "@/lib/ai";
import { DANGER_CATEGORIES, SAFE_CATEGORIES } from "@/lib/places";
import { VEHICLE_TYPES } from "@/lib/trips";

// Public config the app reads at start (no secrets).
export async function GET() {
  return json({
    helplines: [
      { id: "gbv", number: "7711" },
      { id: "police", number: "991" },
      { id: "ewla", number: null },
    ],
    dangerCategories: DANGER_CATEGORIES,
    safeCategories: SAFE_CATEGORIES,
    vehicleTypes: VEHICLE_TYPES,
    zoneMinReporters: env.zoneMinReporters,
    tripPromptIntervalSec: env.tripPromptIntervalSec,
    tripMaxPrompts: env.tripMaxPrompts,
    features: { ai: aiEnabled(), routing: !!env.orsApiKey, telegram: !!env.telegramBotToken, push: !!env.firebaseServiceAccount, sms: smsEnabled() },
    telegramBot: env.telegramBotUsername || null,
  });
}
