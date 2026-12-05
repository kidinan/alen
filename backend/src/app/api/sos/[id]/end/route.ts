import { z } from "zod";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { endSos } from "@/lib/sos";

const Post = z.object({ status: z.enum(["resolved", "cancelled"]), pin: z.string().regex(/^\d{4,8}$/).optional() });

export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const r = await endSos(u.id, (await ctx.params).id, b.status, b.pin);
  if (r === "pin_required") throw new HttpError(401, "pin_required");
  if (r === "wrong_pin") throw new HttpError(403, "wrong_pin");
  if (r === "not_active") throw new HttpError(409, "sos_not_active");
  return json({ ok: true });
});
