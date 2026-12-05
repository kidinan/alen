import { z } from "zod";
import { body, handle, json, latLng, requireUser } from "@/lib/http";
import { safeRoute } from "@/lib/places";

const Post = z.object({ from: latLng, to: latLng, mode: z.enum(["walk", "drive"]).default("walk") });

export const POST = handle(async (req: Request) => {
  await requireUser();
  const b = await body(req, Post);
  return json(await safeRoute(b.from, b.to, b.mode));
});
