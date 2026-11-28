"use client";

import { createContext, useContext } from "react";
import type { Dict } from "./en";

const I18nContext = createContext<{ locale: string; t: Dict } | null>(null);

export function I18nProvider({ locale, t, children }: { locale: string; t: Dict; children: React.ReactNode }) {
  return <I18nContext.Provider value={{ locale, t }}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n outside I18nProvider");
  return ctx;
}
