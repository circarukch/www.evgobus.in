import "dotenv/config";
import { defineConfig } from "prisma/config";
import { directDatabaseUrl } from "./scripts/db-url.mjs";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Migrations need a direct (unpooled) connection where the host offers one, e.g. Neon on Vercel.
    // Optional so `prisma generate` (run at install) works before a database is connected.
    url: directDatabaseUrl() ?? "",
  },
});
