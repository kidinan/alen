import { q } from "@/lib/db";
import { setGuardianStatus } from "@/lib/admin-actions";
import { GUARDIAN_CHECKS, type GuardianApplication } from "@/lib/guardian";

type Row = {
  user_id: string;
  display_name: string | null;
  guardian_status: string;
  guardian_note: string | null;
  guardian_application: GuardianApplication | null;
  guardian_checks: Record<string, boolean | string>;
  guardian_reviewed_at: Date | null;
  guardian_available: boolean;
  guardian_area_at: Date | null;
  responses: string;
};

const fmt = (d: Date | null) => (d ? new Date(d).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa" }) : "");

export default async function GuardiansPage({ searchParams }: { searchParams: Promise<{ err?: string; id?: string }> }) {
  const sp = await searchParams;
  const rows = await q<Row>(
    `select p.user_id, p.display_name, p.guardian_status, p.guardian_note, p.guardian_application, p.guardian_checks,
            p.guardian_reviewed_at, p.guardian_available, p.guardian_area_at,
            (select count(*) from sos_response r where r.guardian_id = p.user_id and r.status in ('accepted','arrived')) as responses
       from app_profile p where p.guardian_status <> 'none'
      order by case p.guardian_status when 'pending' then 0 when 'approved' then 1 else 2 end, p.updated_at desc`,
  );
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Guardians</h1>
        <p className="text-sm text-muted">
          An approved guardian receives the location of a woman in danger, so a wrong approval can put her at risk
          (an abuser could apply to find her). Approve only after every check below: call the volunteer, see their ID
          in person, call the referee, and brief them on the code of conduct. Prefer volunteers a partner
          organisation (women&apos;s association, health centre, kebele office) already knows. The SOS radius is
          small (the closest few guardians first), and guardians see only a rough area until they accept.
        </p>
      </header>
      {sp.err === "checks" && (
        <div className="card border-danger bg-danger-soft text-sm text-danger">
          Not approved: tick every verification check first.
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {rows.map((g) => {
          const a = g.guardian_application;
          return (
            <div key={g.user_id} className={`card space-y-3 ${sp.id === g.user_id ? "ring-2 ring-danger" : ""}`}>
              <div className="flex items-center justify-between">
                <div className="font-semibold">{a?.fullName || g.display_name || "Unnamed user"}</div>
                <span className={`badge ${
                  g.guardian_status === "approved" ? "bg-sage-soft text-sage"
                  : g.guardian_status === "pending" ? "bg-coral-soft text-coral"
                  : "bg-danger-soft text-danger"}`}>{g.guardian_status}</span>
              </div>
              {a ? (
                <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted">Phone</dt><dd>{a.phone ? <a className="underline" href={`tel:${a.phone}`}>{a.phone}</a> : "—"}</dd>
                  <dt className="text-muted">Usual area</dt><dd>{a.area}</dd>
                  <dt className="text-muted">Organisation</dt><dd>{a.organisation || "—"}</dd>
                  <dt className="text-muted">Referee</dt><dd>{a.referenceName}{a.referencePhone && <> · <a className="underline" href={`tel:${a.referencePhone}`}>{a.referencePhone}</a></>}</dd>
                  <dt className="text-muted">Agreed to rules</dt><dd>{fmt(new Date(a.agreedAt))}</dd>
                </dl>
              ) : (
                <p className="text-sm text-danger">Old request without contact details: ask them to apply again in the app.</p>
              )}
              {g.guardian_note && <p className="rounded-xl bg-lavender p-3 text-sm">“{g.guardian_note}”</p>}
              <div className="text-xs text-muted">
                {g.guardian_available ? "On duty" : "Off duty"}
                {g.guardian_area_at && ` · area updated ${fmt(g.guardian_area_at)}`}
                {` · helped ${g.responses} time(s)`}
                {g.guardian_reviewed_at && ` · last reviewed ${fmt(g.guardian_reviewed_at)}`}
              </div>
              <form action={setGuardianStatus} className="space-y-2">
                <input type="hidden" name="userId" value={g.user_id} />
                <fieldset className="space-y-1 rounded-xl border border-lavender-deep p-3 text-sm">
                  <legend className="px-1 text-xs font-semibold uppercase text-muted">Verification</legend>
                  {GUARDIAN_CHECKS.map(([key, label]) => (
                    <label key={key} className="flex items-start gap-2">
                      <input type="checkbox" name={`check_${key}`} defaultChecked={g.guardian_checks?.[key] === true} className="mt-1" />
                      <span>{label}</span>
                    </label>
                  ))}
                  <input
                    name="reviewNote"
                    defaultValue={typeof g.guardian_checks?.note === "string" ? g.guardian_checks.note : ""}
                    placeholder="Notes (e.g. ID type seen, who vouched) — no ID numbers"
                    className="mt-2 w-full rounded-xl border border-lavender-deep px-3 py-2"
                  />
                </fieldset>
                <div className="flex flex-wrap gap-2">
                  {g.guardian_status !== "approved" && a && <button name="status" value="approved" className="btn-safe">Approve</button>}
                  <button name="status" value="save" className="btn-ghost">Save checks</button>
                  {g.guardian_status === "pending" && <button name="status" value="rejected" className="btn-ghost">Decline</button>}
                  {g.guardian_status === "approved" && <button name="status" value="suspended" className="btn-danger">Suspend</button>}
                </div>
              </form>
            </div>
          );
        })}
        {rows.length === 0 && <div className="card text-sm text-muted">No guardian requests yet.</div>}
      </div>
    </div>
  );
}
