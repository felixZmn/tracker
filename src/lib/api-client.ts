export type ApiAccount = {
  id: string;
  name: string;
  currency: string;
  isDefault: boolean;
  openingBalanceMinor?: string;
  currentBalanceMinor?: string;
};

export type ApiCategory = {
  id: string;
  name: string;
  kind: "income" | "expense";
  helpText?: string | null;
};

export type ApiTransaction = {
  id: string;
  userId?: string;
  createdByUserId?: string;
  updatedByUserId?: string;
  createdViaProxy?: boolean;
  type: "income" | "expense" | "settlement" | "transfer";
  title: string;
  description: string | null;
  amountMinor: string;
  currency: string;
  accountId: string;
  categoryId: string | null;
  transferToAccountId?: string | null;
  effectiveAt: string;
  householdId: string | null;
  voidedAt: string | null;
  fromRecurring: boolean;
  owner?: { id: string; name: string | null; email: string | null };
  recordedBy?: { id: string; name: string | null; email: string | null };
  lastUpdatedBy?: { id: string; name: string | null; email: string | null };
};

export type ApiUser = {
  id: string;
  email: string;
  displayName?: string;
  currency: string | null;
  currencyLocked: boolean;
};

export type ApiRecurringDefinition = {
  id: string;
  userId?: string;
  createdByUserId?: string;
  updatedByUserId?: string;
  kind: "income" | "expense" | "transfer";
  title: string;
  description: string | null;
  amountMinor: string;
  currency: string;
  accountId: string;
  categoryId: string | null;
  transferToAccountId: string | null;
  householdId: string | null;
  dayOfMonth: number;
  active: boolean;
  generationWarning: string | null;
  owner?: { id: string; name: string | null; email: string | null };
  recordedBy?: { id: string; name: string | null; email: string | null };
  lastUpdatedBy?: { id: string; name: string | null; email: string | null };
};

export type ApiCashflow = {
  yearMonth: string;
  currency: string;
  incomeTotalMinor: string;
  expenseTotalMinor: string;
  leftoverMinor: string;
  incomes: { label: string; amountMinor: string }[];
  expenses: { label: string; amountMinor: string }[];
};

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;
  const res = await fetch(path, {
    ...init,
    headers: isFormData
      ? { ...(init?.headers ?? {}) }
      : {
          "Content-Type": "application/json",
          ...(init?.headers ?? {}),
        },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const code = data?.error?.code ?? "internal_error";
    const message = data?.error?.message ?? "Request failed";
    throw new ApiClientError(res.status, code, message);
  }
  return data as T;
}
