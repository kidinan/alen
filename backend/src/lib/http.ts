import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { z, type ZodType } from "zod";
import { auth } from "./auth";

export type SessionUser = { id: string; role?: string | null; isAnonymous?: boolean | null; email?: string };

export class HttpError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
  }
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

/** Session from cookie (admin web) or `Authorization: Bearer` (mobile app). */
export async function requireUser(): Promise<SessionUser> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) throw new HttpError(401, "unauthorized");
  return session.user as SessionUser;
}

export async function requireAdmin(): Promise<SessionUser> {
  const u = await requireUser();
  if (u.role !== "admin") throw new HttpError(403, "forbidden");
  return u;
}

export async function body<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpError(400, "invalid_json");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(400, "invalid_input", z.prettifyError(parsed.error));
  return parsed.data;
}

/** Wrap a route handler: maps HttpError → JSON error, hides internals for anything else. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
      console.error("[api] unhandled", e);
      return json({ error: "server_error" }, 500);
    }
  };
}

export const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });
export const locale = z.enum(["am", "en", "om"]);
