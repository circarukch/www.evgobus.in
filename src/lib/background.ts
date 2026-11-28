import { after } from "next/server";

/**
 * Run work after the response is sent (messages, waitlist alerts) so a slow
 * SMS gateway never delays a booking. Outside a request (scripts, tests) it
 * just runs detached. Errors are logged, never thrown.
 */
export function background(task: () => Promise<unknown>) {
  const run = () => task().catch((e) => console.error("[background]", e));
  try {
    after(run);
  } catch {
    void run();
  }
}
