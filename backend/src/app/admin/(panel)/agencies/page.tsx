import { q } from "@/lib/db";
import { importAgencies, saveAgency, setAgencyStatus } from "@/lib/admin-actions";

type Row = { id: string; name: string; licence_no: string | null; status: string; source: string; updated_at: Date };

export default async function AgenciesPage() {
  const rows = await q<Row>("select * from agency order by status, name");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Licensed agencies</h1>
        <p className="text-sm text-muted">
          The scam checker compares agency names in job ads with this list. Entries marked DEMO are fictional — replace
          them with the Ministry of Labour and Skills list.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <form action={saveAgency} className="card space-y-3">
          <h2 className="font-semibold text-plum-dark">Add one</h2>
          <input name="name" className="input" placeholder="Agency name" required />
          <input name="licence" className="input" placeholder="Licence number" />
          <select name="status" className="input" defaultValue="licensed">
            <option value="licensed">Licensed</option>
            <option value="suspended">Suspended</option>
            <option value="revoked">Revoked</option>
          </select>
          <button className="btn-primary">Add agency</button>
        </form>
        <form action={importAgencies} className="card space-y-3">
          <h2 className="font-semibold text-plum-dark">Paste a list</h2>
          <textarea name="csv" rows={6} className="input font-mono text-xs" placeholder={"Name, licence no, status\nExample Agency PLC, MOLS-123, licensed"} />
          <button className="btn-ghost">Import</button>
        </form>
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-lavender text-left text-xs uppercase text-muted">
            <tr><th className="px-4 py-2">Name</th><th className="px-4 py-2">Licence</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Source</th><th className="px-4 py-2" /></tr>
          </thead>
          <tbody className="divide-y divide-lavender-deep">
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="px-4 py-2">{a.name}</td>
                <td className="px-4 py-2 font-mono text-xs">{a.licence_no ?? "—"}</td>
                <td className="px-4 py-2">
                  <span className={`badge ${a.status === "licensed" ? "bg-sage-soft text-sage" : "bg-danger-soft text-danger"}`}>{a.status}</span>
                </td>
                <td className="px-4 py-2 text-xs text-muted">{a.source}</td>
                <td className="px-4 py-2">
                  <form action={setAgencyStatus} className="flex justify-end gap-1">
                    <input type="hidden" name="id" value={a.id} />
                    <select name="status" className="input w-32 py-1 text-xs" defaultValue="">
                      <option value="" disabled>Change…</option>
                      <option value="licensed">Licensed</option>
                      <option value="suspended">Suspended</option>
                      <option value="revoked">Revoked</option>
                      <option value="delete">Delete</option>
                    </select>
                    <button className="btn-ghost py-1 text-xs">Save</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
