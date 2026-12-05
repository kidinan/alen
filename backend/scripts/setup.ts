// One command to get a working backend:   npm run setup
//  1. fills missing generated secrets in ../.env.local (never prints them)
//  2. creates Better Auth tables + the ALEN schema
//  3. creates/updates the first admin account
//  4. loads FICTIONAL demo data (agencies, map reports, stories, a demo guardian)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

const ENV_FILE = path.resolve(__dirname, "../../.env.local");

function ensureSecrets() {
  let text = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8") : "";
  const want: Record<string, () => string> = {
    BETTER_AUTH_SECRET: () => randomBytes(32).toString("base64url"),
    CRON_SHARED_SECRET: () => randomBytes(24).toString("base64url"),
    TELEGRAM_WEBHOOK_SECRET: () => randomBytes(16).toString("hex"),
    ADMIN_EMAIL: () => "admin@alen.example",
    ADMIN_PASSWORD: () => `Alen-${randomBytes(6).toString("base64url")}!`,
  };
  const generated: string[] = [];
  for (const [k, gen] of Object.entries(want)) {
    const re = new RegExp(`^${k}=(.*)$`, "m");
    const m = text.match(re);
    if (m && m[1].trim()) continue;
    const line = `${k}=${gen()}`;
    text = m ? text.replace(re, line) : `${text.trimEnd()}\n${line}\n`;
    generated.push(k);
  }
  if (generated.length) {
    writeFileSync(ENV_FILE, text, { mode: 0o600 });
    console.log(`✓ generated ${generated.join(", ")} in .env.local`);
  }
  // load into this process
  for (const line of text.split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

async function main() {
  ensureSecrets();
  // import AFTER env is loaded
  const { pool, q } = await import("../src/lib/db");
  const { authOptions, auth } = await import("../src/lib/auth");
  const { getMigrations } = await import("better-auth/db/migration");

  const { runMigrations, toBeCreated, toBeAdded } = await getMigrations(authOptions);
  if (toBeCreated.length || toBeAdded.length) {
    await runMigrations();
    console.log(`✓ auth tables: created ${toBeCreated.map((t) => t.table).join(", ") || "-"}; columns added on ${toBeAdded.map((t) => t.table).join(", ") || "-"}`);
  } else console.log("✓ auth tables up to date");

  await pool.query(readFileSync(path.resolve(__dirname, "../db/001_app.sql"), "utf8"));
  console.log("✓ ALEN schema applied");

  // ── admin ──
  const ctx = await auth.$context;
  const email = process.env.ADMIN_EMAIL!.toLowerCase();
  const hash = await ctx.password.hash(process.env.ADMIN_PASSWORD!);
  let admin = await q<{ id: string }>(`select id from "user" where email = $1`, [email]);
  if (!admin.length) {
    const u = await ctx.internalAdapter.createUser({ email, name: "ALEN Admin", role: "admin", emailVerified: true }, { method: "admin" });
    await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: "credential", accountId: u.id, password: hash });
    admin = [{ id: u.id }];
    console.log(`✓ admin created: ${email} (password is ADMIN_PASSWORD in .env.local)`);
  } else {
    await q(`update "user" set role = 'admin' where id = $1`, [admin[0].id]);
    await q(`update account set password = $2 where "userId" = $1 and "providerId" = 'credential'`, [admin[0].id, hash]);
    console.log(`✓ admin ${email} up to date (password = ADMIN_PASSWORD in .env.local)`);
  }

  if (!process.argv.includes("--no-demo")) {
    const { seedDemo } = await import("./demo-data");
    await seedDemo();
  }
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
