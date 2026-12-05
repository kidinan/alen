"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "./auth";
import { q, audit } from "./db";
import { adminDecide } from "./stories";
import { GUARDIAN_CHECKS } from "./guardian";

async function admin() {
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s || (s.user as { role?: string }).role !== "admin") redirect("/admin/login");
  return s.user;
}

export async function decideStory(form: FormData) {
  const a = await admin();
  const id = String(form.get("id"));
  const decision = form.get("decision") === "publish" ? "publish" : "reject";
  const note = String(form.get("note") ?? "").trim() || undefined;
  await adminDecide(a.id, id, decision, note);
  revalidatePath("/admin/stories");
  revalidatePath("/admin");
}

export async function setGuardianStatus(form: FormData) {
  const a = await admin();
  const userId = String(form.get("userId"));
  const status = String(form.get("status"));
  if (!["approved", "rejected", "suspended", "save"].includes(status)) return;
  const checks: Record<string, boolean | string> = {};
  for (const [key] of GUARDIAN_CHECKS) checks[key] = form.get(`check_${key}`) === "on";
  const reviewNote = String(form.get("reviewNote") ?? "").trim().slice(0, 500);
  if (reviewNote) checks.note = reviewNote;
  if (status === "approved" && !GUARDIAN_CHECKS.every(([key]) => checks[key] === true)) {
    redirect(`/admin/guardians?err=checks&id=${encodeURIComponent(userId)}`);
  }
  await q(
    `update app_profile set guardian_checks = $3,
            guardian_status = case when $2 = 'save' then guardian_status else $2 end,
            guardian_available = case when $2 in ('approved','save') then guardian_available else false end,
            guardian_area = case when $2 in ('approved','save') then guardian_area else null end,
            guardian_reviewed_by = $4, guardian_reviewed_at = now(), updated_at = now()
      where user_id = $1`,
    [userId, status, JSON.stringify(checks), a.id],
  );
  await audit(a.id, `guardian.${status}`, userId, checks);
  revalidatePath("/admin/guardians");
  revalidatePath("/admin");
}

export async function decideNote(form: FormData) {
  const a = await admin();
  const id = String(form.get("id"));
  const approve = form.get("decision") === "approve";
  await q(
    "update place_report set note_status = $2, note = case when $2 = 'rejected' then null else note end where id = $1",
    [id, approve ? "approved" : "rejected"],
  );
  await audit(a.id, `note.${approve ? "approve" : "reject"}`, id);
  revalidatePath("/admin/notes");
}

export async function saveAgency(form: FormData) {
  const a = await admin();
  const name = String(form.get("name") ?? "").trim();
  const licence = String(form.get("licence") ?? "").trim() || null;
  const status = String(form.get("status") ?? "licensed");
  if (!name || !["licensed", "suspended", "revoked"].includes(status)) return;
  await q(
    `insert into agency (name, licence_no, status, source) values ($1, $2, $3, 'admin')`,
    [name, licence, status],
  );
  await audit(a.id, "agency.add", name);
  revalidatePath("/admin/agencies");
}

/** Paste lines "Name, licence no, status" (status optional, default licensed). */
export async function importAgencies(form: FormData) {
  const a = await admin();
  const lines = String(form.get("csv") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let n = 0;
  for (const line of lines) {
    const [name, licence, status] = line.split(",").map((s) => s?.trim());
    if (!name || name.toLowerCase() === "name") continue;
    const st = ["licensed", "suspended", "revoked"].includes(status ?? "") ? status : "licensed";
    await q(
      `insert into agency (name, licence_no, status, source)
       select $1, $2, $3, 'import' where not exists (select 1 from agency where lower(name) = lower($1))`,
      [name, licence || null, st],
    );
    n++;
  }
  await audit(a.id, "agency.import", undefined, { lines: n });
  revalidatePath("/admin/agencies");
}

export async function setAgencyStatus(form: FormData) {
  const a = await admin();
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (status === "delete") await q("delete from agency where id = $1", [id]);
  else if (["licensed", "suspended", "revoked"].includes(status)) {
    await q("update agency set status = $2, updated_at = now() where id = $1", [id, status]);
  }
  await audit(a.id, `agency.${status}`, id);
  revalidatePath("/admin/agencies");
}

/** Overview → "Send test SMS": checks the SMS provider setup without a real SOS. */
export async function sendTestSms(form: FormData) {
  const a = await admin();
  const phone = String(form.get("phone") ?? "").trim();
  const { sendSms, toE164 } = await import("./sms");
  if (!toE164(phone)) redirect("/admin?sms=fail&err=" + encodeURIComponent("invalid phone number"));
  const r = await sendSms(phone, "ALEN test message: SMS alerts are working. · የአለን የሙከራ መልዕክት።");
  await q(
    "insert into notification_log (channel, recipient, body, ok, error) values ($1,$2,$3,$4,$5)",
    [r.ok ? "sms" : "sms_simulated", `sms:${phone}`, "ALEN test message", r.ok, r.ok ? null : `${r.provider}: ${r.error}`],
  );
  await audit(a.id, "sms_test", phone, { ok: r.ok, provider: r.provider });
  redirect(r.ok ? "/admin?sms=ok" : "/admin?sms=fail&err=" + encodeURIComponent(`${r.provider}: ${r.error ?? ""}`.slice(0, 160)));
}

/** Hide a crowd zone (false/malicious reports, a private home, a named business) or show it again. */
export async function setZoneHidden(form: FormData) {
  const a = await admin();
  const cell = String(form.get("cell") ?? "");
  const band = String(form.get("band") ?? "");
  if (!/^-?\d+:-?\d+$/.test(cell) || !["morning", "day", "evening", "night"].includes(band)) return;
  if (form.get("hide") === "1") {
    const reason = String(form.get("reason") ?? "").trim().slice(0, 200) || null;
    await q(
      `insert into zone_override (cell, time_band, reason, hidden_by) values ($1, $2, $3, $4)
       on conflict (cell, time_band) do update set reason = excluded.reason, hidden_by = excluded.hidden_by, created_at = now()`,
      [cell, band, reason, a.id],
    );
    await audit(a.id, "zone.hide", `${cell}/${band}`, { reason });
  } else {
    await q("delete from zone_override where cell = $1 and time_band = $2", [cell, band]);
    await audit(a.id, "zone.show", `${cell}/${band}`);
  }
  revalidatePath("/admin/zones");
}
