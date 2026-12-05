import { timingSafeEqual } from "node:crypto";
import { HttpError, handle, json } from "@/lib/http";
import { env } from "@/lib/env";
import { tickTrips } from "@/lib/trips";
import { tickSos } from "@/lib/sos";
import { q } from "@/lib/db";

// Privacy: once a trip or SOS is long over, drop where she was and the copies of messages we sent.
async function cleanup() {
  const days = env.retentionDays;
  await q("delete from notification_log where created_at < now() - make_interval(days => $1)", [days]);
  await q("delete from app_notice where created_at < now() - make_interval(days => $1)", [days]);
  await q("delete from rate_hit where at < now() - interval '2 days'");
  await q(
    `update trip set last_location = null, last_location_at = null
      where status <> 'active' and last_location is not null and coalesce(closed_at, due_at) < now() - make_interval(days => $1)`,
    [days],
  );
}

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
  const trips = await tickTrips();
  const sos = await tickSos();
  if (new Date().getUTCMinutes() === 0) await cleanup(); // once an hour is plenty
  return json({ ok: true, trips, sos });
}

export const POST = handle(run);
export const GET = handle(run);
