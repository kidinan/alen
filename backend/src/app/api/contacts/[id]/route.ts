import { q } from "@/lib/db";
import { HttpError, handle, json, requireUser } from "@/lib/http";

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const rows = await q("delete from emergency_contact where id = $1 and user_id = $2 returning id", [id, u.id]);
  if (!rows.length) throw new HttpError(404, "not_found");
  return json({ ok: true });
});
