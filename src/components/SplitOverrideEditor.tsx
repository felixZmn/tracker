"use client";

type Share = { userId: string; shareBps: number; label?: string };

type Props = {
  shares: Share[];
  onChange: (shares: Share[]) => void;
};

export function SplitOverrideEditor({ shares, onChange }: Props) {
  const total = shares.reduce((a, s) => a + s.shareBps, 0);

  return (
    <fieldset className="space-y-2 rounded-soft border border-line p-3">
      <legend className="px-1 text-sm font-medium text-ink">Split override (bps)</legend>
      {shares.map((s, idx) => (
        <label key={s.userId} className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted">{s.label ?? s.userId}</span>
          <input
            type="number"
            min={0}
            max={10000}
            value={s.shareBps}
            aria-label={`Share for ${s.label ?? s.userId}`}
            className="w-28 rounded-soft border border-line bg-canvas px-2 py-1 text-ink"
            onChange={(e) => {
              const next = [...shares];
              next[idx] = { ...s, shareBps: Number(e.target.value) };
              onChange(next);
            }}
          />
        </label>
      ))}
      <p className={`text-xs ${total === 10000 ? "text-muted" : "text-red-600"}`}>
        Total: {total} / 10000 ({(total / 100).toFixed(2)}%)
      </p>
    </fieldset>
  );
}
