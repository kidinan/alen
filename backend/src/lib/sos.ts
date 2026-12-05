import { env } from "./env";
import { q, q1, audit } from "./db";
import { alertContacts, mapsLink, pushToUser, smsTo } from "./notify";
import { fmtDistance, t } from "./messages";
import { getProfile } from "./profile";
import { coarse, type LatLng } from "./geo";
import { verifyPin } from "./pin";
import { underLimit } from "./rate";

type SosRow = {
  id: string;
  user_id: string;
  status: "active" | "resolved" | "cancelled";
  lat: number;
  lng: number;
  location_at: Date;
  radius_m: number;
  started_at: Date;
  ended_at: Date | null;
};

const SELECT = `select id, user_id, status, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng,
  location_at, radius_m, started_at, ended_at from sos`;

async function responseCounts(sosId: string) {
  const rows = await q<{ status: string; n: string }>(
    "select status, count(*) as n from sos_response where sos_id = $1 group by status",
    [sosId],
  );
  const out: Record<string, number> = { notified: 0, accepted: 0, arrived: 0, declined: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

export async function sosForOwner(userId: string, id: string) {
  const s = await q1<SosRow>(`${SELECT} where id = $1 and user_id = $2`, [id, userId]);
  if (!s) return null;
  return { id: s.id, status: s.status, startedAt: s.started_at, endedAt: s.ended_at, responders: await responseCounts(s.id) };
}

/** Start (or refresh) her SOS: notify nearby verified guardians + her emergency contacts. */
export async function startSos(userId: string, loc: LatLng, tripId?: string) {
  const existing = await q1<SosRow>(`${SELECT} where user_id = $1 and status = 'active' order by started_at desc limit 1`, [userId]);
  if (existing) {
    await updateSosLocation(userId, existing.id, loc);
    return { id: existing.id, guardiansNotified: 0, contactsAlerted: 0, alreadyActive: true };
  }

  const sos = await q1<{ id: string }>(
    `insert into sos (user_id, location, radius_m, trip_id)
     values ($1, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, $4, $5) returning id`,
    [userId, loc.lng, loc.lat, env.sosRadiusM, tripId ?? null],
  );
  const sosId = sos!.id;
  await audit(userId, "sos.start", sosId);

  // Never block an SOS — but someone starting SOS after SOS (testing, or abusing it) stops reaching volunteers
  // after 5 in an hour; her contacts are still alerted every time.
  const guardiansNotified = (await underLimit(`sos-guardians:${userId}`, 5, 3600)) ? await notifyGuardians(sosId, env.sosRadiusM) : 0;

  const profile = await getProfile(userId);
  const name = profile.display_name || t("someone", profile.locale);
  const contacts = await alertContacts(
    userId,
    t("sos_contact", profile.locale, { name, location: mapsLink(loc.lat, loc.lng) }),
    { title: t("contact_app_title", profile.locale, { name }), url: mapsLink(loc.lat, loc.lng) },
  );
  return { id: sosId, guardiansNotified, contactsAlerted: contacts.sent, alreadyActive: false };
}

/**
 * Alert the closest guardians within radiusM who were not alerted yet for this SOS: admin-approved, on duty,
 * area fresh, not herself. At most SOS_MAX_GUARDIANS per round, so a crowd of strangers never converges on her.
 * Each gets an urgent push AND an SMS to the phone number the admin verified (works without the app open / push).
 */
async function notifyGuardians(sosId: string, radiusM: number): Promise<number> {
  const guardians = await q<{ user_id: string; distance_m: number; locale: "am" | "en" | "om"; phone: string | null }>(
    `select p.user_id, ST_Distance(p.guardian_area, s.location) as distance_m, p.locale,
            p.guardian_application->>'phone' as phone
       from app_profile p, sos s
      where s.id = $1
        and p.guardian_status = 'approved' and p.guardian_available
        and (not p.is_demo or $5)
        and p.user_id <> s.user_id
        and p.guardian_area is not null
        and p.guardian_area_at > now() - make_interval(mins => $2)
        and ST_DWithin(p.guardian_area, s.location, $3)
        and not exists (select 1 from sos_response r where r.sos_id = s.id and r.guardian_id = p.user_id)
      order by distance_m limit $4`,
    [sosId, env.guardianAreaMaxAgeMin, radiusM, env.sosMaxGuardians, env.demoMode],
  );
  for (const g of guardians) {
    await q("insert into sos_response (sos_id, guardian_id) values ($1, $2) on conflict do nothing", [sosId, g.user_id]);
    const distance = fmtDistance(g.distance_m);
    await pushToUser(g.user_id, {
      title: t("sos_guardian_title", g.locale),
      body: t("sos_guardian_body", g.locale, { distance }),
      data: { kind: "sos_nearby", sosId },
    });
    if (g.phone) await smsTo(g.phone, t("sos_guardian_sms", g.locale, { distance }));
  }
  if (guardians.length) await audit(null, "sos.guardians_notified", sosId, { radiusM, n: guardians.length });
  return guardians.length;
}

/**
 * Called every minute by the scheduler: an SOS that nobody accepted within SOS_EXPAND_AFTER_SEC grows once
 * to SOS_EXPAND_RADIUS_M. The UPDATE claims the row, so overlapping ticks never expand twice.
 */
export async function tickSos(): Promise<{ expanded: number; guardiansNotified: number }> {
  const rows = await q<{ id: string; radius_m: number }>(
    `update sos s set expanded_at = now(), radius_m = greatest(s.radius_m, $1)
      where s.status = 'active' and s.expanded_at is null
        and s.started_at < now() - make_interval(secs => $2)
        and not exists (select 1 from sos_response r where r.sos_id = s.id and r.status in ('accepted','arrived'))
      returning s.id, s.radius_m`,
    [env.sosExpandRadiusM, env.sosExpandAfterSec],
  );
  let guardiansNotified = 0;
  for (const r of rows) guardiansNotified += await notifyGuardians(r.id, r.radius_m);
  return { expanded: rows.length, guardiansNotified };
}

export async function updateSosLocation(userId: string, id: string, loc: LatLng) {
  await q(
    `update sos set location = ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, location_at = now()
      where id = $1 and user_id = $2 and status = 'active'`,
    [id, userId, loc.lng, loc.lat],
  );
}

/**
 * Ending an SOS needs her safety PIN when she set one. The DURESS PIN answers "ok" but keeps the
 * SOS running and tells her contacts she was forced to cancel it.
 */
export async function endSos(
  userId: string,
  id: string,
  status: "resolved" | "cancelled",
  pin?: string,
): Promise<"ok" | "pin_required" | "wrong_pin" | "not_active"> {
  const active = await q1<{ id: string }>("select id from sos where id = $1 and user_id = $2 and status = 'active'", [id, userId]);
  if (!active) return "not_active";
  const profile = await getProfile(userId);
  if (pin && verifyPin(pin, profile.duress_pin_hash)) {
    await audit(userId, "sos.duress", id);
    const name = profile.display_name || t("someone", profile.locale);
    await alertContacts(userId, t("sos_duress_contact", profile.locale, { name }), { title: t("contact_app_title", profile.locale, { name }) });
    return "ok";
  }
  if (profile.safety_pin_hash) {
    if (!pin) return "pin_required";
    if (!verifyPin(pin, profile.safety_pin_hash)) return "wrong_pin";
  }
  await q("update sos set status = $3, ended_at = now() where id = $1 and user_id = $2 and status = 'active'", [id, userId, status]);
  await audit(userId, `sos.${status}`, id);
  return "ok";
}

/**
 * What a guardian sees. Before accepting she only gets distance + an area rounded to ~110 m;
 * the exact live location is revealed only after she accepts, and never after the SOS ends.
 */
export async function sosForGuardian(guardianId: string) {
  const rows = await q<SosRow & { response: string; distance_m: number | null }>(
    `select s.id, s.user_id, s.status, ST_Y(s.location::geometry) as lat, ST_X(s.location::geometry) as lng,
            s.location_at, s.radius_m, s.started_at, s.ended_at, r.status as response,
            ST_Distance(p.guardian_area, s.location) as distance_m
       from sos_response r join sos s on s.id = r.sos_id
       left join app_profile p on p.user_id = r.guardian_id
      where r.guardian_id = $1 and s.status = 'active' and r.status <> 'declined'
      order by s.started_at desc`,
    [guardianId],
  );
  return rows.map((r) => {
    const exact = r.response === "accepted" || r.response === "arrived";
    const pos = exact ? { lat: r.lat, lng: r.lng } : coarse({ lat: r.lat, lng: r.lng });
    return {
      id: r.id,
      response: r.response,
      startedAt: r.started_at,
      locationAt: r.location_at,
      distanceM: r.distance_m,
      exactLocation: exact,
      lat: pos.lat,
      lng: pos.lng,
    };
  });
}

export async function respondToSos(guardianId: string, sosId: string, status: "accepted" | "arrived" | "declined") {
  const row = await q1<{ user_id: string }>(
    `update sos_response r set status = $3, updated_at = now()
       from sos s where s.id = r.sos_id and r.sos_id = $1 and r.guardian_id = $2 and s.status = 'active'
     returning s.user_id`,
    [sosId, guardianId, status],
  );
  if (!row) return false;
  await audit(guardianId, `sos.${status}`, sosId);
  if (status === "accepted") {
    const { locale } = await getProfile(row.user_id);
    await pushToUser(row.user_id, {
      title: t("sos_helper_coming", locale),
      body: t("sos_helper_coming", locale),
      data: { kind: "sos_update", sosId },
    });
  }
  return true;
}

/** Guardian mode on/off + her coarse area (rounded to ~110 m before it is stored). */
export async function setGuardianPresence(userId: string, available: boolean, loc?: LatLng) {
  const c = loc ? coarse(loc) : null;
  await q(
    `update app_profile set guardian_available = $2,
            guardian_area = case when not $2 then null when $3::float8 is null then guardian_area else ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography end,
            guardian_area_at = case when not $2 then null when $3::float8 is null then guardian_area_at else now() end,
            updated_at = now()
      where user_id = $1 and guardian_status = 'approved'`,
    [userId, available, c?.lat ?? null, c?.lng ?? null],
  );
}
