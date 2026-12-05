import { z } from "zod";
import { q1, audit } from "@/lib/db";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { contactJson, newAppCode, type ContactRow } from "@/lib/contacts";
import { getProfile } from "@/lib/profile";
import { pushToUser } from "@/lib/notify";
import { t } from "@/lib/messages";

type Ctx = { params: Promise<{ id: string }> };

// She approves (or refuses) the ALEN user who entered this contact's app code. The code is replaced either
// way, so it can't be used again.
const Post = z.object({ approve: z.boolean() });

export const POST = handle(async (req: Request, ctx: Ctx) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const b = await body(req, Post);
  const pending = await q1<{ app_pending_user_id: string | null }>(
    "select app_pending_user_id from emergency_contact where id = $1 and user_id = $2",
    [id, u.id],
  );
  if (!pending) throw new HttpError(404, "not_found");
  if (!pending.app_pending_user_id) throw new HttpError(400, "nothing_pending");
  const row = await q1<ContactRow>(
    `update emergency_contact
        set app_user_id = case when $3 then app_pending_user_id else app_user_id end,
            app_pending_user_id = null, app_pending_name = null, app_code = $4
      where id = $1 and user_id = $2 returning *`,
    [id, u.id, b.approve, newAppCode()],
  );
  await audit(u.id, b.approve ? "contact.app_approve" : "contact.app_refuse", id);
  if (b.approve) {
    const me = await getProfile(u.id);
    const contact = await getProfile(pending.app_pending_user_id);
    await pushToUser(pending.app_pending_user_id, {
      title: t("contact_linked_title", contact.locale),
      body: t("contact_linked_body", contact.locale, { name: me.display_name || t("someone", contact.locale) }),
      data: { kind: "contact_linked" },
    });
  }
  return json(contactJson(row!));
});

export const DELETE = handle(async (_req: Request, ctx: Ctx) => {
  const u = await requireUser();
  const { id } = await ctx.params;
  const row = await q1<ContactRow>(
    `update emergency_contact set app_user_id = null, app_pending_user_id = null, app_pending_name = null, app_code = $3
      where id = $1 and user_id = $2 returning *`,
    [id, u.id, newAppCode()],
  );
  if (!row) throw new HttpError(404, "not_found");
  await audit(u.id, "contact.app_unlink", id);
  return json(contactJson(row));
});
