import { q } from "@/lib/db";
import { handle, json, requireUser } from "@/lib/http";

// People who chose ME as their emergency contact in the app (and approved it). Only their display name.
export const GET = handle(async () => {
  const u = await requireUser();
  const rows = await q<{ id: string; name: string | null }>(
    `select c.id, p.display_name as name from emergency_contact c left join app_profile p on p.user_id = c.user_id
      where c.app_user_id = $1 order by c.created_at`,
    [u.id],
  );
  return json({ items: rows.map((r) => ({ id: r.id, name: r.name })) });
});
