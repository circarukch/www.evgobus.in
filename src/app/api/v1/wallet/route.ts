import { ok, preflight, withAgent } from "@/lib/api";

export const OPTIONS = preflight;

export function GET(req: Request) {
  return withAgent(req, async (agent) =>
    ok({
      name: agent.name,
      balancePaise: agent.balancePaise,
      creditLimitPaise: agent.creditLimitPaise,
      availablePaise: agent.balancePaise + agent.creditLimitPaise,
      commissionBps: agent.commissionBps,
    }),
  );
}
