import { bookingJson, fail, ok, preflight, withAgent } from "@/lib/api";
import { db } from "@/lib/db";

export const OPTIONS = preflight;

type Ctx = { params: Promise<{ pnr: string }> };

export function GET(req: Request, { params }: Ctx) {
  return withAgent(req, async (agent) => {
    const { pnr } = await params;
    const b = await db.booking.findUnique({ where: { pnr: pnr.toUpperCase() } });
    if (!b || b.agentId !== agent.id) return fail(404, "notFound", "No booking with that PNR on your account.");
    return ok(await bookingJson(b.id));
  });
}
