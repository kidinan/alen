// Grid snapping for the safety map. A report is stored as the CENTRE of a ~75 m cell, never the
// raw GPS fix, so the server cannot reconstruct exactly where a reporter stood.

export const CELL_DEG = 0.0007; // ≈ 78 m of latitude; ≈ 77 m of longitude near Addis (9°N)

export type LatLng = { lat: number; lng: number };

export function isValidLatLng(p: Partial<LatLng> | null | undefined): p is LatLng {
  return (
    !!p &&
    typeof p.lat === "number" &&
    typeof p.lng === "number" &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}

export function cellOf(p: LatLng): { key: string; center: LatLng } {
  const i = Math.floor(p.lat / CELL_DEG);
  const j = Math.floor(p.lng / CELL_DEG);
  return {
    key: `${i}:${j}`,
    center: { lat: (i + 0.5) * CELL_DEG, lng: (j + 0.5) * CELL_DEG },
  };
}

export function cellPolygon(center: LatLng): [number, number][] {
  const h = CELL_DEG / 2;
  // GeoJSON order: [lng, lat], closed ring
  return [
    [center.lng - h, center.lat - h],
    [center.lng + h, center.lat - h],
    [center.lng + h, center.lat + h],
    [center.lng - h, center.lat + h],
    [center.lng - h, center.lat - h],
  ];
}

/** Round to ~110 m for guardian areas. */
export function coarse(p: LatLng): LatLng {
  return { lat: Math.round(p.lat * 1000) / 1000, lng: Math.round(p.lng * 1000) / 1000 };
}

export type TimeBand = "morning" | "day" | "evening" | "night";

/** Time band in Ethiopia (EAT, UTC+3). */
export function timeBandOf(date: Date = new Date()): TimeBand {
  const h = (date.getUTCHours() + 3) % 24;
  if (h >= 5 && h < 10) return "morning";
  if (h >= 10 && h < 17) return "day";
  if (h >= 17 && h < 21) return "evening";
  return "night";
}

export const TIME_BANDS: TimeBand[] = ["morning", "day", "evening", "night"];

export function pointSql(p: LatLng): string {
  // used only with numbers validated by isValidLatLng
  return `ST_SetSRID(ST_MakePoint(${Number(p.lng)}, ${Number(p.lat)}), 4326)::geography`;
}
