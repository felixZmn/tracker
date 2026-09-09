import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    // Prefer process.env so container entrypoint can set DATABASE_URL at runtime
    // before prisma CLI runs; env() throws if the variable is missing at load time.
    url: process.env.DATABASE_URL ?? "",
  },
});
