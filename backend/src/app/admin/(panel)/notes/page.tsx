import { q } from "@/lib/db";
import { decideNote } from "@/lib/admin-actions";

type Row = { id: string; kind: string; category: string; time_band: string; note: string; lat: number; lng: number; created_at: Date };

export default async function NotesPage() {
  const rows = await q<Row>(
    `select id, kind, category, time_band, note, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng, created_at
       from place_report where note_status = 'pending' and note is not null order by created_at asc limit 100`,
  );
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Map notes</h1>
        <p className="text-sm text-muted">
          Short notes on safety-map reports that the AI could not check. Approve only notes that describe the place —
          never names of people or businesses, phone numbers, or anything targeting a group.
        </p>
      </header>
      {rows.length === 0 && <div className="card text-sm text-muted">No notes waiting.</div>}
      <div className="grid gap-3">
        {rows.map((r) => (
          <form key={r.id} action={decideNote} className="card flex flex-wrap items-center gap-3">
            <input type="hidden" name="id" value={r.id} />
            <span className={`badge ${r.kind === "danger" ? "bg-danger-soft text-danger" : "bg-sage-soft text-sage"}`}>
              {r.kind} · {r.category.replace("_", " ")} · {r.time_band}
            </span>
            <span className="flex-1 text-sm">“{r.note}”</span>
            <a className="text-xs text-plum underline" target="_blank" href={`https://www.openstreetmap.org/?mlat=${r.lat}&mlon=${r.lng}#map=18/${r.lat}/${r.lng}`}>map</a>
            <button name="decision" value="approve" className="btn-safe">Approve</button>
            <button name="decision" value="reject" className="btn-danger">Reject</button>
          </form>
        ))}
      </div>
    </div>
  );
}
