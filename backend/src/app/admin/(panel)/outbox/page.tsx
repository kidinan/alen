import { q } from "@/lib/db";

type Row = { id: string; channel: string; recipient: string; title: string | null; body: string; ok: boolean; error: string | null; created_at: Date };

const CHANNEL: Record<string, string> = {
  push: "bg-plum text-white",
  telegram: "bg-sage-soft text-sage",
  sms_simulated: "bg-coral-soft text-coral",
  console: "bg-lavender text-muted",
};

export default async function OutboxPage() {
  const rows = await q<Row>("select * from notification_log order by id desc limit 150");
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Outbox</h1>
        <p className="text-sm text-muted">
          Every push, Telegram message and (simulated) SMS the platform sent. “console” means the service was not
          configured, so the message was only recorded here — useful for the demo.
        </p>
      </header>
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="card space-y-1 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`badge ${CHANNEL[r.channel] ?? CHANNEL.console}`}>{r.channel.replace("_", " ")}</span>
              {!r.ok && <span className="badge bg-danger-soft text-danger">failed</span>}
              <span className="text-muted">{r.recipient.replace(/^user:(.{8}).*/, "user:$1…")}</span>
              <span className="ml-auto text-muted">{new Date(r.created_at).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa" })}</span>
            </div>
            {r.title && <div className="text-sm font-semibold">{r.title}</div>}
            <pre className="whitespace-pre-wrap font-sans text-sm text-ink">{r.body}</pre>
            {r.error && <div className="text-xs text-muted">{r.error}</div>}
          </div>
        ))}
        {rows.length === 0 && <div className="card text-sm text-muted">Nothing sent yet.</div>}
      </div>
    </div>
  );
}
