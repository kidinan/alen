import { q1 } from "@/lib/db";
import { HttpError, handle, json, requireUser } from "@/lib/http";
import { LINK_DAYS, contactJson, newAppCode, newLinkCode, type ContactRow } from "@/lib/contacts";
import { rateLimit } from "@/lib/rate";

// A fresh Telegram link AND app code each time she shares: the previous link stops working, so a link that was
// forwarded or leaked earlier can't be used. Unlinking (to change the Telegram account) uses DELETE.
export const POST = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  await rateLimit(`link:${u.id}`, 30, 3600);
  const { id } = await ctx.params;
  const row = await q1<ContactRow>(
    `update emergency_contact
        set link_code = $3, link_expires_at = now() + make_interval(days => $4), telegram_pending_chat_id = null,
            app_code = $5, app_pending_user_id = null, app_pending_name = null
      where id = $1 and user_id = $2 returning *`,
    [id, u.id, newLinkCode(), LINK_DAYS, newAppCode()],
  );
  if (!row) throw new HttpError(404, "not_found");
  return json(contactJson(row));
});

export const DELETE = handle(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const row = await q1<ContactRow>(
    `update emergency_contact
        set telegram_chat_id = null, telegram_name = null, linked_at = null, telegram_pending_chat_id = null,
            link_code = $3, link_expires_at = now() + make_interval(days => $4)
      where id = $1 and user_id = $2 returning *`,
    [id, u.id, newLinkCode(), LINK_DAYS],
  );
  if (!row) throw new HttpError(404, "not_found");
  return json(contactJson(row));
});
