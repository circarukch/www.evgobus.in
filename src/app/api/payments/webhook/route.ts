import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { confirmPaidBooking } from "@/lib/booking";
import { markPassPaid } from "@/lib/passes";
import { verifyWebhookSignature } from "@/lib/razorpay";

/**
 * Razorpay webhook (Dashboard > Webhooks; events: payment.captured, order.paid).
 * Confirms bookings even if the customer closed the tab before the checkout
 * callback ran.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const signature = req.headers.get("x-razorpay-signature") ?? "";
  if (!verifyWebhookSignature(raw, signature)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  const event = JSON.parse(raw);
  if (event.event !== "payment.captured" && event.event !== "order.paid") {
    return NextResponse.json({ ok: true, ignored: event.event });
  }

  const entity = event.payload?.payment?.entity;
  const orderId: string | undefined = entity?.order_id ?? event.payload?.order?.entity?.id;
  if (!orderId) return NextResponse.json({ ok: true, ignored: "no order" });

  const payment = await db.payment.findUnique({ where: { providerOrderId: orderId } });
  if (!payment) return NextResponse.json({ ok: true, ignored: "unknown order" });

  if (payment.userPassId) {
    if (payment.status !== "CAPTURED") {
      await db.payment.update({
        where: { id: payment.id },
        data: { status: "CAPTURED", providerPaymentId: entity?.id ?? payment.providerPaymentId, raw: event },
      });
    }
    await markPassPaid(payment.userPassId);
    return NextResponse.json({ ok: true, outcome: "pass" });
  }
  if (!payment.bookingId) return NextResponse.json({ ok: true, ignored: "no booking" });

  const outcome = await confirmPaidBooking({
    bookingId: payment.bookingId,
    providerOrderId: orderId,
    providerPaymentId: entity?.id ?? payment.providerPaymentId,
    raw: event,
  });
  return NextResponse.json({ ok: true, outcome });
}
