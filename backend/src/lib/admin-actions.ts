"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { auth } from "./auth";
import { q, audit } from "./db";
import { adminDecide } from "./stories";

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
  if (!["approved", "rejected", "suspended"].includes(status)) return;
  await q(
    `update app_profile set guardian_status = $2,
            guardian_available = case when $2 = 'approved' then guardian_available else false end,
            updated_at = now() where user_id = $1`,
    [userId, status],
  );
  await audit(a.id, `guardian.${status}`, userId);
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
