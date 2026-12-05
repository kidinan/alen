// Local stand-in for the production scheduler: calls /api/cron/tick every 20 s.
//   npm run cron        (in a second terminal, next to `npm run dev`)
import { readFileSync } from "node:fs";
import path from "node:path";

const envText = readFileSync(path.resolve(__dirname, "../../.env.local"), "utf8");
const secret = envText.match(/^CRON_SHARED_SECRET=(.*)$/m)?.[1]?.trim();
const base = process.env.APP_URL || "http://localhost:3100";
if (!secret) {
  console.error("CRON_SHARED_SECRET missing — run `npm run setup` first");
  process.exit(1);
}

async function tick() {
  try {
    const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers: { "x-cron-secret": secret! } });
    const body = await res.json();
    const t = body.trips ?? {};
    if (!res.ok || t.prompted || t.alerted) console.log(new Date().toLocaleTimeString(), res.status, JSON.stringify(body));
  } catch (e) {
    console.log(new Date().toLocaleTimeString(), "server not reachable:", (e as Error).message);
  }
}

console.log(`cron: ticking ${base}/api/cron/tick every 20s`);
tick();
setInterval(tick, 20_000);
