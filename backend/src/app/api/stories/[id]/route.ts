import { HttpError, handle, json, requireUser } from "@/lib/http";
import { getPublished } from "@/lib/stories";
import { asLocale } from "@/lib/messages";

export const GET = handle(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  await requireUser();
  const s = await getPublished((await ctx.params).id, asLocale(new URL(req.url).searchParams.get("locale")));
  if (!s) throw new HttpError(404, "not_found");
  return json(s);
});
