import { z } from "zod";
import { q, audit } from "@/lib/db";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { getProfile, publicProfile } from "@/lib/profile";
import { hashPin, verifyPin } from "@/lib/pin";

const pin = z.string().regex(/^\d{4,8}$/, "PIN must be 4–8 digits");

const Put = z.object({
  currentPin: pin.optional(), // required when a safety PIN already exists
  safetyPin: pin.nullable().optional(), // null removes it (and the duress PIN)
  duressPin: pin.nullable().optional(),
});

export const PUT = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Put);
  const p = await getProfile(u.id);

  if (p.safety_pin_hash && !(b.currentPin && verifyPin(b.currentPin, p.safety_pin_hash))) {
    throw new HttpError(403, "wrong_pin");
  }
  const newSafety = b.safetyPin === undefined ? undefined : b.safetyPin;
  const effectiveSafetySet = newSafety === undefined ? !!p.safety_pin_hash : newSafety !== null;
  if (b.duressPin && !effectiveSafetySet) throw new HttpError(400, "duress_needs_safety_pin");
  if (b.duressPin && (b.duressPin === newSafety || (newSafety === undefined && b.currentPin === b.duressPin))) {
    throw new HttpError(400, "duress_must_differ");
  }

  await q(
    `update app_profile set
        safety_pin_hash = case when $2 then $3 else safety_pin_hash end,
        duress_pin_hash = case when $2 and $3 is null then null when $4 then $5 else duress_pin_hash end,
        updated_at = now()
      where user_id = $1`,
    [
      u.id,
      newSafety !== undefined,
      newSafety ? hashPin(newSafety) : null,
      b.duressPin !== undefined,
      b.duressPin ? hashPin(b.duressPin) : null,
    ],
  );
  await audit(u.id, "pins.update");
  return json(publicProfile(await getProfile(u.id)));
});
