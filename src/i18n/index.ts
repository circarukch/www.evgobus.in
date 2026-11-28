import { cookies, headers } from "next/headers";
import { en, type Dict } from "./en";
import { hi } from "./hi";
import { te } from "./te";

export const LOCALES = ["en", "te", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", te: "తెలుగు", hi: "हिन्दी" };
export const LOCALE_COOKIE = "evgo_lang";

const DICTS: Record<Locale, Dict> = { en, te, hi };

/** Cookie choice first, then the browser's Accept-Language, then English. */
export async function getLocale(): Promise<Locale> {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (LOCALES.includes(chosen as Locale)) return chosen as Locale;
  const accept = (await headers()).get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase();
    if (code === "te" || code === "hi") return code;
    if (code === "en") return "en";
  }
  return "en";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale] };
}

export function dictFor(locale: Locale) {
  return DICTS[locale];
}

export { fmt } from "./fmt";

export type ErrorCode = keyof Dict["errors"];

/** Translate an error code into the visitor's language. */
export async function errorText(code: ErrorCode, vars: Record<string, string | number> = {}) {
  const { t } = await getDict();
  const { fmt } = await import("./fmt");
  return fmt(t.errors[code] ?? code, vars);
}
