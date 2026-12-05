import { q } from "@/lib/db";
import { setGuardianStatus } from "@/lib/admin-actions";

type Row = {
  user_id: string;
  display_name: string | null;
  guardian_status: string;
  guardian_note: string | null;
  guardian_available: boolean;
  guardian_area_at: Date | null;
  responses: string;
};

export default async function GuardiansPage() {
  const rows = await q<Row>(
    `select p.user_id, p.display_name, p.guardian_status, p.guardian_note, p.guardian_available, p.guardian_area_at,
            (select count(*) from sos_response r where r.guardian_id = p.user_id and r.status in ('accepted','arrived')) as responses
       from app_profile p where p.guardian_status <> 'none'
      order by case p.guardian_status when 'pending' then 0 when 'approved' then 1 else 2 end, p.updated_at desc`,
  );
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Guardians</h1>
        <p className="text-sm text-muted">
          Only approved guardians receive SOS alerts. Verify each person (call them, check ID in person, or a partner
          organisation vouches) before approving. Guardians never see exact locations until they accept an alert.
        </p>
      </header>
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((g) => (
          <div key={g.user_id} className="card space-y-3">
            <div className="flex items-center justify-between">
              <div className="font-semibold">{g.display_name || "Unnamed user"}</div>
              <span className={`badge ${
                g.guardian_status === "approved" ? "bg-sage-soft text-sage"
                : g.guardian_status === "pending" ? "bg-coral-soft text-coral"
                : "bg-danger-soft text-danger"}`}>{g.guardian_status}</span>
            </div>
            {g.guardian_note && <p className="rounded-xl bg-lavender p-3 text-sm">“{g.guardian_note}”</p>}
            <div className="text-xs text-muted">
              {g.guardian_available ? "On duty" : "Off duty"}
              {g.guardian_area_at && ` · area updated ${new Date(g.guardian_area_at).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa" })}`}
              {` · helped ${g.responses} time(s)`}
            </div>
            <form action={setGuardianStatus} className="flex flex-wrap gap-2">
              <input type="hidden" name="userId" value={g.user_id} />
              {g.guardian_status !== "approved" && <button name="status" value="approved" className="btn-safe">Approve</button>}
              {g.guardian_status === "pending" && <button name="status" value="rejected" className="btn-ghost">Decline</button>}
              {g.guardian_status === "approved" && <button name="status" value="suspended" className="btn-danger">Suspend</button>}
            </form>
          </div>
        ))}
        {rows.length === 0 && <div className="card text-sm text-muted">No guardian requests yet.</div>}
      </div>
    </div>
  );
}
