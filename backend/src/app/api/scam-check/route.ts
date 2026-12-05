import { rateLimit } from "@/lib/rate";
import { z } from "zod";
import { HttpError, body, handle, json, locale, requireUser } from "@/lib/http";
import { checkJobAd } from "@/lib/scam";

const Post = z.object({
  text: z.string().max(8000).optional(),
  image: z.object({ mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]), data: z.string().max(4_000_000) }).optional(),
  locale: locale.default("am"),
});

// The ad text/image is analysed and NOT stored.
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  await rateLimit(`scam:${u.id}`, 30, 3600); // AI costs money; 30 checks an hour is plenty for a person
  const b = await body(req, Post);
  if (!b.text?.trim() && !b.image) throw new HttpError(400, "text_or_image_required");
  const r = await checkJobAd({ text: b.text, image: b.image, locale: b.locale });
  if (!r.ok) throw new HttpError(422, r.reason);
  return json(r);
});
