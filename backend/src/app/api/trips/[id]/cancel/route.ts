import { z } from "zod";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { closeTrip, getTrip, tripJson } from "@/lib/trips";

const Post = z.object({ pin: z.string().regex(/^\d{4,8}$/).optional() });

// If she set a safety PIN it is required. The DURESS PIN also returns success but silently alerts her contacts.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const id = (await ctx.params).id;
  const r = await closeTrip(u.id, id, "cancelled", b.pin);
  if (r === "pin_required") throw new HttpError(401, "pin_required");
  if (r === "wrong_pin") throw new HttpError(403, "wrong_pin");
  if (r === "not_active") throw new HttpError(409, "trip_not_active");
  const t = await getTrip(u.id, id);
  return json({ trip: t ? tripJson(t) : null });
});
