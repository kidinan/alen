import { rateLimit } from "@/lib/rate";
import { z } from "zod";
import { HttpError, body, handle, json, latLng, requireUser } from "@/lib/http";
import { addReport, validCategory } from "@/lib/places";
import { moderateNote } from "@/lib/moderation";

const Post = z.object({
  location: latLng,
  kind: z.enum(["danger", "safe"]),
  category: z.string().max(30),
  timeBand: z.enum(["morning", "day", "evening", "night"]).optional(),
  note: z.string().trim().max(280).optional(),
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  await rateLimit(`report:${u.id}`, 40, 86400);
  const b = await body(req, Post);
  if (!validCategory(b.kind, b.category)) throw new HttpError(400, "invalid_category");
  const mod = b.note ? await moderateNote(b.note) : null;
  const added = await addReport(u.id, { ...b, note: mod?.note, noteStatus: mod?.status ?? "none" });
  // `counted: false` = she already rated this place for this time today (one vote per person per day)
  return json({ counted: added, noteStatus: mod?.status ?? "none" }, added ? 201 : 200);
});
