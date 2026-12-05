import { q, q1 } from "./db";
import { HttpError } from "./http";

/** Records a hit and returns false when `key` already had `max` hits in the last `windowSec` seconds. */
export async function underLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const row = await q1<{ n: string }>(
    "select count(*) as n from rate_hit where key = $1 and at > now() - make_interval(secs => $2)",
    [key, windowSec],
  );
  if (Number(row?.n ?? 0) >= max) return false;
  await q("insert into rate_hit (key) values ($1)", [key]);
  return true;
}

/** Same, but answers 429 (the app shows "too many requests, try later"). Never used on SOS itself. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  if (!(await underLimit(key, max, windowSec))) throw new HttpError(429, "too_many_requests");
}
