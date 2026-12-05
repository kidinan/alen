import { handle, json, requireUser } from "@/lib/http";
import { listMine } from "@/lib/stories";
import { asLocale } from "@/lib/messages";

export const GET = handle(async (req: Request) => {
  const u = await requireUser();
  return json({ items: await listMine(u.id, asLocale(new URL(req.url).searchParams.get("locale"))) });
});
