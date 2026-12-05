import { body, handle, json, latLng, requireUser } from "@/lib/http";
import { updateSosLocation } from "@/lib/sos";

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  await updateSosLocation(u.id, (await ctx.params).id, await body(req, latLng));
  return json({ ok: true });
});
