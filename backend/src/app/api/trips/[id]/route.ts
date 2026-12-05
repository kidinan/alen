import { HttpError, handle, json, requireUser } from "@/lib/http";
import { getTrip, tripJson } from "@/lib/trips";

export const GET = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const t = await getTrip(u.id, (await ctx.params).id);
  if (!t) throw new HttpError(404, "not_found");
  return json({ trip: tripJson(t) });
});
