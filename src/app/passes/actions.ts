"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PassError, buyPass, markPassPaid, startPassPayment, type PassCheckout } from "@/lib/passes";
import { verifyCheckoutSignature } from "@/lib/razorpay";

export async function buyPassAction(form: FormData) {
  const user = await currentUser();
  if (!user) redirect("/login?next=/passes");
  const age = Number(form.get("age") ?? "");
  try {
    await buyPass(user.id, String(form.get("productId") ?? ""), {
      name: String(form.get("name") ?? ""),
      age: Number.isInteger(age) && age > 0 ? age : null,
      idNumber: String(form.get("idNumber") ?? "").trim() || null,
    });
  } catch (e) {
    if (e instanceof PassError) redirect(`/passes?error=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/passes");
  redirect("/passes#mine");
}

export async function payPassAction(userPassId: string): Promise<PassCheckout> {
  const user = await currentUser();
  if (!user) return { kind: "error", message: "Log in again." };
  const res = await startPassPayment(userPassId, user.id);
  revalidatePath("/passes");
  return res;
}

export async function verifyPassPaymentAction(
  userPassId: string,
  r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
): Promise<{ ok: boolean }> {
  const user = await currentUser();
  const payment = await db.payment.findUnique({
    where: { providerOrderId: r.razorpay_order_id },
    include: { userPass: true },
  });
  if (
    !user ||
    !payment ||
    payment.userPassId !== userPassId ||
    payment.userPass?.userId !== user.id ||
    !verifyCheckoutSignature(r.razorpay_order_id, r.razorpay_payment_id, r.razorpay_signature)
  ) {
    return { ok: false };
  }
  await db.payment.update({
    where: { id: payment.id },
    data: { status: "CAPTURED", providerPaymentId: r.razorpay_payment_id },
  });
  await markPassPaid(userPassId);
  revalidatePath("/passes");
  return { ok: true };
}
