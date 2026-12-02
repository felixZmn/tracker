import { formatMoneyDisplay } from "@/src/lib/format-money";

export type SpendByMemberRow = {
  userId: string;
  label: string;
  amountMinor: string;
};

type SpendByMemberCardProps = {
  currency: string;
  totalMinor: string;
  members: SpendByMemberRow[];
};

export function SpendByMemberCard({ currency, totalMinor, members }: SpendByMemberCardProps) {
  return (
    <section className="rounded-soft border border-line bg-surface/80 shadow-soft">
      <div className="border-b border-line px-4 py-3 sm:px-5">
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">Spent by member</h2>
      </div>
      <ul className="divide-y divide-line">
        {members.map((member) => (
          <li
            key={member.userId}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5"
          >
            <span className="font-medium text-ink">{member.label}</span>
            <span className="tabular-nums text-ink">
              {formatMoneyDisplay(member.amountMinor, currency)}
            </span>
          </li>
        ))}
        <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5">
          <span className="font-medium text-ink">Total</span>
          <span className="tabular-nums text-ink">{formatMoneyDisplay(totalMinor, currency)}</span>
        </li>
      </ul>
    </section>
  );
}
