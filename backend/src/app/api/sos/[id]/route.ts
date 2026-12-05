import { HttpError, handle, json, requireUser } from "@/lib/http";
import { sosForOwner } from "@/lib/sos";

// Her own SOS: status + how many guardians accepted / are on the way.
export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const s = await sosForOwner(u.id, (await ctx.params).id);
  if (!s) throw new HttpError(404, "not_found");
  return json(s);
});
