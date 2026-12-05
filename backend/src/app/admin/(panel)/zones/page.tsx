import { q } from "@/lib/db";
import { env } from "@/lib/env";
import { setZoneHidden } from "@/lib/admin-actions";

type Row = {
  cell: string;
  time_band: string;
  lat: number;
  lng: number;
  danger: string;
  safe: string;
  danger_cats: string[] | null;
  safe_cats: string[] | null;
  last_at: Date;
  hidden_reason: string | null;
  hidden: boolean;
};

const fmt = (d: Date) => new Date(d).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa" });

// Who makes a zone: the women using the app. Each report is snapped to a ~75 m square, one vote per person
// per square per time band per day; a square becomes a zone only when ZONE_MIN_REPORTERS different people agree
// and the opposite opinion is outnumbered; reports older than ZONE_MAX_AGE_DAYS stop counting.
// Admins do not draw zones. They can only HIDE a zone (false or malicious reports, a private home, a business
// being targeted) — reporter identities are never shown here.
export default async function ZonesPage() {
  const rows = await q<Row>(
    `select r.cell, r.time_band,
            ST_Y(min(r.location::geometry)) as lat, ST_X(min(r.location::geometry)) as lng,
            count(distinct r.reporter_id) filter (where r.kind = 'danger') as danger,
            count(distinct r.reporter_id) filter (where r.kind = 'safe')   as safe,
            array_remove(array_agg(distinct r.category) filter (where r.kind = 'danger'), null) as danger_cats,
            array_remove(array_agg(distinct r.category) filter (where r.kind = 'safe'), null)   as safe_cats,
            max(r.created_at) as last_at,
            max(o.reason) as hidden_reason, bool_or(o.cell is not null) as hidden
       from place_report r
       left join zone_override o on o.cell = r.cell and o.time_band = r.time_band
      where r.created_at > now() - make_interval(days => $1)
      group by r.cell, r.time_band
     having count(distinct r.reporter_id) >= 2
      order by count(distinct r.reporter_id) desc, max(r.created_at) desc
      limit 300`,
    [env.zoneMaxAgeDays],
  );
  const min = env.zoneMinReporters;
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold text-plum-dark">Map zones</h1>
        <p className="text-sm text-muted">
          Zones come from the women using the app, not from admins. A report is snapped to a ~75 m square; a square
          shows as a <b>danger</b> or <b>safe</b> zone for a time of day only when at least {min} different people
          agree and the opposite view is outnumbered. Each person counts once per square per day, and reports older
          than {env.zoneMaxAgeDays} days stop counting. Notes are shown only after review (Map notes).
        </p>
        <p className="text-sm text-muted">
          Your job here: <b>hide</b> a zone that looks false or malicious (e.g. many new accounts on one square, a
          private home, a business someone is targeting). Hidden zones disappear from the map, alerts and safe routes.
          Squares with fewer than {min} reporters are listed so you can see what is building up; they are not shown to users.
        </p>
      </header>
      <section className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-lavender text-left text-xs uppercase text-muted">
            <tr>
              <th className="px-4 py-2">Square</th><th className="px-4 py-2">Time</th><th className="px-4 py-2">Danger / safe votes</th>
              <th className="px-4 py-2">Categories</th><th className="px-4 py-2">Shown as</th><th className="px-4 py-2">Last report</th><th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-lavender-deep">
            {rows.map((r) => {
              const d = Number(r.danger), s = Number(r.safe);
              const kind = d >= min && d > s ? "danger" : s >= min && s > d ? "safe" : null;
              return (
                <tr key={`${r.cell}/${r.time_band}`} className={r.hidden ? "opacity-60" : ""}>
                  <td className="px-4 py-2">
                    <a className="underline" target="_blank" rel="noreferrer"
                       href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`}>
                      {Number(r.lat).toFixed(4)}, {Number(r.lng).toFixed(4)}
                    </a>
                  </td>
                  <td className="px-4 py-2">{r.time_band}</td>
                  <td className="px-4 py-2">{d} / {s}</td>
                  <td className="px-4 py-2 text-xs">{[...(r.danger_cats ?? []), ...(r.safe_cats ?? [])].join(", ").replaceAll("_", " ")}</td>
                  <td className="px-4 py-2">
                    {r.hidden ? <span className="badge bg-lavender text-muted">hidden{r.hidden_reason ? `: ${r.hidden_reason}` : ""}</span>
                      : kind === "danger" ? <span className="badge bg-danger-soft text-danger">danger</span>
                      : kind === "safe" ? <span className="badge bg-sage-soft text-sage">safe</span>
                      : <span className="text-xs text-muted">not yet ({Math.max(d, s)}/{min})</span>}
                  </td>
                  <td className="px-4 py-2">{fmt(r.last_at)}</td>
                  <td className="px-4 py-2">
                    <form action={setZoneHidden} className="flex gap-2">
                      <input type="hidden" name="cell" value={r.cell} />
                      <input type="hidden" name="band" value={r.time_band} />
                      {r.hidden ? (
                        <button name="hide" value="0" className="btn-ghost">Show again</button>
                      ) : (
                        <>
                          <input name="reason" placeholder="reason" className="w-28 rounded-xl border border-lavender-deep px-2 py-1" />
                          <button name="hide" value="1" className="btn-danger">Hide</button>
                        </>
                      )}
                    </form>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No reports yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
