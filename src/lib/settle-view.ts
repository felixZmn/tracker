/**
 * Settle household display helpers. Amounts stay exact strings; no money math here.
 */

export type WhoOwesWireStatus = "live" | "active" | "stale";
export type SettleUiStatus = "not_settled" | "settled" | "out_of_date";
export type SettlePrimaryAction = "settle" | "resettle" | "none";

export const SETTLE_ERROR_GENERIC = "Could not settle this month";
export const SETTLE_ERROR_NOTHING = "Nothing to settle for this month";

export const SETTLE_STATUS_LABEL: Record<SettleUiStatus, string> = {
  not_settled: "Not settled yet",
  settled: "Settled",
  out_of_date: "Out of date",
};

export function mapSettleUiStatus(status: WhoOwesWireStatus): SettleUiStatus {
  if (status === "active") return "settled";
  if (status === "stale") return "out_of_date";
  return "not_settled";
}

export function settlePrimaryAction(
  status: WhoOwesWireStatus | SettleUiStatus,
): SettlePrimaryAction {
  const ui =
    status === "not_settled" || status === "settled" || status === "out_of_date"
      ? status
      : mapSettleUiStatus(status);
  if (ui === "not_settled") return "settle";
  if (ui === "out_of_date") return "resettle";
  return "none";
}

export function memberDisplayLabel(
  userId: string,
  labels: Record<string, string> | undefined,
): string {
  const raw = labels?.[userId]?.trim();
  const suffix = userId.length >= 4 ? userId.slice(-4) : userId;
  if (raw && raw !== "Member") {
    return raw;
  }
  return `Member ${suffix}`;
}

export function obligationLine(input: {
  viewerUserId: string;
  fromUserId: string;
  toUserId: string;
  memberLabels?: Record<string, string>;
}): string {
  const from = memberDisplayLabel(input.fromUserId, input.memberLabels);
  const to = memberDisplayLabel(input.toUserId, input.memberLabels);
  if (input.viewerUserId === input.fromUserId) {
    return `You owe ${to}`;
  }
  if (input.viewerUserId === input.toUserId) {
    return `${from} owes you`;
  }
  return `${from} owes ${to}`;
}

export function canStartSettleAttempt(inFlight: boolean): boolean {
  return !inFlight;
}

export function sanitizeSettleError(message: unknown): string {
  if (typeof message !== "string" || !message.trim()) {
    return SETTLE_ERROR_GENERIC;
  }
  const trimmed = message.trim();
  if (trimmed === SETTLE_ERROR_NOTHING) {
    return SETTLE_ERROR_NOTHING;
  }
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(trimmed)) {
    return SETTLE_ERROR_GENERIC;
  }
  if (/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(trimmed)) {
    return SETTLE_ERROR_GENERIC;
  }
  if (trimmed.length > 120) {
    return SETTLE_ERROR_GENERIC;
  }
  return SETTLE_ERROR_GENERIC;
}
