import { prisma } from "@/src/server/db/prisma";
import { YearMonthSchema } from "@/src/lib/schemas";
import { ServiceError } from "@/src/server/api/service-error";
import { moneyToString, utcMonthRange } from "@/src/server/api/serialize";
import { classifySettlementDirection } from "@/src/server/domain/cashflow";

export type TrendMonth = {
  yearMonth: string;
  incomeTotalMinor: bigint;
  expenseTotalMinor: bigint;
};

export type TrendOverview = {
  currency: string;
  months: TrendMonth[];
};

function addUtcMonths(yearMonth: string, delta: number): string {
  const ym = YearMonthSchema.parse(yearMonth);
  const match = /^(\d{4})-(\d{2})$/.exec(ym);
  const year = Number(match![1]);
  const month = Number(match![2]);
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function buildMonthWindow(endMonth: string, months: number): string[] {
  const count = Math.min(Math.max(months, 1), 24);
  const result: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    result.push(addUtcMonths(endMonth, -i));
  }
  return result;
}

export async function getPersonalTrends(
  userId: string,
  endMonth: string,
  months = 6,
): Promise<TrendOverview> {
  const ym = YearMonthSchema.safeParse(endMonth);
  if (!ym.success) {
    throw new ServiceError("validation_error", "endMonth must be YYYY-MM");
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const currency = user.currency ?? "XXX";
  const window = buildMonthWindow(ym.data, months);
  const first = window[0]!;
  const last = window[window.length - 1]!;
  const { start } = utcMonthRange(first);
  const { end } = utcMonthRange(last);

  const txs = await prisma.transaction.findMany({
    where: {
      userId,
      voidedAt: null,
      type: { in: ["income", "expense", "settlement"] },
      effectiveAt: { gte: start, lt: end },
    },
    select: {
      type: true,
      amountMinor: true,
      effectiveAt: true,
      settlementTransfer: { select: { fromUserId: true, toUserId: true } },
    },
  });

  const totals = new Map<string, { income: bigint; expense: bigint }>();
  for (const month of window) {
    totals.set(month, { income: 0n, expense: 0n });
  }

  for (const tx of txs) {
    const y = tx.effectiveAt.getUTCFullYear();
    const m = String(tx.effectiveAt.getUTCMonth() + 1).padStart(2, "0");
    const key = `${y}-${m}`;
    const bucket = totals.get(key);
    if (!bucket) continue;
    if (tx.type === "income") {
      bucket.income += tx.amountMinor;
    } else if (tx.type === "expense") {
      bucket.expense += tx.amountMinor;
    } else if (tx.type === "settlement") {
      const direction = classifySettlementDirection(userId, tx.settlementTransfer);
      if (direction === "received") {
        bucket.income += tx.amountMinor;
      } else if (direction === "paid") {
        bucket.expense += tx.amountMinor;
      }
    }
  }

  return {
    currency,
    months: window.map((yearMonth) => {
      const bucket = totals.get(yearMonth)!;
      return {
        yearMonth,
        incomeTotalMinor: bucket.income,
        expenseTotalMinor: bucket.expense,
      };
    }),
  };
}

export function serializeTrendOverview(overview: TrendOverview) {
  return {
    currency: overview.currency,
    months: overview.months.map((m) => ({
      yearMonth: m.yearMonth,
      incomeTotalMinor: moneyToString(m.incomeTotalMinor),
      expenseTotalMinor: moneyToString(m.expenseTotalMinor),
    })),
  };
}
