import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { SignOut } from "./sign-out";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/stories", label: "Story review" },
  { href: "/admin/guardians", label: "Guardians" },
  { href: "/admin/zones", label: "Map zones" },
  { href: "/admin/notes", label: "Map notes" },
  { href: "/admin/safety", label: "SOS & trips" },
  { href: "/admin/agencies", label: "Agencies" },
  { href: "/admin/outbox", label: "Outbox" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session || (session.user as { role?: string }).role !== "admin") redirect("/admin/login");

  return (
    <div className="min-h-screen md:flex">
      <aside className="bg-plum-dark text-white md:min-h-screen md:w-60 md:shrink-0">
        <div className="flex items-center gap-3 px-5 py-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG */}
          <img src="/alen-logo.svg" alt="" className="h-10 w-10 rounded-xl" />
          <div>
            <div className="font-bold leading-tight">ALEN</div>
            <div className="text-xs text-lavender-deep">admin · አለን</div>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-3 md:flex-col md:overflow-visible">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-xl px-3 py-2 text-sm text-lavender hover:bg-plum">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="hidden px-5 py-4 text-xs text-lavender-deep md:block">
          Signed in as<br />
          <span className="text-white">{session.user.email}</span>
          <div className="mt-2"><SignOut /></div>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
