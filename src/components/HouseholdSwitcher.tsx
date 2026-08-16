"use client";

import { useRouter } from "next/navigation";

type HouseholdOption = { id: string; name: string };

export function HouseholdSwitcher({
  households,
  currentId,
  yearMonth,
}: {
  households: HouseholdOption[];
  currentId: string;
  yearMonth?: string;
}) {
  const router = useRouter();
  if (households.length <= 1) return null;

  function hrefFor(id: string) {
    const query = yearMonth ? `?month=${yearMonth}` : "";
    return `/households/${id}/dashboard${query}`;
  }

  return (
    <label className="inline-flex max-w-[12rem] items-center text-sm text-muted">
      <span className="sr-only">Switch household</span>
      <select
        aria-label="Switch household"
        className="max-h-40 max-w-[12rem] truncate rounded-soft border border-line bg-canvas px-2 py-1 text-sm text-ink"
        value={currentId}
        onChange={(event) => {
          router.push(hrefFor(event.target.value));
        }}
      >
        {households.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </select>
    </label>
  );
}
