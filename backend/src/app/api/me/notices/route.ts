import { q } from "@/lib/db";
import { handle, json, requireUser } from "@/lib/http";

// The app polls this (on open, on resume, every minute) and adds new notices to the bell list.
// GET /api/me/notices?after=<last id seen>
export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  const rows = await q<{ id: string; kind: string; title: string; body: string; data: Record<string, string>; created_at: Date }>(
    `select id, kind, title, body, data, created_at from app_notice
      where user_id = $1 and id > $2 and created_at > now() - interval '7 days' order by id limit 50`,
    [u.id, after],
  );
  return json({ items: rows.map((r) => ({ id: Number(r.id), kind: r.kind, title: r.title, body: r.body, data: r.data, createdAt: r.created_at })) });
});
