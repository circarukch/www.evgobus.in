/** Public base URL for links in tickets and messages. Vercel previews link to themselves. */
export function siteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  const vercel = process.env.VERCEL_BRANCH_URL ?? process.env.VERCEL_URL;
  return vercel ? `https://${vercel}` : "https://www.evgobus.in";
}
