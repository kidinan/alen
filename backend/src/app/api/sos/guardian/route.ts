import { handle, json, requireUser } from "@/lib/http";
import { sosForGuardian } from "@/lib/sos";

// Active SOS alerts this guardian was notified about (exact location only after she accepts).
export const GET = handle(async () => {
  const u = await requireUser();
  return json({ items: await sosForGuardian(u.id) });
});
