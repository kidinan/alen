import { decideStory } from "@/lib/admin-actions";
import { recentStories, reviewQueue } from "@/lib/stories";

const LANG = { am: "Amharic", en: "English", om: "Afaan Oromo" } as Record<string, string>;
const AI = {
  approve: "bg-sage-soft text-sage",
  reject: "bg-danger-soft text-danger",
  unsure: "bg-coral-soft text-coral",
  unavailable: "bg-lavender text-muted",
  demo: "bg-lavender text-muted",
} as Record<string, string>;

export default async function StoriesPage() {
  const [queue, published] = await Promise.all([reviewQueue(), recentStories("published")]);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-plum-dark">Story review</h1>
        <p className="text-sm text-muted">
          Stories the AI rejected or was unsure about, crisis stories, and everything submitted while AI was off.
          Crisis stories are listed first — the writer was already shown SOS and the 7711 helpline.
        </p>
      </header>

      {queue.length === 0 && <div className="card text-sm text-muted">Nothing waiting. 🌿</div>}

      {queue.map((s) => (
        <article key={s.id} className={`card space-y-3 ${s.crisis ? "ring-2 ring-danger" : ""}`}>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {s.crisis && <span className="badge bg-danger text-white">CRISIS — may be in danger now</span>}
            <span className="badge bg-lavender text-plum-dark">{LANG[s.language]}</span>
            <span className={`badge ${AI[s.ai_decision ?? "unavailable"] ?? AI.unavailable}`}>AI: {s.ai_decision ?? "pending"}</span>
            <span className="text-muted">{new Date(s.created_at).toLocaleString("en-GB", { timeZone: "Africa/Addis_Ababa" })}</span>
          </div>
          <h2 className="text-lg font-semibold">{s.title}</h2>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{s.body}</p>
          {s.ai_reasons?.length > 0 && (
            <ul className="list-inside list-disc rounded-xl bg-lavender p-3 text-xs text-muted">
              {s.ai_reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}
          <form action={decideStory} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="id" value={s.id} />
            <input name="note" className="input max-w-md flex-1" placeholder="Note to the writer (optional, shown if rejected)" />
            <button name="decision" value="publish" className="btn-safe">Publish</button>
            <button name="decision" value="reject" className="btn-danger">Reject</button>
          </form>
        </article>
      ))}

      <section className="space-y-2">
        <h2 className="font-semibold text-plum-dark">Recently published</h2>
        <div className="card divide-y divide-lavender-deep p-0">
          {published.slice(0, 15).map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
              <span className="truncate">{s.title}</span>
              <span className="shrink-0 text-xs text-muted">
                {LANG[s.language]} · {s.lesson ? "lesson ✓" : "no lesson"} · {Object.keys(s.translations ?? {}).length ? "translated ✓" : "not translated"}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
