"use server";

import { redirect } from "next/navigation";
import { errorText, getLocale } from "@/i18n";
import { logout, normalisePhone, requestOtp, verifyOtp } from "@/lib/auth";

export type LoginState = { step: "phone" | "code"; phone?: string; error?: string; testCode?: string };

function safeNext(next: FormDataEntryValue | null) {
  const s = String(next ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/trips";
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
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  await logout();
  redirect("/");
}
