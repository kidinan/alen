import { env } from "./env";
import { q } from "./db";
import { cellOf, cellPolygon, timeBandOf, type LatLng, type TimeBand } from "./geo";

export const DANGER_CATEGORIES = ["harassment", "assault", "robbery", "poor_lighting", "isolated", "drunk_groups", "other"] as const;
export const SAFE_CATEGORIES = ["well_lit", "busy", "police_nearby", "women_friendly", "safe_haven", "other"] as const;

export type ReportInput = {
  location: LatLng;
  kind: "danger" | "safe";
  category: string;
  timeBand?: TimeBand;
  note?: string;
  noteStatus?: "none" | "approved" | "rejected" | "pending";
};

export function validCategory(kind: "danger" | "safe", category: string) {
  return (kind === "danger" ? DANGER_CATEGORIES : SAFE_CATEGORIES).includes(category as never);
}

/** Returns false when she already reported this cell/time/kind today (one vote per person per day). */
export async function addReport(userId: string, r: ReportInput): Promise<boolean> {
  const cell = cellOf(r.location);
  const rows = await q(
    `insert into place_report (reporter_id, cell, location, kind, category, time_band, note, note_status)
     values ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6, $7, $8, $9)
     on conflict do nothing returning id`,
    [userId, cell.key, cell.center.lng, cell.center.lat, r.kind, r.category, r.timeBand ?? timeBandOf(),
     // pending notes are kept for admin review but never shown on the map; rejected notes are dropped
     r.note && r.noteStatus !== "rejected" ? r.note : null, r.note ? r.noteStatus ?? "pending" : "none"],
  );
  return rows.length > 0;
}

export type Zone = {
  cell: string;
  kind: "danger" | "safe";
  timeBand: TimeBand;
  lat: number;
  lng: number;
  reporters: number;
  opposing: number;
  categories: string[];
  notes: string[];
  lastReportAt: Date;
  polygon: [number, number][];
};

/**
 * Confirmed zones near a point. A cell+time band becomes a zone only when at least
 * ZONE_MIN_REPORTERS different people agree, and the opposite opinion is outnumbered.
 */
export async function zonesNear(center: LatLng, radiusM: number, band?: TimeBand): Promise<Zone[]> {
  const rows = await q<{
    cell: string; time_band: TimeBand; lat: number; lng: number;
    danger: string; safe: string; danger_cats: string[]; safe_cats: string[]; notes: string[] | null; last_at: Date;
  }>(
    `select cell, time_band,
            ST_Y(min(location::geometry)) as lat, ST_X(min(location::geometry)) as lng,
            count(distinct reporter_id) filter (where kind = 'danger') as danger,
            count(distinct reporter_id) filter (where kind = 'safe')   as safe,
            array_remove(array_agg(distinct category) filter (where kind = 'danger'), null) as danger_cats,
            array_remove(array_agg(distinct category) filter (where kind = 'safe'), null)   as safe_cats,
            (array_agg(note order by created_at desc) filter (where note is not null and note_status = 'approved'))[1:3] as notes,
            max(created_at) as last_at
       from place_report
      where created_at > now() - make_interval(days => $4)
        and ST_DWithin(location, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3)
        and ($5::text is null or time_band = $5)
        and not exists (select 1 from zone_override o where o.cell = place_report.cell and o.time_band = place_report.time_band)
        -- reports from accounts younger than ZONE_MIN_ACCOUNT_AGE_H don't count yet (one person, many new accounts)
        and not exists (select 1 from app_profile p where p.user_id = place_report.reporter_id
                          and p.created_at > now() - make_interval(hours => $6))
      group by cell, time_band`,
    [center.lng, center.lat, radiusM, env.zoneMaxAgeDays, band ?? null, env.zoneMinAccountAgeH],
  );
  const out: Zone[] = [];
  for (const r of rows) {
    const danger = Number(r.danger);
    const safe = Number(r.safe);
    let kind: "danger" | "safe" | null = null;
    if (danger >= env.zoneMinReporters && danger > safe) kind = "danger";
    else if (safe >= env.zoneMinReporters && safe > danger) kind = "safe";
    if (!kind) continue;
    const c = { lat: Number(r.lat), lng: Number(r.lng) };
    out.push({
      cell: r.cell,
      kind,
      timeBand: r.time_band,
      lat: c.lat,
      lng: c.lng,
      reporters: kind === "danger" ? danger : safe,
      opposing: kind === "danger" ? safe : danger,
      categories: (kind === "danger" ? r.danger_cats : r.safe_cats) ?? [],
      notes: r.notes ?? [],
      lastReportAt: r.last_at,
      polygon: cellPolygon(c),
    });
  }
  return out;
}

export type RouteResult =
  | { available: false; reason: string }
  | {
      available: true;
      profile: string;
      geometry: [number, number][]; // [lng, lat]
      distanceM: number;
      durationS: number;
      avoidedZones: number;
    };

/** Safe route: OpenRouteService directions that avoid confirmed danger zones for the current time band. */
export async function safeRoute(from: LatLng, to: LatLng, mode: "walk" | "drive" = "walk"): Promise<RouteResult> {
  if (!env.orsApiKey) return { available: false, reason: "routing_not_configured" };
  const mid = { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 };
  const halfSpanM = Math.hypot((from.lat - to.lat) * 111_000, (from.lng - to.lng) * 110_000) / 2 + 1000;
  const zones = (await zonesNear(mid, halfSpanM, timeBandOf())).filter((z) => z.kind === "danger").slice(0, 50);

  // never ask ORS to avoid the cell she is standing in or going to
  const fromCell = cellOf(from).key;
  const toCell = cellOf(to).key;
  const avoid = zones.filter((z) => z.cell !== fromCell && z.cell !== toCell);

  const profile = mode === "drive" ? "driving-car" : "foot-walking";
  const body: Record<string, unknown> = { coordinates: [[from.lng, from.lat], [to.lng, to.lat]] };
  if (avoid.length) {
    body.options = { avoid_polygons: { type: "MultiPolygon", coordinates: avoid.map((z) => [z.polygon]) } };
  }
  try {
    const res = await fetch(`https://api.openrouteservice.org/v2/directions/${profile}/geojson`, {
      method: "POST",
      headers: { Authorization: env.orsApiKey, "content-type": "application/json", accept: "application/geo+json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { available: false, reason: `routing_error_${res.status}` };
    const data = (await res.json()) as {
      features: { geometry: { coordinates: [number, number][] }; properties: { summary: { distance: number; duration: number } } }[];
    };
    const f = data.features?.[0];
    if (!f) return { available: false, reason: "no_route" };
    return {
      available: true,
      profile,
      geometry: f.geometry.coordinates,
      distanceM: f.properties.summary.distance,
      durationS: f.properties.summary.duration,
      avoidedZones: avoid.length,
    };
  } catch (e) {
    return { available: false, reason: `routing_unreachable: ${(e as Error).message}` };
  }
}
