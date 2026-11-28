import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { sendOtp, smsIsLogOnly } from "@/lib/notify";

const SESSION_COOKIE = "evgo_session";
const SESSION_DAYS = 30;
const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_WINDOW = 3;
const OTP_WINDOW_MINUTES = 10;

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET must be set in production");
  return s ?? "dev-only-secret";
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const otpHash = (phone: string, code: string) => sha(`${secret()}:${phone}:${code}`);

export function normalisePhone(input: string) {
  const digits = input.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/**
 * OTP test mode shows the code on screen. Only possible while no SMS provider
 * is configured AND OTP_TEST_MODE=true.
 */
export function otpTestMode() {
  return smsIsLogOnly() && process.env.OTP_TEST_MODE === "true";
}

export async function requestOtp(
  phone: string,
): Promise<{ ok: true; testCode?: string } | { ok: false; message: string }> {
  const since = new Date(Date.now() - OTP_WINDOW_MINUTES * 60_000);
  const recent = await db.otpCode.count({ where: { phone, createdAt: { gt: since } } });
  if (recent >= OTP_MAX_PER_WINDOW) {
    return { ok: false, message: `Too many codes requested. Please wait ${OTP_WINDOW_MINUTES} minutes and try again.` };
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.otpCode.create({
    data: { phone, codeHash: otpHash(phone, code), expiresAt: new Date(Date.now() + OTP_MINUTES * 60_000) },
  });
  await sendOtp(phone, code);
  return otpTestMode() ? { ok: true, testCode: code } : { ok: true };
}

export async function verifyOtp(phone: string, code: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const otp = await db.otpCode.findFirst({
    where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!otp) return { ok: false, message: "That code has expired. Ask for a new one." };
  if (otp.attempts >= OTP_MAX_ATTEMPTS) return { ok: false, message: "Too many wrong tries. Ask for a new code." };

  const a = Buffer.from(otp.codeHash);
  const b = Buffer.from(otpHash(phone, code.trim()));
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return { ok: false, message: "That code isn't right. Check the SMS and try again." };
  }
  await db.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });

  const user = await db.user.upsert({ where: { phone }, update: {}, create: { phone } });
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.session.create({ data: { id: sha(token), userId: user.id, expiresAt } });

  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return { ok: true };
}

export async function currentUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { id: sha(token) }, include: { user: true } });
  if (!session || session.expiresAt <= new Date()) return null;
  return session.user;
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha(token) } });
  jar.delete(SESSION_COOKIE);
}
