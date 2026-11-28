"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { ENABLED_LOCALES, LOCALE_COOKIE, type Locale } from "@/i18n";

export async function setLocaleAction(form: FormData) {
  const locale = String(form.get("locale")) as Locale;
  if (!ENABLED_LOCALES.includes(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  revalidatePath("/", "layout");
}
