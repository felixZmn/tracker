/**
 * Prisma Postgres URL helpers.
 *
 * CloudNativePG (and similar) give the app role a schema with the same name as
 * the role. That role typically cannot CREATE on `public` (Postgres 15+).
 * Pinning Prisma to the role schema makes first migrate + restart work without
 * special grants on public.
 *
 * If the URL already has schema=, it is left unchanged (local .env may use
 * schema=public when the role owns public).
 */

export function databaseRole(databaseUrl: string): string | undefined {
  try {
    const normalized = databaseUrl
      .replace(/^postgresql:/i, "http:")
      .replace(/^postgres:/i, "http:");
    const username = new URL(normalized).username;
    if (!username) return undefined;
    return decodeURIComponent(username);
  } catch {
    return undefined;
  }
}

export function withPrismaSchema(
  databaseUrl: string,
  schemaName?: string,
): string {
  if (/[?&]schema=/.test(databaseUrl)) {
    return databaseUrl;
  }
  const schema =
    schemaName?.trim() || databaseRole(databaseUrl)?.trim() || "public";
  const encoded = encodeURIComponent(schema);
  return databaseUrl.includes("?")
    ? `${databaseUrl}&schema=${encoded}`
    : `${databaseUrl}?schema=${encoded}`;
}

/** @deprecated Use withPrismaSchema — kept name would be misleading. */
export const withPublicSchema = withPrismaSchema;
