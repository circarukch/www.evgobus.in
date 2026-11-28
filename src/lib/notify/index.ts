import { dictFor, type Locale } from "@/i18n";
import { fmt } from "@/i18n/fmt";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDay, formatTime, istDateString, istInstant } from "@/lib/time";
import { msg91Provider } from "./msg91";
import { logProvider, type Channel, type OutgoingMessage, type Provider } from "./provider";

const siteUrl = () => process.env.SITE_URL ?? "https://www.evgobus.in";

/** MSG91 when its key is set, otherwise messages only go to the server log. */
export function activeProvider(): Provider {
  return msg91Provider.channels().length > 0 ? msg91Provider : logProvider;
}

/** True when no real SMS can go out, so OTPs may be shown on screen in test mode. */
export function smsIsLogOnly() {
  return !activeProvider().channels().includes("sms") || activeProvider() === logProvider;
}

async function deliver(msg: OutgoingMessage, bookingId?: string) {
  const provider = activeProvider();
  if (!provider.channels().includes(msg.channel)) return;
  try {
    await provider.send(msg);
    await db.notificationLog.create({
      data: {
        channel: msg.channel,
        to: msg.to,
        template: msg.template,
        status: provider.name === "log" ? "logged" : "sent",
        bookingId,
      },
    });
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`[notify] ${msg.channel} ${msg.template} failed: ${error}`);
    await db.notificationLog.create({
      data: { channel: msg.channel, to: msg.to, template: msg.template, status: "failed", error, bookingId },
    });
  }
}

/** Send the same message on every channel we have an address for. */
async function fanOut(
  base: Omit<OutgoingMessage, "channel" | "to">,
  to: { phone: string; email?: string | null },
  bookingId?: string,
  channels: Channel[] = ["sms", "whatsapp", "email"],
) {
  await Promise.all(
    channels.map((channel) => {
      const address = channel === "email" ? to.email : to.phone;
      return address ? deliver({ ...base, channel, to: address }, bookingId) : undefined;
    }),
  );
}

const smsFor = (locale: string) => dictFor((["en", "te", "hi"].includes(locale) ? locale : "en") as Locale).sms;

export async function sendOtp(phone: string, code: string, locale = "en") {
  await deliver({
    channel: "sms",
    to: phone,
    template: "login_otp",
    locale,
    vars: { code },
    text: fmt(smsFor(locale).otp, { code }),
  });
}

async function bookingSummary(bookingId: string) {
  const b = await db.booking.findUniqueOrThrow({
    where: { id: bookingId },
    include: {
      seats: { orderBy: { seatCode: "asc" } },
      trip: { include: { schedule: { include: { route: { include: { stops: { include: { stop: true } } } } } } } },
    },
  });
  const date = b.trip.serviceDate.toISOString().slice(0, 10);
  const stop = (seq: number) => b.trip.schedule.route.stops.find((s) => s.sequence === seq)!;
  const board = stop(b.fromSeq);
  const drop = stop(b.toSeq);
  const boardAt = istInstant(date, b.trip.schedule.departMinutes + board.offsetMinutes);
  return {
    b,
    link: `${siteUrl()}/booking/${b.pnr}?t=${b.accessToken}`,
    vars: {
      pnr: b.pnr,
      date: formatDay(istDateString(boardAt), "short", b.locale),
      time: formatTime(boardAt, b.locale),
      from: `${board.stop.name}, ${board.stop.city}`,
      to: `${drop.stop.name}, ${drop.stop.city}`,
      seats: b.seats.map((s) => s.seatCode).join(", "),
    },
  };
}

export async function sendBookingConfirmed(bookingId: string) {
  const { b, link, vars } = await bookingSummary(bookingId);
  await fanOut(
    {
      template: "ticket_confirmed",
      locale: b.locale,
      vars: { ...vars, link },
      subject: fmt(smsFor(b.locale).confirmedSubject, { pnr: b.pnr }),
      text: fmt(smsFor(b.locale).confirmed, { ...vars, link }),
    },
    { phone: b.contactPhone, email: b.contactEmail },
    b.id,
  );
}

export async function sendBookingCancelled(bookingId: string) {
  const { b, vars } = await bookingSummary(bookingId);
  const refund = b.refundPaise ? formatPaise(b.refundPaise) : "₹0";
  await fanOut(
    {
      template: "ticket_cancelled",
      locale: b.locale,
      vars: { pnr: b.pnr, date: vars.date, refund },
      subject: fmt(smsFor(b.locale).cancelledSubject, { pnr: b.pnr }),
      text: fmt(smsFor(b.locale).cancelled, { pnr: b.pnr, date: vars.date, refund }),
    },
    { phone: b.contactPhone, email: b.contactEmail },
    b.id,
  );
}

export async function sendWaitlistOpen(
  phone: string,
  info: { date: string; time: string; from: string; to: string; link: string },
  locale = "en",
) {
  await fanOut(
    {
      template: "waitlist_open",
      locale,
      vars: info,
      text: fmt(smsFor(locale).waitlist, info),
    },
    { phone },
    undefined,
    ["sms", "whatsapp"],
  );
}
