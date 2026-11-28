"use server";

import { redirect } from "next/navigation";
import { errorText, getLocale } from "@/i18n";
import { logout, normalisePhone, requestOtp, verifyOtp } from "@/lib/auth";
import { db } from "@/lib/db";
import { homeFor } from "@/lib/operators";

export type LoginState = { step: "phone" | "code"; phone?: string; error?: string; testCode?: string };

function safeNext(next: FormDataEntryValue | null) {
  const s = String(next ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : null;
}

export async function loginAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const step = String(form.get("step") ?? "phone");
  const resend = form.get("resend") !== null;

  if (step === "phone" || resend) {
    const phone = normalisePhone(String(form.get("phone") ?? prev.phone ?? ""));
    if (!phone) return { step: "phone", error: await errorText("phone") };
    const res = await requestOtp(phone, await getLocale());
    if (!res.ok) return { step: prev.step, phone, error: await errorText(res.code, res.vars) };
    return { step: "code", phone, testCode: res.testCode };
  }

  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (!phone) return { step: "phone", error: await errorText("phoneAgain") };
  if (code.length !== 6) return { ...prev, step: "code", phone, error: await errorText("otpLength") };
  const res = await verifyOtp(phone, code);
  if (!res.ok) return { ...prev, step: "code", phone, error: await errorText(res.code) };
  // Everyone logs in on the same page, then goes to their own area unless a page sent them here.
  const user = await db.user.findUniqueOrThrow({ where: { phone } });
  redirect(safeNext(form.get("next")) ?? homeFor(user));
}

export async function logoutAction() {
  await logout();
  redirect("/");
}
