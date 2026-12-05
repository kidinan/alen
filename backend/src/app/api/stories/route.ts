import { rateLimit } from "@/lib/rate";
import { z } from "zod";
import { body, handle, json, locale, requireUser } from "@/lib/http";
import { listPublished, submitStory } from "@/lib/stories";
import { asLocale } from "@/lib/messages";

export const GET = handle(async (req: Request) => {
  await requireUser();
  const sp = new URL(req.url).searchParams;
  const items = await listPublished(asLocale(sp.get("locale")), Number(sp.get("limit") ?? 20), sp.get("before") ?? undefined);
  return json({ items });
});

const Post = z.object({
  language: locale,
  title: z.string().trim().min(3).max(140),
  body: z.string().trim().min(40).max(5000),
});

// Status comes back as published | needs_review. `crisis: true` → the app shows SOS + 7711 immediately.
export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  await rateLimit(`story:${u.id}`, 5, 86400);
  const b = await body(req, Post);
  return json(await submitStory(u.id, b), 201);
});
