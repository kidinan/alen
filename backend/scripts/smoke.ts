/* eslint-disable @typescript-eslint/no-explicit-any -- test script reads loose JSON */
// End-to-end check of every API flow against a running server:   npm run smoke
// Uses only fictional data. Exits non-zero on the first failure.
import { readFileSync } from "node:fs";
import path from "node:path";

const envText = readFileSync(path.resolve(__dirname, "../../.env.local"), "utf8");
const envVal = (k: string) => envText.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1]?.trim() ?? "";
const BASE = process.env.APP_URL || "http://localhost:3100";
const CRON = envVal("CRON_SHARED_SECRET");

let passed = 0;
function ok(cond: unknown, label: string, extra?: unknown) {
  if (!cond) {
    console.error(`✗ ${label}`, extra !== undefined ? JSON.stringify(extra, null, 1) : "");
    process.exit(1);
  }
  passed++;
  console.log(`✓ ${label}`);
}

async function call(token: string | null, method: string, url: string, body?: unknown) {
  const res = await fetch(BASE + url, {
    method,
    headers: { "content-type": "application/json", origin: BASE, ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

async function anonUser(name: string) {
  const r = await call(null, "POST", "/api/auth/sign-in/anonymous", {});
  const token = r.headers.get("set-auth-token");
  ok(r.status === 200 && token, `anonymous sign-in (${name})`, r.data);
  await call(token!, "PATCH", "/api/me", { displayName: name, locale: "en" });
  return token!;
}

const tick = () => call(null, "POST", "/api/cron/tick", undefined).then(() => fetch(`${BASE}/api/cron/tick`, { method: "POST", headers: { "x-cron-secret": CRON } }).then((r) => r.json()));
const db = async (sql: string) => {
  const { Pool } = await import("pg");
  const p = new Pool({ connectionString: process.env.DATABASE_URL || envVal("DATABASE_URL") || "postgres://alen:alen@127.0.0.1:25432/alen" });
  try { return (await p.query(sql)).rows; } finally { await p.end(); }
};

async function main() {
  const meta = await call(null, "GET", "/api/meta");
  ok(meta.status === 200 && meta.data.helplines?.length, "meta");

  ok((await call(null, "GET", "/api/me")).status === 401, "unauthenticated request is rejected");
  ok((await call(null, "POST", "/api/cron/tick")).status === 401, "cron without secret is rejected");

  const hana = await anonUser("Hana (demo)");
  const me = await call(hana, "GET", "/api/me");
  ok(me.status === 200 && me.data.displayName === "Hana (demo)" && me.data.locale === "en", "profile update", me.data);

  // contacts
  ok((await call(hana, "POST", "/api/trips", { plate: "3-A12345", minutes: 1 })).data?.error === "add_emergency_contact_first", "trip needs a contact first");
  const c = await call(hana, "POST", "/api/contacts", { name: "Sister (demo)", phone: "+251900000000" });
  ok(c.status === 201 && c.data.id && c.data.telegramLinked === false, "add emergency contact", c.data);

  // Telegram linking is verified: phone must match, a link works once, an old link stops working.
  const WH = envVal("TELEGRAM_WEBHOOK_SECRET");
  const tg = (update: unknown) =>
    fetch(`${BASE}/api/telegram/webhook`, { method: "POST", headers: { "content-type": "application/json", "x-telegram-bot-api-secret-token": WH }, body: JSON.stringify(update) });
  const code = async () => (await db(`select link_code from emergency_contact where id = '${c.data.id}'`))[0].link_code as string;
  const linked = async () => (await db(`select telegram_chat_id from emergency_contact where id = '${c.data.id}'`))[0].telegram_chat_id;
  ok((await fetch(`${BASE}/api/telegram/webhook`, { method: "POST", body: "{}" })).status === 401, "telegram webhook needs its secret");
  const stranger = { id: 900000001, first_name: "Stranger" };
  const sister = { id: 900000002, first_name: "Sister" };
  const firstCode = await code();
  await tg({ message: { chat: { id: stranger.id }, from: stranger, text: `/start ${firstCode}` } });
  ok(!(await linked()), "opening a link alone does not link when a phone number is saved");
  await tg({ message: { chat: { id: stranger.id }, from: stranger, contact: { phone_number: "+251911111111", user_id: stranger.id } } });
  ok(!(await linked()), "a different phone number is refused (forwarded link)");
  const rel = await call(hana, "POST", `/api/contacts/${c.data.id}/link`, {});
  ok(rel.status === 200 && rel.data.telegramLink && (await code()) !== firstCode, "sharing again creates a fresh link");
  await tg({ message: { chat: { id: stranger.id }, from: stranger, text: `/start ${firstCode}` } });
  await tg({ message: { chat: { id: stranger.id }, from: stranger, contact: { phone_number: "+251900000000", user_id: stranger.id } } });
  ok(!(await linked()), "the old link no longer works");
  await tg({ message: { chat: { id: sister.id }, from: sister, text: `/start ${await code()}` } });
  await tg({ message: { chat: { id: sister.id }, from: sister, contact: { phone_number: "0900000000", user_id: sister.id } } });
  ok(String(await linked()) === String(sister.id), "the right person confirming the saved number is linked");
  const after = await call(hana, "GET", "/api/contacts");
  ok(after.data.items[0].telegramName === "Sister" && after.data.items[0].telegramLink === null, "app shows who linked; no link offered once linked", after.data.items[0]);
  const used = await code();
  await tg({ message: { chat: { id: stranger.id }, from: stranger, text: `/start ${used}` } });
  ok(String(await linked()) === String(sister.id), "a linked contact cannot be taken over");
  const un = await call(hana, "DELETE", `/api/contacts/${c.data.id}/link`);
  ok(un.status === 200 && un.data.telegramLinked === false, "she can unlink a contact");

  // PINs
  ok((await call(hana, "PUT", "/api/me/pins", { safetyPin: "1234", duressPin: "1234" })).status === 400, "duress PIN must differ from safety PIN");
  const pins = await call(hana, "PUT", "/api/me/pins", { safetyPin: "1234", duressPin: "9999" });
  ok(pins.status === 200 && pins.data.hasSafetyPin && pins.data.hasDuressPin, "set safety + duress PIN", pins.data);
  ok((await call(hana, "PUT", "/api/me/pins", { safetyPin: "5555" })).status === 403, "changing PIN needs the current PIN");

  // Arrive Safe — happy path
  let t = await call(hana, "POST", "/api/trips", { plate: "3-a12345", vehicleType: "bajaj", destination: "Mexico square", minutes: 15, location: { lat: 9.0105, lng: 38.7377 } });
  ok(t.status === 201 && t.data.trip.plate === "3-A12345" && t.data.trip.status === "active", "start Arrive Safe trip", t.data);
  const tripId = t.data.trip.id;
  ok((await call(hana, "POST", `/api/trips/${tripId}/extend`, { minutes: 10 })).data.trip.promptsSent === 0, "extend trip");
  ok((await call(hana, "POST", `/api/trips/${tripId}/arrived`, {})).status === 401, "arrival needs PIN when set");
  ok((await call(hana, "POST", `/api/trips/${tripId}/arrived`, { pin: "0000" })).status === 403, "wrong PIN rejected");
  t = await call(hana, "POST", `/api/trips/${tripId}/arrived`, { pin: "1234" });
  ok(t.status === 200 && t.data.trip.status === "arrived", "arrived with safety PIN", t.data);

  // Arrive Safe — no answer → 3 prompts → alert
  t = await call(hana, "POST", "/api/trips", { plate: "2-B77777", minutes: 1, destination: "Piassa" });
  const silentId = t.data.trip.id;
  await call(hana, "POST", `/api/trips/${silentId}/location`, { lat: 9.0331, lng: 38.752 });
  await db(`update trip set next_action_at = now() - interval '1 second' where id = '${silentId}'`);
  for (let i = 1; i <= 3; i++) {
    const r = await tick();
    ok(r.trips.prompted >= 1, `tick ${i}: prompt ${i}/3 sent`, r);
    await db(`update trip set next_action_at = now() - interval '1 second' where id = '${silentId}'`);
  }
  const alertTick = await tick();
  ok(alertTick.trips.alerted >= 1, "tick 4: contacts alerted after 3 unanswered prompts", alertTick);
  t = await call(hana, "GET", `/api/trips/${silentId}`);
  ok(t.data.trip.status === "alerted", "trip marked alerted");
  const sms = await db(`select body from notification_log where body like '%2-B77777%' order by id desc limit 1`);
  ok(sms.length && sms[0].body.includes("maps.google.com"), "alert contains plate + last location", sms);

  // Arrive Safe — duress PIN
  t = await call(hana, "POST", "/api/trips", { plate: "3-C99999", minutes: 20 });
  const duressId = t.data.trip.id;
  t = await call(hana, "POST", `/api/trips/${duressId}/arrived`, { pin: "9999" });
  ok(t.status === 200 && t.data.trip.status === "arrived", "duress PIN looks like success to the phone", t.data);
  const d = await db(`select status, duress from trip where id = '${duressId}'`);
  ok(d[0].status === "alerted" && d[0].duress === true, "…but the server alerted her contacts", d);

  // SOS + guardian
  const selam = await anonUser("Selam (demo guardian)");
  ok((await call(selam, "PUT", "/api/me/guardian", { available: true })).status === 403, "unapproved guardian cannot go on duty");
  ok((await call(selam, "POST", "/api/me/guardian", { note: "I live in Lideta and finished first-aid training (demo)" })).status === 400,
    "a guardian request without name, phone, referee and agreements is refused");
  const application = (name: string, phone: string) => ({
    fullName: name, phone, area: "Lideta (demo)", organisation: "Demo women's association",
    referenceName: "Demo Referee", referencePhone: "0900000009",
    note: "I live in Lideta and finished first-aid training (demo)",
    agreeConduct: true, agreePrivacy: true, agreeVerification: true,
  });
  ok((await call(selam, "POST", "/api/me/guardian", application("Selam Demo", "0900000001"))).data?.guardianStatus === "pending",
    "full guardian request goes to admin review");
  const selamId = (await call(selam, "GET", "/api/me")).data.userId;
  // only this run's guardians are on duty, so the "closest few" rule is tested deterministically
  await db(`update app_profile set guardian_available = false, guardian_area = null where guardian_status = 'approved'`);
  await db(`update app_profile set guardian_status = 'approved' where user_id = '${selamId}'`); // admin approval
  ok((await call(selam, "PUT", "/api/me/guardian", { available: true, location: { lat: 9.0121, lng: 38.7391 } })).status === 200, "approved guardian goes on duty");
  // a second guardian ~1.5 km away: outside the first circle (1 km), inside the expanded one (2 km)
  const meron = await anonUser("Meron (demo far guardian)");
  await call(meron, "POST", "/api/me/guardian", application("Meron Demo", "0900000002"));
  const meronId = (await call(meron, "GET", "/api/me")).data.userId;
  await db(`update app_profile set guardian_status = 'approved' where user_id = '${meronId}'`);
  await call(meron, "PUT", "/api/me/guardian", { available: true, location: { lat: 9.0240, lng: 38.7377 } });

  const sos = await call(hana, "POST", "/api/sos", { location: { lat: 9.0105, lng: 38.7377 } });
  ok(sos.status === 201 && sos.data.guardiansNotified === 1, "SOS first alerts only the closest guardian(s)", sos.data);
  const sosId = sos.data.id;
  const smsLog = await db(`select 1 from notification_log where recipient = 'sms:+251900000001' and body like '%SOS%' and created_at > now() - interval '1 minute'`);
  ok(smsLog.length === 1, "the guardian also gets an SMS (no location in it)");
  ok(!(await call(meron, "GET", "/api/sos/guardian")).data.items.some((x: any) => x.id === sosId), "a guardian 1.5 km away is not alerted at first");
  let g = await call(selam, "GET", "/api/sos/guardian");
  const alert = g.data.items.find((x: any) => x.id === sosId);
  ok(alert && alert.exactLocation === false, "guardian sees only approximate area before accepting", alert);
  await db(`update sos set started_at = now() - interval '5 minutes' where id = '${sosId}'`);
  const tk = await tick();
  ok(tk.sos?.expanded === 1 && (await call(meron, "GET", "/api/sos/guardian")).data.items.some((x: any) => x.id === sosId),
    "nobody accepted in time → the circle grows and the farther guardian is alerted", tk);
  ok((await call(selam, "POST", `/api/sos/${sosId}/respond`, { status: "accepted" })).status === 200, "guardian accepts");
  g = await call(selam, "GET", "/api/sos/guardian");
  const accepted = g.data.items.find((x: any) => x.id === sosId);
  ok(accepted.exactLocation === true && Math.abs(accepted.lat - 9.0105) < 1e-6, "exact location revealed after accepting", accepted);
  const own = await call(hana, "GET", `/api/sos/${sosId}`);
  ok(own.data.responders.accepted === 1, "she sees a guardian is coming", own.data);
  ok((await call(selam, "GET", `/api/sos/${sosId}`)).status === 404, "guardian cannot read her SOS record");
  ok((await call(hana, "POST", `/api/sos/${sosId}/end`, { status: "resolved" })).status === 401, "ending SOS needs her PIN");
  ok((await call(hana, "POST", `/api/sos/${sosId}/end`, { status: "resolved", pin: "9999" })).status === 200, "duress PIN 'ends' SOS for the phone…");
  ok((await call(hana, "GET", `/api/sos/${sosId}`)).data.status === "active", "…but it stays active and contacts are told");
  ok((await call(hana, "POST", `/api/sos/${sosId}/end`, { status: "resolved", pin: "1234" })).status === 200, "SOS resolved with safety PIN");
  g = await call(selam, "GET", "/api/sos/guardian");
  ok(!g.data.items.some((x: any) => x.id === sosId), "location disappears for guardian after SOS ends");

  // Emergency contact who uses ALEN: enters the app code, she approves, then gets her alerts in the app
  const hc = (await call(hana, "GET", "/api/contacts")).data.items[0];
  ok(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(hc.appCode ?? ""), "contact has an app code to share", hc);
  ok((await call(selam, "POST", "/api/contacts/accept", { code: "WXYZ-2345" })).status === 404, "a wrong app code is refused");
  const acc = await call(selam, "POST", "/api/contacts/accept", { code: `Hi! My ALEN code for you: ${hc.appCode} (demo)` });
  ok(acc.status === 200 && acc.data.status === "pending", "pasting the invitation sends a request (not linked yet)", acc.data);
  let hcs = (await call(hana, "GET", "/api/contacts")).data.items.find((x: any) => x.id === hc.id);
  ok(hcs.appPendingName === "Selam (demo guardian)" && !hcs.appLinked, "she sees who asked and must approve", hcs);
  const hn = await call(hana, "GET", "/api/me/notices?after=0");
  ok(hn.data.items.some((n: any) => n.kind === "contact_request"), "she gets the request in her app inbox", hn.data);
  hcs = (await call(hana, "POST", `/api/contacts/${hc.id}/app`, { approve: true })).data;
  ok(hcs.appLinked === true && hcs.appCode === null, "approved: linked, code no longer shown", hcs);
  ok((await call(selam, "POST", "/api/contacts/accept", { code: hc.appCode })).status === 404, "the old app code is dead after use");
  ok((await call(selam, "GET", "/api/me/protecting")).data.items.some((x: any) => x.name === "Hana (demo)"), "the contact sees whom they protect");
  const sos2 = await call(hana, "POST", "/api/sos", { location: { lat: 9.0105, lng: 38.7377 } });
  const sn = await call(selam, "GET", "/api/me/notices?after=0");
  ok(sn.data.items.some((n: any) => n.kind === "contact_alert" && n.data.url?.includes("maps")), "her SOS reaches the contact inside the app, with a map link", sn.data);
  await call(hana, "POST", `/api/sos/${sos2.data.id}/end`, { status: "resolved", pin: "1234" });
  ok((await call(selam, "DELETE", `/api/me/protecting/${hc.id}`)).status === 200, "the contact can stop receiving her alerts");

  // Safety map
  const zones = await call(hana, "GET", "/api/places/zones?lat=9.012&lng=38.737&radius=3000&band=night");
  ok(zones.status === 200 && zones.data.items.some((z: any) => z.kind === "danger") && zones.data.items.some((z: any) => z.kind === "safe"),
    "zones near venue (demo data)", zones.data.items.length);
  ok(!zones.data.items.some((z: any) => z.reporters < 3), "places with fewer than 3 reporters are hidden");
  const z0 = zones.data.items.find((z: any) => z.kind === "danger");
  await db(`insert into zone_override (cell, time_band, reason) values ('${z0.cell}', '${z0.timeBand}', 'smoke test') on conflict do nothing`);
  const zonesAfter = await call(hana, "GET", "/api/places/zones?lat=9.012&lng=38.737&radius=3000&band=night");
  await db(`delete from zone_override where reason = 'smoke test'`);
  ok(!zonesAfter.data.items.some((z: any) => z.cell === z0.cell && z.timeBand === z0.timeBand), "a zone hidden by an admin disappears from the map");
  const rep = await call(hana, "POST", "/api/places/reports", { location: { lat: 9.02, lng: 38.75 }, kind: "danger", category: "poor_lighting", timeBand: "night", note: "Very dark, call 0911223344" });
  ok(rep.status === 201 && rep.data.counted, "add a place report", rep.data);
  const rep2 = await call(hana, "POST", "/api/places/reports", { location: { lat: 9.02, lng: 38.75 }, kind: "danger", category: "poor_lighting", timeBand: "night" });
  ok(rep2.data.counted === false, "same person cannot vote twice for a place on the same day");
  const note = await db(`select note from place_report where reporter_id = (select user_id from app_profile where display_name = 'Hana (demo)' limit 1) and note is not null limit 1`);
  ok(!note.length || !String(note[0].note).includes("0911223344"), "phone numbers never stored in notes", note);
  ok((await call(hana, "POST", "/api/places/reports", { location: { lat: 9.02, lng: 38.75 }, kind: "safe", category: "harassment" })).status === 400, "category must match kind");
  const route = await call(hana, "POST", "/api/places/route", { from: { lat: 9.0105, lng: 38.7377 }, to: { lat: 9.0331, lng: 38.752 } });
  ok(route.status === 200 && typeof route.data.available === "boolean", `safe route endpoint (available=${route.data.available})`, route.data);

  // Scam checker
  const scam = await call(hana, "POST", "/api/scam-check", {
    locale: "en",
    text: "URGENT! Housemaid jobs in Dubai. Free visa and ticket, salary 900 USD. Girls only age 18-25. Send your photo and passport copy to WhatsApp 0912345678. Registration fee 2000 birr via Telebirr.",
  });
  ok(scam.status === 200 && scam.data.risk === "high" && scam.data.flags.length >= 4, `scam ad → high risk (${scam.data.mode})`, scam.data);
  const fine = await call(hana, "POST", "/api/scam-check", { locale: "am", text: "Accountant needed. BA in accounting, 2 years experience. Apply with CV at our office, Bole road, Abay Trading PLC." });
  ok(fine.status === 200 && fine.data.risk === "low", "normal ad → low risk", fine.data);
  const am = await call(hana, "POST", "/api/scam-check", { locale: "am", text: "አስቸኳይ! ዱባይ የቤት ሰራተኛ። ነፃ ቪዛ። ሴቶች ብቻ። ፎቶ ላኪ።" });
  ok(am.status === 200 && am.data.risk === "high", "Amharic scam ad → high risk", am.data);
  const lic = await call(hana, "POST", "/api/scam-check", { locale: "en", text: "Fast Gulf Jobs (DEMO) is hiring cleaners for Qatar." });
  ok(lic.data.agency?.status === "revoked" && lic.data.flags.some((f: any) => f.code === "agency_not_licensed"), "agency licence lookup", lic.data);

  // Stories
  const list = await call(hana, "GET", "/api/stories?locale=en");
  ok(list.status === 200 && list.data.items.length >= 3, "published stories list");
  const crisis = await call(hana, "POST", "/api/stories", { language: "en", title: "Please", body: "He will kill me tonight, I am in danger now and I don't know what to do. Please someone help me now." });
  ok(crisis.status === 201 && crisis.data.crisis === true && crisis.data.status === "needs_review", "crisis story is never auto-published", crisis.data);
  const story = await call(hana, "POST", "/api/stories", { language: "en", title: "I learned to see the signs", body: "My friend Abebe at 0911000000 told me... Over months I noticed he controlled my money and my phone. Talking to a counsellor helped me plan safely." });
  ok(story.status === 201 && ["published", "needs_review"].includes(story.data.status), `story submitted → ${story.data.status}`, story.data);
  const mine = await call(hana, "GET", "/api/stories/mine?locale=en");
  ok(mine.data.items.length === 2 && !JSON.stringify(mine.data).includes("0911000000"), "phone numbers removed from stories");

  console.log(`\nAll ${passed} checks passed.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
