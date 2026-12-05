import { z } from "zod";
import { randomBytes } from "node:crypto";
import { q, q1 } from "@/lib/db";
import { HttpError, body, handle, json, requireUser } from "@/lib/http";
import { contactJson, type ContactRow as Row } from "@/lib/contacts";

export const GET = handle(async () => {
  const u = await requireUser();
  const rows = await q<Row>("select * from emergency_contact where user_id = $1 order by created_at", [u.id]);
  return json({ items: rows.map(contactJson) });
});

const Post = z.object({
  name: z.string().trim().min(1).max(60),
  phone: z.string().trim().regex(/^\+?[0-9 ]{9,15}$/).optional(),
});

export const POST = handle(async (req: Request) => {
  const u = await requireUser();
  const b = await body(req, Post);
  const count = await q1<{ n: string }>("select count(*) as n from emergency_contact where user_id = $1", [u.id]);
  if (Number(count!.n) >= 5) throw new HttpError(400, "max_5_contacts");
  const row = await q1<Row>(
    "insert into emergency_contact (user_id, name, phone, link_code) values ($1,$2,$3,$4) returning *",
    [u.id, b.name, b.phone ?? null, randomBytes(9).toString("base64url")],
  );
  return json(contactJson(row!), 201);
});
