import { ok, preflight, withAgent } from "@/lib/api";
import { listPlaces } from "@/lib/search";

export const OPTIONS = preflight;

/** Cities and boarding/dropping points. Use `value` as `from`/`to` in search. */
export function GET(req: Request) {
  return withAgent(req, async () => ok({ places: await listPlaces() }));
}
