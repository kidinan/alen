import { q, q1 } from "./db";
import { asLocale, type Locale } from "./messages";

export type Profile = {
  user_id: string;
  display_name: string | null;
  locale: Locale;
  fcm_token: string | null;
  safety_pin_hash: string | null;
  duress_pin_hash: string | null;
  guardian_status: "none" | "pending" | "approved" | "rejected" | "suspended";
  guardian_note: string | null;
  guardian_available: boolean;
};

/** Profile row, created on first use. */
export async function getProfile(userId: string): Promise<Profile> {
  await q("insert into app_profile (user_id) values ($1) on conflict (user_id) do nothing", [userId]);
  const p = await q1<Profile>(
    `select user_id, display_name, locale, fcm_token, safety_pin_hash, duress_pin_hash,
            guardian_status, guardian_note, guardian_available
       from app_profile where user_id = $1`,
    [userId],
  );
  return { ...p!, locale: asLocale(p!.locale) };
}

export function publicProfile(p: Profile) {
  return {
    displayName: p.display_name,
    locale: p.locale,
    hasSafetyPin: !!p.safety_pin_hash,
    hasDuressPin: !!p.duress_pin_hash,
    guardianStatus: p.guardian_status,
    guardianAvailable: p.guardian_available,
    pushRegistered: !!p.fcm_token,
  };
}
