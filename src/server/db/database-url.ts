/**
 * Ensure a Postgres DATABASE_URL pins Prisma to the public schema.
 * CNPG role URIs often omit schema=; with search_path=$user the client
 * would miss tables that live in public (migrations applied there).
 */
export function withPublicSchema(databaseUrl: string): string {
  if (/[?&]schema=/.test(databaseUrl)) {
    return databaseUrl;
  }
  return databaseUrl.includes("?")
    ? `${databaseUrl}&schema=public`
    : `${databaseUrl}?schema=public`;
}
