/** Fill "{name}" placeholders. */
export function fmt(template: string, vars: Record<string, string | number>) {
  return template.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}

/** BCP 47 tag for Intl date/number formatting. */
export function intlTag(locale: string) {
  return `${locale}-IN`;
}
