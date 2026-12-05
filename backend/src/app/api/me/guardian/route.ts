import { z } from "zod";
import { q, audit } from "@/lib/db";
import { HttpError, body, handle, json, latLng, requireUser } from "@/lib/http";
import { getProfile, publicProfile } from "@/lib/profile";
import { setGuardianPresence } from "@/lib/sos";

// Ask to become a Guardian. An admin must approve before she receives any SOS.
const Post = z.object({ note: z.string().trim().min(10).max(500) });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const p = await getProfile(u.id);
  if (p.guardian_status === "approved") return json(publicProfile(p));
  if (p.guardian_status === "suspended") throw new HttpError(403, "guardian_suspended");
  await q("update app_profile set guardian_status = 'pending', guardian_note = $2, updated_at = now() where user_id = $1", [u.id, b.note]);
  await audit(u.id, "guardian.request");
  return json(publicProfile(await getProfile(u.id)));
});

// Guardian mode on/off + coarse area (the app sends it every ~15 min while on).
const Put = z.object({ available: z.boolean(), location: latLng.optional() });

export const PUT = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Put);
  const p = await getProfile(u.id);
  if (p.guardian_status !== "approved") throw new HttpError(403, "not_an_approved_guardian");
  await setGuardianPresence(u.id, b.available, b.location);
  return json(publicProfile(await getProfile(u.id)));
});
