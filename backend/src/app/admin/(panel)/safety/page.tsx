import { q } from "@/lib/db";

type Sos = { id: string; status: string; started_at: Date; ended_at: Date | null; notified: string; accepted: string };
type Trip = { id: string; plate: string; vehicle_type: string; status: string; duress: boolean; prompts_sent: number; due_at: Date; alerted_at: Date | null };

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa" }) : "—");

// Deliberately shows NO locations and NO user names: admins monitor that the system works, not where women are.
export default async function SafetyPage() {
  const [sos, trips] = await Promise.all([
    q<Sos>(
      `select s.id, s.status, s.started_at, s.ended_at,
              count(r.*) as notified, count(r.*) filter (where r.status in ('accepted','arrived')) as accepted
         from sos s left join sos_response r on r.sos_id = s.id
        group by s.id order by s.started_at desc limit 50`,
    ),
    q<Trip>("select id, plate, vehicle_type, status, duress, prompts_sent, due_at, alerted_at from trip order by started_at desc limit 50"),
  ]);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">SOS &amp; Arrive Safe</h1>
        <p className="text-sm text-muted">Health of the safety features. No names or locations are shown here by design.</p>
      </header>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold text-plum-dark">SOS</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="bg-lavender text-left text-xs uppercase text-muted">
            <tr><th className="px-4 py-2">Started</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Guardians notified</th><th className="px-4 py-2">Accepted</th><th className="px-4 py-2">Ended</th></tr>
          </thead>
          <tbody className="divide-y divide-lavender-deep">
            {sos.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-2">{fmt(s.started_at)}</td>
                <td className="px-4 py-2"><span className={`badge ${s.status === "active" ? "bg-danger text-white" : "bg-lavender text-muted"}`}>{s.status}</span></td>
                <td className="px-4 py-2">{s.notified}</td>
                <td className="px-4 py-2">{s.accepted}</td>
                <td className="px-4 py-2">{fmt(s.ended_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold text-plum-dark">Arrive Safe trips</h2>
        <table className="mt-2 w-full text-sm">
          <thead className="bg-lavender text-left text-xs uppercase text-muted">
            <tr><th className="px-4 py-2">Vehicle</th><th className="px-4 py-2">Due</th><th className="px-4 py-2">Prompts</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Alerted</th></tr>
          </thead>
          <tbody className="divide-y divide-lavender-deep">
            {trips.map((t) => (
              <tr key={t.id}>
                <td className="px-4 py-2">{t.vehicle_type.replace("_", " ")} · <span className="font-mono">{t.plate}</span></td>
                <td className="px-4 py-2">{fmt(t.due_at)}</td>
                <td className="px-4 py-2">{t.prompts_sent}/3</td>
                <td className="px-4 py-2">
                  <span className={`badge ${t.status === "alerted" ? "bg-danger-soft text-danger" : t.status === "arrived" ? "bg-sage-soft text-sage" : "bg-lavender text-plum-dark"}`}>
                    {t.status}{t.duress ? " (duress PIN)" : ""}
                  </span>
                </td>
                <td className="px-4 py-2">{fmt(t.alerted_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
