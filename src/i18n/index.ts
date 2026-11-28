import { cookies, headers } from "next/headers";
import { en, type Dict } from "./en";
import { hi } from "./hi";
import { te } from "./te";

export const LOCALES = ["en", "te", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", te: "తెలుగు", hi: "हिन्दी" };
export const LOCALE_COOKIE = "evgo_lang";

const DICTS: Record<Locale, Dict> = { en, te, hi };

/**
 * Languages offered to visitors. English only for launch; the Telugu and Hindi
 * dictionaries stay in the code (machine-drafted, need native review) so they
 * can be switched back on by adding them here.
 */
export const ENABLED_LOCALES: readonly Locale[] = ["en"];

/** Cookie choice first, then the browser's Accept-Language, then English. */
export async function getLocale(): Promise<Locale> {
  if (ENABLED_LOCALES.length === 1) return ENABLED_LOCALES[0];
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (ENABLED_LOCALES.includes(chosen as Locale)) return chosen as Locale;
  const accept = (await headers()).get("accept-language") ?? "";
  for (const part of accept.split(",")) {
    const code = part.trim().slice(0, 2).toLowerCase() as Locale;
    if (ENABLED_LOCALES.includes(code)) return code;
  }
  return "en";
}

export async function getDict() {
  const locale = await getLocale();
  return { locale, t: DICTS[locale] };
}

export function dictFor(locale: Locale) {
  // Messages for bookings made while another language was on still go out in English.
  return DICTS[ENABLED_LOCALES.includes(locale) ? locale : "en"];
}

export { fmt } from "./fmt";

export type ErrorCode = keyof Dict["errors"];

/** Translate an error code into the visitor's language. */
export async function errorText(code: ErrorCode, vars: Record<string, string | number> = {}) {
  const { t } = await getDict();
  const { fmt } = await import("./fmt");
  return fmt(t.errors[code] ?? code, vars);
}
