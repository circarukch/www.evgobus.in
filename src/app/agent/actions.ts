"use server";

import { revalidatePath } from "next/cache";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { createApiKey } from "@/lib/wallet";

async function requireAgent() {
  const user = await currentUser();
  if (!user || user.role !== "AGENT" || !user.agentId) throw new Error("Not an agent");
  return { user, agentId: user.agentId };
}

export type KeyState = { key?: string; error?: string };

/** The full key is returned once, to the page that asked for it, and never stored. */
export async function createKeyAction(_prev: KeyState, form: FormData): Promise<KeyState> {
  const { agentId } = await requireAgent();
  const live = await db.apiKey.count({ where: { agentId, revokedAt: null } });
  if (live >= 5) return { error: "You can have up to 5 keys. Revoke one first." };
  const key = await createApiKey(agentId, String(form.get("name") ?? "").trim());
  revalidatePath("/agent", "layout");
  return { key };
}

export async function revokeOwnKeyAction(form: FormData) {
  const { agentId } = await requireAgent();
  await db.apiKey.updateMany({
    where: { id: String(form.get("keyId") ?? ""), agentId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  revalidatePath("/agent", "layout");
}
