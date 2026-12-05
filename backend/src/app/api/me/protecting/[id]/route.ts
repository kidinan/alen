import { q1, audit } from "@/lib/db";
import { HttpError, handle, json, requireUser } from "@/lib/http";

// The contact can stop receiving someone's alerts in the app.
export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const row = await q1<{ id: string }>("update emergency_contact set app_user_id = null where id = $1 and app_user_id = $2 returning id", [id, u.id]);
  if (!row) throw new HttpError(404, "not_found");
  await audit(u.id, "contact.app_leave", id);
  return json({ ok: true });
});
