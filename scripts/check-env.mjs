// Fails a hosted build early, with a readable message, when setup is missing.
import "dotenv/config";
import { databaseUrl } from "./db-url.mjs";
const missing = [];
if (!databaseUrl()) missing.push("DATABASE_URL (connect a Postgres database, e.g. Vercel Storage > Neon)");
if (!process.env.AUTH_SECRET) missing.push("AUTH_SECRET (any long random string)");
if (missing.length) {
  console.error("\nEVGO build stopped. Set these environment variables for this environment (Production and Preview):");
  for (const m of missing) console.error("  - " + m);
  const seen = Object.keys(process.env).filter((k) => /DATABASE|POSTGRES|^PG|NEON/i.test(k));
  console.error("  Database-like variable names found: " + (seen.join(", ") || "none"));
  console.error("");
  process.exit(1);
}
console.log("EVGO env check passed");
