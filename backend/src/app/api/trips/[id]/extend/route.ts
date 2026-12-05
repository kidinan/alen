import { z } from "zod";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { extendTrip, tripJson } from "@/lib/trips";

const Post = z.object({ minutes: z.number().int().min(1).max(180) });

// "I'm running late" — moves the due time and restarts the 3 prompts.
export const POST = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const t = await extendTrip(u.id, (await ctx.params).id, b.minutes);
  if (!t) throw new HttpError(409, "trip_not_active");
  return json({ trip: tripJson(t) });
});
