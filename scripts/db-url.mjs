// Vercel's Postgres integrations may name the connection string differently
// (DATABASE_URL, POSTGRES_PRISMA_URL, POSTGRES_URL, or with a custom prefix).
// Pick the first one present so the app works whichever was used.
export function databaseUrl(env = process.env) {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  for (const key of ["POSTGRES_PRISMA_URL", "POSTGRES_URL"]) if (env[key]) return env[key];
  const prefixed = Object.keys(env).find((k) => /_DATABASE_URL$/.test(k) && !/UNPOOLED/.test(k));
  return prefixed ? env[prefixed] : undefined;
}

export function directDatabaseUrl(env = process.env) {
  if (env.DATABASE_URL_UNPOOLED) return env.DATABASE_URL_UNPOOLED;
  if (env.POSTGRES_URL_NON_POOLING) return env.POSTGRES_URL_NON_POOLING;
  const prefixed = Object.keys(env).find((k) => /_DATABASE_URL_UNPOOLED$/.test(k));
  return prefixed ? env[prefixed] : databaseUrl(env);
}
