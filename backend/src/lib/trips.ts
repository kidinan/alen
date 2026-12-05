import { env } from "./env";
import { q, q1, tx, audit } from "./db";
import { alertContacts, mapsLink, pushToUser } from "./notify";
import { fmtTime, t } from "./messages";
import { getProfile } from "./profile";
import { verifyPin } from "./pin";
import { isValidLatLng, type LatLng } from "./geo";

export const VEHICLE_TYPES = ["taxi", "bajaj", "minibus", "bus", "ride_hail", "other"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export type TripRow = {
  id: string;
  user_id: string;
  plate: string;
  vehicle_type: VehicleType;
  origin_label: string | null;
  destination: string | null;
  started_at: Date;
  due_at: Date;
  status: "active" | "arrived" | "alerted" | "cancelled";
  prompts_sent: number;
  next_action_at: Date;
  lat: number | null;
  lng: number | null;
  last_location_at: Date | null;
  duress: boolean;
  alerted_at: Date | null;
};

const SELECT = `select id, user_id, plate, vehicle_type, origin_label, destination, started_at, due_at, status,
  prompts_sent, next_action_at, ST_Y(last_location::geometry) as lat, ST_X(last_location::geometry) as lng,
  last_location_at, duress, alerted_at from trip`;

export function tripJson(r: TripRow) {
  return {
    id: r.id,
    plate: r.plate,
    vehicleType: r.vehicle_type,
    originLabel: r.origin_label,
    destination: r.destination,
    startedAt: r.started_at,
    dueAt: r.due_at,
    // "alerted" because of a duress PIN must look like "arrived" to anyone holding her phone
    status: r.duress ? "arrived" : r.status,
    promptsSent: r.prompts_sent,
    maxPrompts: env.tripMaxPrompts,
    nextActionAt: r.next_action_at,
  };
}

export async function getTrip(userId: string, id: string) {
  return q1<TripRow>(`${SELECT} where id = $1 and user_id = $2`, [id, userId]);
}

export async function activeTrip(userId: string) {
  return q1<TripRow>(`${SELECT} where user_id = $1 and status = 'active' order by started_at desc limit 1`, [userId]);
}

export async function createTrip(
  userId: string,
  input: { plate: string; vehicleType: VehicleType; destination?: string; originLabel?: string; minutes: number; location?: LatLng },
) {
  // one active trip at a time: a new one replaces any forgotten active trip
  await q("update trip set status = 'cancelled', closed_at = now() where user_id = $1 and status = 'active'", [userId]);
  const loc = input.location && isValidLatLng(input.location) ? input.location : null;
  const row = await q1<{ id: string }>(
    `insert into trip (user_id, plate, vehicle_type, destination, origin_label, due_at, next_action_at,
                       last_location, last_location_at)
     values ($1, upper($2), $3, $4, $5, now() + make_interval(mins => $6), now() + make_interval(mins => $6),
             case when $7::float8 is null then null else ST_SetSRID(ST_MakePoint($8, $7), 4326)::geography end,
             case when $7::float8 is null then null else now() end)
     returning id`,
    [userId, input.plate.trim(), input.vehicleType, input.destination ?? null, input.originLabel ?? null, input.minutes,
     loc?.lat ?? null, loc?.lng ?? null],
  );
  await audit(userId, "trip.create", row!.id);
  return (await getTrip(userId, row!.id))!;
}

export async function extendTrip(userId: string, id: string, minutes: number) {
  const row = await q1<{ id: string }>(
    `update trip set due_at = greatest(due_at, now()) + make_interval(mins => $3),
                     next_action_at = greatest(due_at, now()) + make_interval(mins => $3),
                     prompts_sent = 0
      where id = $1 and user_id = $2 and status = 'active' returning id`,
    [id, userId, minutes],
  );
  return row ? getTrip(userId, id) : null;
}

export async function updateTripLocation(userId: string, id: string, p: LatLng) {
  await q(
    `update trip set last_location = ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, last_location_at = now()
      where id = $1 and user_id = $2 and status = 'active'`,
    [id, userId, p.lng, p.lat],
  );
}

export type CloseResult = "ok" | "pin_required" | "wrong_pin" | "not_active";

/**
 * "I arrived" or "cancel". If she set a safety PIN, it is required. If the DURESS PIN is entered,
 * the app is told "ok" (so whoever is forcing her sees success) but her contacts are alerted.
 */
export async function closeTrip(userId: string, id: string, kind: "arrived" | "cancelled", pin?: string): Promise<CloseResult> {
  const trip = await getTrip(userId, id);
  if (!trip || trip.status !== "active") return "not_active";
  const profile = await getProfile(userId);

  if (pin && verifyPin(pin, profile.duress_pin_hash)) {
    await q("update trip set duress = true where id = $1", [id]);
    await audit(userId, "trip.duress", id);
    await sendTripAlert({ ...trip, duress: true });
    return "ok";
  }
  if (profile.safety_pin_hash) {
    if (!pin) return "pin_required";
    if (!verifyPin(pin, profile.safety_pin_hash)) return "wrong_pin";
  }
  await q("update trip set status = $2, closed_at = now() where id = $1 and status = 'active'", [id, kind]);
  await audit(userId, `trip.${kind}`, id);
  return "ok";
}

async function sendTripAlert(trip: TripRow) {
  const profile = await getProfile(trip.user_id);
  const locale = profile.locale;
  const location = trip.lat != null && trip.lng != null
    ? `${mapsLink(trip.lat, trip.lng)} (${trip.last_location_at ? fmtTime(new Date(trip.last_location_at)) : ""})`
    : t("unknown", locale);
  const text = t("trip_alert_contact", locale, {
    name: profile.display_name || t("someone", locale),
    vehicle: trip.vehicle_type.replace("_", " "),
    plate: trip.plate,
    destination: trip.destination || t("unknown", locale),
    started: fmtTime(new Date(trip.started_at)),
    location,
  });
  await q("update trip set status = 'alerted', alerted_at = now(), closed_at = now() where id = $1", [trip.id]);
  const name = profile.display_name || t("someone", locale);
  const res = await alertContacts(trip.user_id, text, {
    title: t("contact_app_title", locale, { name }),
    ...(trip.lat != null && trip.lng != null ? { url: mapsLink(trip.lat, trip.lng) } : {}),
  });
  await audit(null, "trip.alert", trip.id, res);
  return res;
}

/**
 * Called every minute by the scheduler. Sends the 3 "did you arrive?" prompts, then alerts contacts.
 * Uses SKIP LOCKED so two overlapping ticks never double-send.
 */
export async function tickTrips(now = new Date()): Promise<{ prompted: number; alerted: number }> {
  let prompted = 0;
  let alerted = 0;
  const due = await tx(async (c) => {
    const res = await c.query<TripRow>(
      `${SELECT} where status = 'active' and next_action_at <= $1 order by next_action_at limit 50 for update skip locked`,
      [now],
    );
    for (const trip of res.rows) {
      if (trip.prompts_sent < env.tripMaxPrompts) {
        await c.query(
          "update trip set prompts_sent = prompts_sent + 1, next_action_at = $2::timestamptz + make_interval(secs => $3) where id = $1",
          [trip.id, now, env.tripPromptIntervalSec],
        );
      } else {
        await c.query("update trip set next_action_at = $2::timestamptz + interval '1 hour' where id = $1", [trip.id, now]);
      }
    }
    return res.rows;
  });

  for (const trip of due) {
    if (trip.prompts_sent < env.tripMaxPrompts) {
      const { locale } = await getProfile(trip.user_id);
      const n = trip.prompts_sent + 1;
      await pushToUser(trip.user_id, {
        title: t("trip_prompt_title", locale),
        body: t("trip_prompt_body", locale, { n, max: env.tripMaxPrompts }),
        data: { kind: "trip_prompt", tripId: trip.id, prompt: String(n) },
      });
      prompted++;
    } else {
      await sendTripAlert(trip);
      alerted++;
    }
  }
  return { prompted, alerted };
}
