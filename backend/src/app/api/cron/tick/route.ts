import { timingSafeEqual } from "node:crypto";
import { HttpError, handle, json } from "@/lib/http";
import { env } from "@/lib/env";
import { tickTrips } from "@/lib/trips";

// Called every minute by a scheduler (Supabase pg_cron+pg_net, cron-job.org, or `npm run cron` locally).
// Auth: header `x-cron-secret: <CRON_SHARED_SECRET>` or `Authorization: Bearer <CRON_SHARED_SECRET>`.
function authorized(req: Request) {
  if (!env.cronSecret) return false;
  const given = req.headers.get("x-cron-secret") ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(env.cronSecret);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function run(req: Request) {
  if (!authorized(req)) throw new HttpError(401, "unauthorized");
  return json({ ok: true, trips: await tickTrips() });
}

export const POST = handle(run);
export const GET = handle(run);
