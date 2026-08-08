import { formatMoneyDisplay } from "@/src/lib/format-money";

export type AccountBalanceItem = {
  name: string;
  currentBalanceMinor: string;
  currency: string;
};

type AccountBalanceListProps = {
  accounts: AccountBalanceItem[];
  totalBalanceMinor: string;
  currency: string;
};

export function AccountBalanceList({
  accounts,
  totalBalanceMinor,
  currency,
}: AccountBalanceListProps) {
  if (accounts.length === 0) {
    return (
      <p className="text-sm text-muted">
        No accounts yet. Add one in Settings to track balances.
      </p>
    );
  }

  return (
    <div className="rounded-soft border border-line bg-surface/80 shadow-soft">
      <ul className="divide-y divide-line">
        {accounts.map((account) => {
          const negative = account.currentBalanceMinor.startsWith("-");
          return (
            <li
              key={account.name}
              className="flex items-center justify-between gap-4 px-4 py-3 sm:px-5"
            >
              <span className="text-sm font-medium text-ink">{account.name}</span>
              <span
                className={`text-sm tabular-nums ${
                  negative ? "text-[#bf4800]" : "text-ink"
                }`}
              >
                {formatMoneyDisplay(account.currentBalanceMinor, account.currency)}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center justify-between gap-4 border-t border-line bg-black/[0.02] px-4 py-3 sm:px-5">
        <span className="text-sm font-medium text-muted">Total</span>
        <span className="text-sm font-semibold tabular-nums text-ink">
          {formatMoneyDisplay(totalBalanceMinor, currency)}
        </span>
      </div>
    </div>
  );
}
