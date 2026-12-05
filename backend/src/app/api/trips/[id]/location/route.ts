import { body, handle, json, latLng, requireUser } from "@/lib/http";
import { updateTripLocation } from "@/lib/trips";

// The app sends her position every ~1 min during a trip, so contacts get a recent location if she goes silent.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const b = await body(req, latLng);
  await updateTripLocation(u.id, (await ctx.params).id, b);
  return json({ ok: true });
});
