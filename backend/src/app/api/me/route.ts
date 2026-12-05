import { z } from "zod";
import { q } from "@/lib/db";
import { body, handle, json, locale, requireUser } from "@/lib/http";
import { getProfile, publicProfile } from "@/lib/profile";

export const GET = handle(async () => {
  const u = await requireUser();
  return json({ userId: u.id, ...publicProfile(await getProfile(u.id)) });
});

const Patch = z.object({
  displayName: z.string().trim().max(60).nullable().optional(),
  locale: locale.optional(),
  fcmToken: z.string().max(4096).nullable().optional(),
});

export const PATCH = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Patch);
  await getProfile(u.id);
  await q(
    `update app_profile set
        display_name = case when $2 then $3 else display_name end,
        locale       = coalesce($4, locale),
        fcm_token    = case when $5 then $6 else fcm_token end,
        updated_at   = now()
      where user_id = $1`,
    [u.id, b.displayName !== undefined, b.displayName ?? null, b.locale ?? null, b.fcmToken !== undefined, b.fcmToken ?? null],
  );
  return json({ userId: u.id, ...publicProfile(await getProfile(u.id)) });
});
