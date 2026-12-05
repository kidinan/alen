import { z } from "zod";
import { q, audit } from "@/lib/db";
import { HttpError, body, handle, json, latLng, requireUser } from "@/lib/http";
import { getProfile, publicProfile } from "@/lib/profile";
import { setGuardianPresence } from "@/lib/sos";
import { toE164 } from "@/lib/sms";
import { rateLimit } from "@/lib/rate";

// Ask to become a Guardian. An admin must verify the details (call her, see ID in person, call the referee,
// brief her on the code of conduct) and approve before she receives any SOS.
const phone = z.string().trim().refine((v) => toE164(v) !== null, "invalid_phone");
const Post = z.object({
  fullName: z.string().trim().min(3).max(80),
  phone,
  area: z.string().trim().min(2).max(80), // sub-city / woreda where she usually is
  organisation: z.string().trim().max(100).optional().default(""), // e.g. women's association, health centre, edir
  referenceName: z.string().trim().min(3).max(80),
  referencePhone: phone,
  note: z.string().trim().min(10).max(500), // why, and any training (first aid, counselling)
  agreeConduct: z.literal(true), // go with someone, call 991 first, never confront
  agreePrivacy: z.literal(true), // never share her location, name or photos
  agreeVerification: z.literal(true), // will meet a coordinator and show ID
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  await rateLimit(`guardian-request:${u.id}`, 5, 86400);
  const b = await body(req, Post);
  const p = await getProfile(u.id);
  if (p.guardian_status === "approved") return json(publicProfile(p));
  if (p.guardian_status === "suspended") throw new HttpError(403, "guardian_suspended");
  if (toE164(b.phone) === toE164(b.referencePhone)) throw new HttpError(400, "reference_must_be_someone_else");
  const application = {
    fullName: b.fullName,
    phone: toE164(b.phone),
    area: b.area,
    organisation: b.organisation,
    referenceName: b.referenceName,
    referencePhone: toE164(b.referencePhone),
    agreedAt: new Date().toISOString(),
  };
  await q(
    `update app_profile set guardian_status = 'pending', guardian_note = $2, guardian_application = $3,
            guardian_checks = '{}', guardian_reviewed_by = null, guardian_reviewed_at = null, updated_at = now()
      where user_id = $1`,
    [u.id, b.note, JSON.stringify(application)],
  );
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
