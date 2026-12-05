"use client";

import { useState } from "react";
import { createAuthClient } from "better-auth/react";

const authClient = createAuthClient();

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.email({ email, password });
    setBusy(false);
    if (error) setError(error.message ?? "Sign-in failed");
    else window.location.href = "/admin";
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-lavender via-cream to-coral-soft p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- tiny static SVG */}
          <img src="/alen-logo.png" alt="ALEN" className="mx-auto mb-2 h-14 w-14 rounded-2xl" />
          <h1 className="text-xl font-bold text-plum-dark">ALEN admin</h1>
          <p className="text-sm text-muted">አለን · Review stories, guardians and safety data</p>
        </div>
        <label className="block space-y-1 text-sm">
          <span className="font-semibold">Email</span>
          <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label className="block space-y-1 text-sm">
          <span className="font-semibold">Password</span>
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}
