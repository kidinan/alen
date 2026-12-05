import { geminiJson } from "./ai";

// ── Stories ──────────────────────────────────────────────────────────────────

export type StoryVerdict = {
  decision: "approve" | "reject" | "unsure";
  reasons: string[];
  crisis: boolean; // writer seems to be in danger right now
  identifying_details: string[]; // names, phone numbers, exact addresses found
  redacted_title: string;
  redacted_body: string; // identifying details replaced by [name] / [place] / [phone]
};

const STORY_SYSTEM = `You moderate a safe community space in an Ethiopian app where women share experiences of
gender-based violence: what happened, warning signs, how they got out, what helped. Text may be in Amharic,
Afaan Oromo or English. You cannot verify truth; judge only whether it is appropriate and on topic.
decision:
- "approve": on-topic personal experience, advice or encouragement; respectful; no graphic sexual detail meant to shock.
- "reject": spam, ads, off-topic, hate (ethnic, religious, against survivors), victim-blaming, harassment,
  sexual content, instructions to harm, or attacks naming a private person.
- "unsure": anything you are not confident about, including language you do not fully understand.
crisis: true if the writer says she is in danger NOW or may harm herself.
identifying_details: list names of private people, phone numbers, exact addresses, workplaces.
redacted_title/redacted_body: the same text with each identifying detail replaced by [name], [phone] or [place].
Do not change anything else. Keep the original language.
reasons: short English reasons for the decision.`;

const STORY_SCHEMA = {
  type: "object",
  properties: {
    decision: { type: "string", enum: ["approve", "reject", "unsure"] },
    reasons: { type: "array", items: { type: "string" } },
    crisis: { type: "boolean" },
    identifying_details: { type: "array", items: { type: "string" } },
    redacted_title: { type: "string" },
    redacted_body: { type: "string" },
  },
  required: ["decision", "reasons", "crisis", "identifying_details", "redacted_title", "redacted_body"],
};

export async function moderateStory(title: string, body: string): Promise<StoryVerdict | null> {
  return geminiJson<StoryVerdict>({
    system: STORY_SYSTEM,
    parts: [{ text: `Title: ${title}\n\nStory:\n"""${body}"""` }],
    schema: STORY_SCHEMA,
  });
}

// Crisis words checked even without AI (the safety net must not depend on a key).
const CRISIS_PATTERNS = [
  /\b(kill (myself|me)|end my life|suicide|he will kill me|in danger now|help me now|right now he)\b/i,
  /(ራሴን\s*(ላጠፋ|መግደል)|ሊገድለኝ|አሁን\s*እርዱኝ|አሁን\s*አደጋ)/,
  /\b(of\s+ajjeesuu|amma\s+na\s+gargaaraa|na\s+ajjeesa)\b/i,
];
export function crisisByRules(text: string): boolean {
  return CRISIS_PATTERNS.some((p) => p.test(text));
}

const PHONE = /(\+?251[\s-]?|0)9\d{2}[\s-]?\d{3}[\s-]?\d{3}/g;
export function redactPhones(text: string) {
  return text.replace(PHONE, "[phone]");
}

// ── Lesson + translations (only for published stories) ─────────────────────

export type StoryEnrichment = {
  lesson: Record<"en" | "am" | "om", { warning_signs: string[]; what_helped: string[] }>;
  translations: Record<"en" | "am" | "om", { title: string; body: string }>;
};

const ENRICH_SYSTEM = `You support a GBV-prevention app in Ethiopia. Given a published survivor story:
1. lesson: list the warning signs that appear in the story (short phrases, max 5) and what helped her (max 5),
   in English (en), Amharic (am) and Afaan Oromo (om, Qubee Latin script). Empty lists if none.
2. translations: translate title and body faithfully into en, am and om. Keep placeholders like [name] unchanged.
Warm, simple, non-judgemental language. Never blame the survivor.`;

const LIST = { type: "array", items: { type: "string" } };
const LESSON = { type: "object", properties: { warning_signs: LIST, what_helped: LIST }, required: ["warning_signs", "what_helped"] };
const TR = { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["title", "body"] };
const ENRICH_SCHEMA = {
  type: "object",
  properties: {
    lesson: { type: "object", properties: { en: LESSON, am: LESSON, om: LESSON }, required: ["en", "am", "om"] },
    translations: { type: "object", properties: { en: TR, am: TR, om: TR }, required: ["en", "am", "om"] },
  },
  required: ["lesson", "translations"],
};

export async function enrichStory(title: string, body: string): Promise<StoryEnrichment | null> {
  return geminiJson<StoryEnrichment>({
    system: ENRICH_SYSTEM,
    parts: [{ text: `Title: ${title}\n\nStory:\n"""${body}"""` }],
    schema: ENRICH_SCHEMA,
    timeoutMs: 60_000,
  });
}

// ── Safety-map notes ─────────────────────────────────────────────────────────

const NOTE_SYSTEM = `You check short notes attached to places on a women's safety map in Ethiopia (Amharic,
Afaan Oromo or English). Allowed: describing the place and risk ("dark after 8pm", "men harass at the taxi stop").
Not allowed: names of people, phone numbers, accusing a named business or person, ethnic/religious targeting,
insults, spam. decision "allow", "redact" (return cleaned note without the identifying/abusive part) or "reject".`;

const NOTE_SCHEMA = {
  type: "object",
  properties: { decision: { type: "string", enum: ["allow", "redact", "reject"] }, cleaned: { type: "string" } },
  required: ["decision", "cleaned"],
};

/** approved → shown; pending → admin review queue; rejected → never shown. */
export async function moderateNote(note: string): Promise<{ status: "approved" | "pending" | "rejected"; note: string }> {
  const clean = redactPhones(note.trim()).slice(0, 280);
  const v = await geminiJson<{ decision: "allow" | "redact" | "reject"; cleaned: string }>({
    system: NOTE_SYSTEM,
    parts: [{ text: clean }],
    schema: NOTE_SCHEMA,
    timeoutMs: 12_000,
  });
  if (!v) return { status: "pending", note: clean };
  if (v.decision === "reject") return { status: "rejected", note: clean };
  return { status: "approved", note: (v.decision === "redact" ? v.cleaned : clean).slice(0, 280) };
}
