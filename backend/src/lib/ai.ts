import { GoogleGenAI } from "@google/genai";
import { env } from "./env";

// Thin wrapper around Gemini that always returns parsed JSON or null (never throws), so every
// caller has a non-AI fallback path. Swap the provider here without touching the features.

let client: GoogleGenAI | null = null;
function gemini(): GoogleGenAI | null {
  if (!env.geminiApiKey) return null;
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

export function aiEnabled() {
  return !!env.geminiApiKey;
}

export type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

export async function geminiJson<T>(opts: {
  system: string;
  parts: Part[];
  schema: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<T | null> {
  const ai = gemini();
  if (!ai) return null;
  const models = [env.geminiModel, "gemini-flash-latest"].filter((m, i, a) => a.indexOf(m) === i);
  for (const model of models) {
    try {
      const call = ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: opts.parts }],
        config: {
          systemInstruction: opts.system,
          responseMimeType: "application/json",
          responseJsonSchema: opts.schema,
        },
      });
      const res = await Promise.race([
        call,
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error("AI timeout")), opts.timeoutMs ?? 25_000)),
      ]);
      const text = res.text;
      if (!text) return null;
      return JSON.parse(text) as T;
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      console.error(`[ai] ${model} failed: ${msg.slice(0, 300)}`);
      // only fall through to the next model when the model name itself is the problem
      if (!/not found|404|is not supported/i.test(msg)) return null;
    }
  }
  return null;
}
