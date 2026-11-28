/** Public base URL for links in tickets and messages. Vercel previews link to themselves. */
export function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const vercel = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : "https://www.evgobus.in";
}

/**
 * Customer care number shown in the footer, e.g. "+91 98765 43210".
 * Empty until the owner supplies it; the footer then says it is coming soon.
 * SUPPORT_PHONE in the environment overrides this.
 */
export const SUPPORT_PHONE = process.env.SUPPORT_PHONE ?? "";
