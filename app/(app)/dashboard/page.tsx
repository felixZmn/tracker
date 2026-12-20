import { requireUser } from "@/src/server/auth/session";
import { YearMonthSchema } from "@/src/lib/schemas";
import { currentUtcYearMonth } from "@/src/server/api/serialize";
import { getCashflowOverview } from "@/src/server/services/cashflow-service";
import { listTransactions } from "@/src/server/services/transaction-service";
import { listAccounts } from "@/src/server/services/account-service";
import { listCategories } from "@/src/server/services/category-service";
import { serializeTransaction } from "@/src/server/api/serialize";
import { MonthSwitcher } from "@/src/components/MonthSwitcher";
import { DashboardExtras } from "@/src/components/DashboardExtras";
import { CashflowSankey } from "@/src/components/CashflowSankey";
import { DashboardTrendCharts } from "@/src/components/DashboardTrendCharts";
import { TransactionList } from "@/src/components/EditTransactionDialog";
import { SetupBanner } from "@/src/components/SetupBanner";

type SearchParams = Promise<{ month?: string }>;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const rawMonth = params.month;
  const parsed = rawMonth ? YearMonthSchema.safeParse(rawMonth) : null;
  const yearMonth =
    parsed && parsed.success ? parsed.data : currentUtcYearMonth();

  const [cashflow, transactions, accounts, categories] = await Promise.all([
    getCashflowOverview(user.id, yearMonth),
    listTransactions(user.id, yearMonth),
    listAccounts(user.id),
    listCategories(user.id),
  ]);

  return (
    <div>
      <SetupBanner
        missingCurrency={!user.currency}
        missingAccount={accounts.length === 0}
        missingCategory={categories.length === 0}
      />

      <div className="mb-8 flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <MonthSwitcher yearMonth={yearMonth} />
        <p className="text-sm text-muted">
          Balances are live; charts use UTC calendar months.
        </p>
      </div>

      <DashboardExtras yearMonth={yearMonth} />

      <section className="mb-10">
        <CashflowSankey data={cashflow} />
      </section>

      <DashboardTrendCharts yearMonth={yearMonth} />

      <section>
        <h2 className="mb-3 font-[family-name:var(--font-display)] text-lg text-ink">
          Transactions
        </h2>
        <div className="rounded-soft border border-line bg-surface/80 px-4 shadow-soft sm:px-5">
          <TransactionList items={transactions.map((tx) => serializeTransaction(tx))} />
        </div>
      </section>
    </div>
  );
}
