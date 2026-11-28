"use server";

import { redirect } from "next/navigation";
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
    if (!phone) return { step: "phone", error: "Enter a 10-digit Indian mobile number." };
    const res = await requestOtp(phone);
    if (!res.ok) return { step: prev.step, phone, error: res.message };
    return { step: "code", phone, testCode: res.testCode };
  }

  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const code = String(form.get("code") ?? "").replace(/\D/g, "");
  if (!phone) return { step: "phone", error: "Enter your mobile number again." };
  if (code.length !== 6) return { ...prev, step: "code", phone, error: "Enter the 6-digit code." };
  const res = await verifyOtp(phone, code);
  if (!res.ok) return { ...prev, step: "code", phone, error: res.message };
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  await logout();
  redirect("/");
}
