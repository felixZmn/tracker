"use client";

type Share = { userId: string; shareBps: number; label?: string };

type Props = {
  shares: Share[];
  onChange: (shares: Share[]) => void;
};

export function formatSharePercent(shareBps: number) {
  const pct = shareBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

export function SplitOverrideEditor({ shares, onChange }: Props) {
  const total = shares.reduce((a, s) => a + s.shareBps, 0);
  const complete = total === 10000;

  return (
    <fieldset className="space-y-2 rounded-soft border border-line p-3">
      <legend className="px-1 text-sm font-medium text-ink">How expenses are split</legend>
      {shares.map((s, idx) => (
        <label key={s.userId} className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">{s.label ?? "Member"}</span>
          <span className="flex items-center gap-1">
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={s.shareBps / 100}
              aria-label={`Share for ${s.label ?? "member"}`}
              className="w-20 rounded-soft border border-line bg-canvas px-2 py-1 text-ink"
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
      <p className={`text-xs ${complete ? "text-muted" : "text-danger"}`}>
        {complete
          ? "Adds up to 100%"
          : `Must add up to 100% (currently ${formatSharePercent(total)})`}
      </p>
    </fieldset>
  );
}
