import Link from "next/link";

const FEATURES = [
  { icon: "🆘", title: "SOS & Guardians", text: "One press alerts your contacts and verified women guardians nearby." },
  { icon: "🗺️", title: "Safety map", text: "Women rate streets and places as safe or dangerous — and get warned before walking into danger." },
  { icon: "🛡️", title: "Job-ad checker", text: "Paste a job ad or screenshot and see the warning signs of trafficking and scams." },
  { icon: "🚕", title: "Arrive Safe", text: "Add the plate number and arrival time. If you don't check in, your contacts are told." },
  { icon: "📞", title: "Fake call", text: "A realistic incoming call to help you leave an uncomfortable situation calmly." },
  { icon: "💬", title: "Stories", text: "Women share how they recognised abuse and got out, so others can prevent it." },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-lavender via-cream to-cream">
      <section className="mx-auto max-w-5xl px-5 pb-10 pt-16 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/alen-logo.png" alt="" width={96} height={96} className="mx-auto mb-5 rounded-3xl shadow-lg" />
        <h1 className="text-4xl font-bold text-plum-dark sm:text-5xl">ALEN · አለን</h1>
        <p className="mt-2 text-lg text-plum-soft">“We are here.” · “Nuti jirra.”</p>
        <p className="mx-auto mt-4 max-w-2xl text-muted">
          A safety and prevention app for women and girls in Ethiopia — in Amharic, Afaan Oromo and English.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <a href="tel:7711" className="btn-primary">GBV helpline 7711</a>
          <a href="tel:991" className="btn-danger">Police 991</a>
          <Link href="/download" className="btn-primary">Download the app</Link>
          <Link href="/admin" className="btn-ghost">Admin</Link>
        </div>
      </section>
      <section className="mx-auto grid max-w-5xl gap-4 px-5 pb-16 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <div key={f.title} className="card">
            <div className="text-3xl">{f.icon}</div>
            <h2 className="mt-2 font-semibold text-plum-dark">{f.title}</h2>
            <p className="mt-1 text-sm text-muted">{f.text}</p>
          </div>
        ))}
      </section>
      <footer className="pb-8 text-center text-xs text-muted">
        BRUH-Enat Women&apos;s Tech Innovation Hackathon 2026 · Team ALEN · demo data is fictional
      </footer>
    </main>
  );
}
