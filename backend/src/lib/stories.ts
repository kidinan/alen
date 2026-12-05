import { q, q1, audit } from "./db";
import { aiEnabled } from "./ai";
import { crisisByRules, enrichStory, moderateStory, redactPhones } from "./moderation";
import { pushToUser } from "./notify";
import { getProfile } from "./profile";
import { t, type Locale } from "./messages";

type StoryRow = {
  id: string;
  author_id: string;
  language: Locale;
  title: string;
  body: string;
  status: "pending_ai" | "published" | "needs_review" | "rejected";
  ai_decision: string | null;
  ai_reasons: string[];
  crisis: boolean;
  lesson: Record<string, { warning_signs: string[]; what_helped: string[] }> | null;
  translations: Record<string, { title: string; body: string }>;
  review_note: string | null;
  created_at: Date;
};

export function storyJson(s: StoryRow, locale: Locale, own = false) {
  const tr = s.language === locale ? null : s.translations?.[locale];
  return {
    id: s.id,
    language: s.language,
    title: tr?.title ?? s.title,
    body: tr?.body ?? s.body,
    translated: !!tr,
    original: tr ? { title: s.title, body: s.body } : null,
    lesson: s.lesson?.[locale] ?? null,
    createdAt: s.created_at,
    ...(own ? { status: s.status, reviewNote: s.review_note } : {}),
  };
}

export async function submitStory(authorId: string, input: { language: Locale; title: string; body: string }) {
  const title = redactPhones(input.title.trim()).slice(0, 140);
  const body = redactPhones(input.body.trim()).slice(0, 5000);
  const ruleCrisis = crisisByRules(`${title}\n${body}`);

  const row = await q1<{ id: string }>(
    "insert into story (author_id, language, title, body, crisis) values ($1,$2,$3,$4,$5) returning id",
    [authorId, input.language, title, body, ruleCrisis],
  );
  const id = row!.id;
  await audit(authorId, "story.submit", id);

  const verdict = aiEnabled() ? await moderateStory(title, body) : null;
  const crisis = ruleCrisis || !!verdict?.crisis;

  let status: StoryRow["status"];
  if (!verdict) status = "needs_review"; // AI off/unavailable → a human decides
  else if (crisis) status = "needs_review"; // never auto-publish someone in danger right now
  else if (verdict.decision === "approve") status = "published";
  else status = "needs_review"; // reject AND unsure both go to a human (language gaps)

  await q(
    `update story set status = $2, ai_decision = $3, ai_reasons = $4, crisis = $5,
            title = $6, body = $7 where id = $1`,
    [
      id,
      status,
      verdict?.decision ?? "unavailable",
      JSON.stringify(verdict ? [...verdict.reasons, ...verdict.identifying_details.map((d) => `identifying: ${d}`)] : []),
      crisis,
      verdict?.redacted_title?.trim() || title,
      verdict?.redacted_body?.trim() || body,
    ],
  );
  if (status === "published") await afterPublish(id);
  return { id, status, crisis };
}

/** Lesson + translations, then tell the author. Failures leave the story published without them. */
async function afterPublish(id: string) {
  const s = await q1<StoryRow>("select * from story where id = $1", [id]);
  if (!s) return;
  const e = await enrichStory(s.title, s.body);
  if (e) {
    await q("update story set lesson = $2, translations = $3 where id = $1", [id, JSON.stringify(e.lesson), JSON.stringify(e.translations)]);
  }
  const { locale } = await getProfile(s.author_id);
  await pushToUser(s.author_id, { title: "ALEN", body: t("story_published", locale), data: { kind: "story_status", storyId: id } });
}

export async function listPublished(locale: Locale, limit = 20, before?: string) {
  const rows = await q<StoryRow>(
    `select * from story where status = 'published' and ($2::timestamptz is null or created_at < $2)
      order by created_at desc limit $1`,
    [Math.min(limit, 50), before ?? null],
  );
  return rows.map((r) => storyJson(r, locale));
}

export async function getPublished(id: string, locale: Locale) {
  const s = await q1<StoryRow>("select * from story where id = $1 and status = 'published'", [id]);
  return s ? storyJson(s, locale) : null;
}

export async function listMine(authorId: string, locale: Locale) {
  const rows = await q<StoryRow>("select * from story where author_id = $1 order by created_at desc", [authorId]);
  return rows.map((r) => storyJson(r, locale, true));
}

// ── Admin ────────────────────────────────────────────────────────────────────

export async function reviewQueue() {
  return q<StoryRow>(
    `select * from story where status in ('needs_review','pending_ai')
      order by crisis desc, created_at asc limit 100`,
  );
}

export async function recentStories(status?: string) {
  return q<StoryRow>(
    `select * from story where ($1::text is null or status = $1) order by created_at desc limit 100`,
    [status ?? null],
  );
}

export async function adminDecide(adminId: string, id: string, decision: "publish" | "reject", note?: string) {
  const s = await q1<StoryRow>(
    `update story set status = $2, reviewed_by = $3, reviewed_at = now(), review_note = $4
      where id = $1 returning *`,
    [id, decision === "publish" ? "published" : "rejected", adminId, note ?? null],
  );
  if (!s) return false;
  await audit(adminId, `story.${decision}`, id, { note });
  if (decision === "publish") await afterPublish(id);
  else {
    const { locale } = await getProfile(s.author_id);
    await pushToUser(s.author_id, { title: "ALEN", body: t("story_rejected", locale), data: { kind: "story_status", storyId: id } });
  }
  return true;
}
