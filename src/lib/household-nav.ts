export function resolvePrimaryHousehold(input: {
  lastUsedId: string | null | undefined;
  membershipIds: string[];
}): string | null {
  const ids = input.membershipIds;
  if (ids.length === 0) {
    return null;
  }
  if (input.lastUsedId && ids.includes(input.lastUsedId)) {
    return input.lastUsedId;
  }
  return [...ids].sort()[0] ?? null;
}
