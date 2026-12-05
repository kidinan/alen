import { z } from "zod";
import { body, handle, json, latLng, requireUser } from "@/lib/http";
import { startSos } from "@/lib/sos";

const Post = z.object({ location: latLng, tripId: z.string().uuid().optional() });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Post);
  return json(await startSos(u.id, b.location, b.tripId), 201);
});
