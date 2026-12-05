import { z } from "zod";
import { q, q1, audit } from "@/lib/db";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { parseAppCode } from "@/lib/contacts";
import { getProfile } from "@/lib/profile";
import { pushToUser } from "@/lib/notify";
import { rateLimit } from "@/lib/rate";
import { t } from "@/lib/messages";

// A contact who uses ALEN enters the app code from her invitation (or pastes the whole message).
// Nothing is linked yet: she gets a request with the name they typed and must approve it in her app.
const Post = z.object({ code: z.string().trim().min(4).max(2000), name: z.string().trim().min(1).max(60).optional() });

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  await rateLimit(`accept:${u.id}`, 10, 3600); // stops guessing codes
  const b = await body(req, Post);
  const code = parseAppCode(b.code);
  if (!code) throw new HttpError(400, "invalid_code");
  const c = await q1<{ id: string; user_id: string; name: string; app_user_id: string | null }>(
    `select id, user_id, name, app_user_id from emergency_contact
      where app_code = $1 and (link_expires_at is null or link_expires_at > now())`,
    [code],
  );
  if (!c) throw new HttpError(404, "code_not_found");
  if (c.user_id === u.id) throw new HttpError(400, "own_code");
  if (c.app_user_id === u.id) return json({ status: "linked" });
  if (c.app_user_id) throw new HttpError(409, "already_linked");
  const me = await getProfile(u.id);
  const who = b.name || me.display_name || "ALEN user";
  await q("update emergency_contact set app_pending_user_id = $2, app_pending_name = $3 where id = $1", [c.id, u.id, who]);
  await audit(u.id, "contact.app_request", c.id);
  const owner = await getProfile(c.user_id);
  await pushToUser(c.user_id, {
    title: t("contact_request_title", owner.locale),
    body: t("contact_request_body", owner.locale, { who, contact: c.name }),
    data: { kind: "contact_request", contactId: c.id },
  });
  return json({ status: "pending" });
});
