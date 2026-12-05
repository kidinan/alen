import { q } from "./db";
import { geminiJson, aiEnabled, type Part } from "./ai";
import { FLAG_TEXT, SAFE_STEPS, riskFromScore, runRules, scoreFlags, type Flag, type Risk } from "./scam-rules";
import type { Locale } from "./messages";

type AiScam = {
  is_job_ad: boolean;
  risk: Risk;
  flags: { code: string; evidence: string }[];
  agency_name: string | null;
  summary: { en: string; am: string; om: string };
};

const SYSTEM = `You help Ethiopian women spot dangerous job advertisements (trafficking, sexual exploitation,
fraud). The ad may be in Amharic, Afaan Oromo or English, pasted text or a screenshot.
Return ONLY the JSON schema. Rules:
- risk: "high" when there are strong signs of trafficking/exploitation/fraud, "caution" when some signs, "low" otherwise.
- flags: use these codes when they apply: free_travel_or_no_fee, abroad_domestic_work, asks_for_photo,
  targets_young_women, asks_for_documents, upfront_payment, urgency_pressure, risky_job_type,
  no_experience_high_pay, private_contact_only, unrealistic_pay, other.
- evidence MUST be a short exact quote from the ad. Never invent evidence. If you cannot quote it, omit the flag.
- agency_name: the recruiting company/agency named in the ad, or null.
- summary: 1-2 calm sentences per language (en, am, om) describing the warning signs. Say "warning signs",
  never claim something is illegal or certainly a scam. Simple words.
- is_job_ad false if the content is not a job/recruitment offer.`;

const SCHEMA = {
  type: "object",
  properties: {
    is_job_ad: { type: "boolean" },
    risk: { type: "string", enum: ["high", "caution", "low"] },
    flags: {
      type: "array",
      items: {
        type: "object",
        properties: { code: { type: "string" }, evidence: { type: "string" } },
        required: ["code", "evidence"],
      },
    },
    agency_name: { type: ["string", "null"] },
    summary: {
      type: "object",
      properties: { en: { type: "string" }, am: { type: "string" }, om: { type: "string" } },
      required: ["en", "am", "om"],
    },
  },
  required: ["is_job_ad", "risk", "flags", "agency_name", "summary"],
};

const RISK_ORDER: Risk[] = ["low", "caution", "high"];
const maxRisk = (a: Risk, b: Risk) => (RISK_ORDER.indexOf(a) >= RISK_ORDER.indexOf(b) ? a : b);

async function agencyLookup(text: string, aiName: string | null) {
  const agencies = await q<{ name: string; licence_no: string | null; status: string }>(
    "select name, licence_no, status from agency",
  );
  const hay = text.toLowerCase();
  const match =
    agencies.find((a) => hay.includes(a.name.toLowerCase())) ??
    (aiName ? agencies.find((a) => a.name.toLowerCase() === aiName.toLowerCase()) : undefined);
  if (match) return { name: match.name, licenceNo: match.licence_no, status: match.status as "licensed" | "suspended" | "revoked" };
  if (aiName) return { name: aiName, licenceNo: null, status: "not_found" as const };
  return null;
}

export async function checkJobAd(input: { text?: string; image?: { mimeType: string; data: string }; locale: Locale }) {
  const text = (input.text ?? "").slice(0, 8000);
  const ruleFlags = runRules(text);
  let risk: Risk = riskFromScore(scoreFlags(ruleFlags));
  let mode: "ai" | "rules" = "rules";
  let ai: AiScam | null = null;

  if (aiEnabled()) {
    const parts: Part[] = [];
    if (text) parts.push({ text: `Job ad:\n"""${text}"""` });
    if (input.image) parts.push({ inlineData: input.image });
    ai = await geminiJson<AiScam>({ system: SYSTEM, parts, schema: SCHEMA });
    if (ai) mode = "ai";
  }

  // Merge: a rule hit is never dropped (rules are deterministic); AI adds what rules missed.
  const flags: Flag[] = [...ruleFlags];
  if (ai) {
    for (const f of ai.flags ?? []) {
      if (!f.evidence?.trim()) continue;
      if (!flags.some((x) => x.code === f.code)) flags.push({ code: f.code, weight: 2, evidence: f.evidence.trim().slice(0, 200) });
    }
    risk = maxRisk(risk, ai.risk);
  }

  const agency = await agencyLookup(text, ai?.agency_name ?? null);
  if (agency && agency.status !== "licensed") {
    flags.push({ code: "agency_not_licensed", weight: 3, evidence: agency.name });
    risk = maxRisk(risk, risk === "low" ? "caution" : risk);
  }
  if (!text && !ai) {
    return { ok: false as const, reason: input.image ? "image_needs_ai" : "empty" };
  }

  const L = input.locale;
  return {
    ok: true as const,
    mode, // "rules" = basic check (AI unavailable)
    isJobAd: ai?.is_job_ad ?? true,
    risk,
    flags: flags.map((f) => ({
      code: f.code,
      evidence: f.evidence,
      explanation: FLAG_TEXT[f.code]?.[L] ?? FLAG_TEXT[f.code]?.en ?? f.code,
    })),
    agency,
    summary: ai?.summary?.[L] ?? null,
    safeSteps: SAFE_STEPS[L],
  };
}
