"use client";

type Share = { userId: string; shareBps: number; label?: string };

type Props = {
  shares: Share[];
  onChange: (shares: Share[]) => void;
  /** Section title above the rows. Pass `null` when the parent already has a heading. */
  title?: string | null;
};

export function formatSharePercent(shareBps: number) {
  const pct = shareBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

export function SplitOverrideEditor({
  shares,
  onChange,
  title = "How expenses are split",
}: Props) {
  const total = shares.reduce((a, s) => a + s.shareBps, 0);
  const complete = total === 10000;

  return (
    <fieldset className="space-y-3 border-0 p-0">
      {title ? (
        <legend className="mb-1 text-sm font-medium text-ink">{title}</legend>
      ) : (
        <legend className="sr-only">How expenses are split</legend>
      )}
      <div className="divide-y divide-line">
        {shares.map((s, idx) => (
          <label key={s.userId} className="flex items-center justify-between gap-3 py-3 text-sm">
            <span className="text-ink">{s.label ?? "Member"}</span>
            <span className="flex items-center gap-1">
              <input
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={s.shareBps / 100}
                aria-label={`Share for ${s.label ?? "member"}`}
                className="w-20 rounded-soft border border-line bg-white px-2 py-1.5 text-ink outline-none focus:border-accent"
                onChange={(e) => {
                  const next = [...shares];
                  next[idx] = { ...s, shareBps: Math.round(Number(e.target.value) * 100) };
                  onChange(next);
                }}
              />
              <span className="text-muted">%</span>
            </span>
          </label>
        ))}
      </div>
      <p className={`text-xs ${complete ? "text-muted" : "text-danger"}`}>
        {complete
          ? "Adds up to 100%"
          : `Must add up to 100% (currently ${formatSharePercent(total)})`}
      </p>
    </fieldset>
  );
}
