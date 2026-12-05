import Link from "next/link";
import { q1 } from "@/lib/db";
import { aiEnabled } from "@/lib/ai";
import { env } from "@/lib/env";
import { smsEnabled } from "@/lib/sms";
import { sendTestSms } from "@/lib/admin-actions";

async function count(sql: string) {
  return Number((await q1<{ n: string }>(sql))?.n ?? 0);
}

export default async function Overview({ searchParams }: { searchParams: Promise<{ sms?: string; err?: string }> }) {
  const sp = await searchParams;
  const [stories, crisis, guardians, approved, notes, sos, trips, alerts, sent] = await Promise.all([
    count("select count(*) as n from story where status in ('needs_review','pending_ai')"),
    count("select count(*) as n from story where status = 'needs_review' and crisis"),
    count("select count(*) as n from app_profile where guardian_status = 'pending'"),
    count("select count(*) as n from app_profile where guardian_status = 'approved'"),
    count("select count(*) as n from place_report where note_status = 'pending'"),
    count("select count(*) as n from sos where status = 'active'"),
    count("select count(*) as n from trip where status = 'active'"),
    count("select count(*) as n from trip where status = 'alerted' and alerted_at > now() - interval '24 hours'"),
    count("select count(*) as n from notification_log where created_at > now() - interval '24 hours'"),
  ]);

  const tiles = [
    { label: "Stories to review", value: stories, href: "/admin/stories", tone: stories ? "coral" : "plain", sub: crisis ? `${crisis} in crisis — review first` : undefined },
    { label: "Guardian requests", value: guardians, href: "/admin/guardians", tone: guardians ? "coral" : "plain", sub: `${approved} approved` },
    { label: "Map notes to review", value: notes, href: "/admin/notes", tone: notes ? "coral" : "plain" },
    { label: "Active SOS", value: sos, href: "/admin/safety", tone: sos ? "danger" : "plain" },
    { label: "Active trips", value: trips, href: "/admin/safety", tone: "plain", sub: `${alerts} alerts in 24 h` },
    { label: "Messages sent (24 h)", value: sent, href: "/admin/outbox", tone: "plain" },
  ] as const;

  const integrations = [
    ["Gemini AI", aiEnabled()],
    ["Push (Firebase)", !!env.firebaseServiceAccount],
    ["Telegram alerts", !!env.telegramBotToken],
    [`SMS (${env.smsProvider || "simulated"})`, smsEnabled()],
    ["Safe routes (ORS)", !!env.orsApiKey],
  ] as const;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Overview</h1>
        <p className="text-sm text-muted">Everything here is fictional demo data until real users join.</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className={`card block transition hover:-translate-y-0.5 ${
            t.tone === "danger" ? "bg-danger-soft" : t.tone === "coral" ? "bg-coral-soft" : ""}`}>
            <div className="text-sm text-muted">{t.label}</div>
            <div className={`mt-1 text-3xl font-bold ${t.tone === "danger" ? "text-danger" : "text-plum-dark"}`}>{t.value}</div>
            {"sub" in t && t.sub && <div className="mt-1 text-xs text-muted">{t.sub}</div>}
          </Link>
        ))}
      </div>
      <section className="card">
        <h2 className="mb-3 font-semibold text-plum-dark">Integrations</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {integrations.map(([name, on]) => (
            <li key={name} className="flex items-center justify-between rounded-xl bg-lavender px-3 py-2 text-sm">
              <span>{name}</span>
              <span className={`badge ${on ? "bg-sage-soft text-sage" : "bg-white text-muted"}`}>{on ? "connected" : "not configured — fallback active"}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h2 className="mb-1 font-semibold text-plum-dark">Send a test SMS</h2>
        <p className="mb-3 text-sm text-muted">
          Checks the SMS provider ({env.smsProvider || "none — simulated"}). Use your own number.
        </p>
        <form action={sendTestSms} className="flex flex-wrap gap-2">
          <input name="phone" required placeholder="09… or +2519…" className="min-w-0 flex-1 rounded-xl border border-lavender-deep px-3 py-2" />
          <button className="btn-primary">Send test</button>
        </form>
        {sp.sms === "ok" && <p className="mt-2 text-sm text-sage">✓ Sent. Check the phone.</p>}
        {sp.sms === "fail" && <p className="mt-2 text-sm text-danger">✗ Not sent: {sp.err}</p>}
      </section>
    </div>
  );
}
