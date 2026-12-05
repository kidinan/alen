import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Download ALEN for Android — አለን",
  description: "Install ALEN, the women's safety app for Ethiopia — Amharic, Afaan Oromo and English.",
  openGraph: {
    title: "ALEN · አለን — women's safety app",
    description: "SOS, Arrive Safe, safety map, job-ad checker, fake call. Free for Android.",
    images: ["/alen-logo.png"],
  },
};

type Build = { file: string; sizeMb: number; sha256: string };
type Info = { version: string; builtAt: string; main: Build; older: Build };

/** Written by tool/publish_apk.sh next to the APKs; missing until the first build is published. */
function buildInfo(): Info | null {
  try {
    return JSON.parse(readFileSync(path.join(process.cwd(), "public/download.json"), "utf8")) as Info;
  } catch {
    return null;
  }
}

const STEPS = [
  { title: "Download", text: "Tap the button above. Your phone may warn that this type of file can be harmful. Tap “Download anyway”." },
  { title: "Open the file", text: "Open alen.apk from the notification or your Downloads folder." },
  { title: "Allow installing", text: "If Android asks, allow your browser to “install unknown apps”. This is needed only because ALEN is not on the Play Store yet." },
  { title: "Install and set up", text: "Tap Install, open ALEN, choose your language and add one trusted contact. That's it." },
];

export default function DownloadPage() {
  const info = buildInfo();
  return (
    <main className="min-h-screen bg-gradient-to-b from-lavender via-cream to-cream">
      <section className="mx-auto max-w-2xl px-5 pb-8 pt-14 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/alen-logo.png" alt="" width={88} height={88} className="mx-auto mb-5 rounded-3xl shadow-lg" />
        <h1 className="text-4xl font-bold text-plum-dark">ALEN · አለን</h1>
        <p className="mt-2 text-lg text-plum-soft">“We are here.” · “Nuti jirra.”</p>
        <p className="mx-auto mt-3 max-w-xl text-muted">
          A free safety app for women and girls in Ethiopia: SOS to your contacts and nearby guardians, Arrive Safe,
          a safety map, a job-ad scam checker and a fake call.
        </p>

        {info ? (
          <div className="mt-7">
            <a href={info.main.file} download="alen.apk" className="btn-primary px-8 py-3 text-lg">
              Download for Android
            </a>
            <p className="mt-3 text-sm text-muted">
              Version {info.version} · {info.main.sizeMb} MB · Android 7 or newer · updated {info.builtAt}
            </p>
            <p className="mt-1 text-xs text-muted">
              Phone says “not compatible”?{" "}
              <a href={info.older.file} download="alen-older.apk" className="underline">
                Download the version for older phones
              </a>{" "}
              ({info.older.sizeMb} MB)
            </p>
          </div>
        ) : (
          <p className="mt-7 rounded-2xl bg-white/70 p-4 text-muted">The Android app will be available here soon.</p>
        )}
      </section>

      <section className="mx-auto max-w-2xl px-5 pb-10">
        <h2 className="mb-3 text-lg font-semibold text-plum-dark">How to install</h2>
        <ol className="grid gap-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="card flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-plum font-semibold text-white">
                {i + 1}
              </span>
              <div>
                <p className="font-semibold text-plum-dark">{s.title}</p>
                <p className="text-sm text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="card mt-5 text-sm text-muted">
          <p className="font-semibold text-plum-dark">Your privacy</p>
          <p className="mt-1">
            No name, email or phone number is needed to use ALEN. Your contacts see your location only when you press
            SOS or start Arrive Safe.
          </p>
        </div>

        {info && (
          <details className="mt-5 text-xs text-muted">
            <summary className="cursor-pointer">File checksums (SHA-256)</summary>
            <p className="mt-2 break-all">alen.apk: {info.main.sha256}</p>
            <p className="mt-1 break-all">alen-older.apk: {info.older.sha256}</p>
          </details>
        )}
      </section>

      <footer className="pb-8 text-center text-xs text-muted">
        In danger now? Call <a href="tel:991" className="underline">991</a> (police) or{" "}
        <a href="tel:7711" className="underline">7711</a> (GBV helpline). · <Link href="/" className="underline">Home</Link>
      </footer>
    </main>
  );
}
