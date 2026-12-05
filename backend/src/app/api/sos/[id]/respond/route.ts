import { z } from "zod";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { respondToSos } from "@/lib/sos";

const Post = z.object({ status: z.enum(["accepted", "arrived", "declined"]) });

// Guardian answers an SOS she was notified about.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const b = await body(req, Post);
  if (!(await respondToSos(u.id, (await ctx.params).id, b.status))) throw new HttpError(404, "not_found_or_ended");
  return json({ ok: true });
});
