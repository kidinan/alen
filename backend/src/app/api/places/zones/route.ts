import { HttpError, handle, json, requireUser } from "@/lib/http";
import { zonesNear } from "@/lib/places";
import { TIME_BANDS, timeBandOf, type TimeBand } from "@/lib/geo";

// GET /api/places/zones?lat=9.01&lng=38.73&radius=3000&band=now|all|night|...
export const GET = handle(async (req: Request) => {
  await requireUser();
  const sp = new URL(req.url).searchParams;
  const lat = Number(sp.get("lat"));
  const lng = Number(sp.get("lng"));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, "lat_lng_required");
  const radius = Math.min(Math.max(Number(sp.get("radius") ?? 3000), 100), 20000);
  const bandParam = sp.get("band") ?? "now";
  const band: TimeBand | undefined =
    bandParam === "all" ? undefined : TIME_BANDS.includes(bandParam as TimeBand) ? (bandParam as TimeBand) : timeBandOf();
  return json({ band: band ?? "all", items: await zonesNear({ lat, lng }, radius, band) });
});
