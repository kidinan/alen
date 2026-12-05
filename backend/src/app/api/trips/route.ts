import { z } from "zod";
import { HttpError, body, handle, json, latLng, requireUser } from "@/lib/http";
import { VEHICLE_TYPES, activeTrip, createTrip, tripJson } from "@/lib/trips";
import { q1 } from "@/lib/db";

// GET → her current active trip (or null)
export const GET = handle(async () => {
  const u = await requireUser();
  const t = await activeTrip(u.id);
  return json({ trip: t ? tripJson(t) : null });
});

const Post = z.object({
  plate: z.string().trim().min(2).max(20),
  vehicleType: z.enum(VEHICLE_TYPES).default("taxi"),
  destination: z.string().trim().max(120).optional(),
  originLabel: z.string().trim().max(120).optional(),
  minutes: z.number().int().min(1).max(600),
  location: latLng.optional(),
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const contacts = await q1<{ n: string }>("select count(*) as n from emergency_contact where user_id = $1", [u.id]);
  if (Number(contacts!.n) === 0) throw new HttpError(400, "add_emergency_contact_first");
  const t = await createTrip(u.id, b);
  return json({ trip: tripJson(t) }, 201);
});
