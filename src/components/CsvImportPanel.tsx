"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { apiFetch, ApiClientError } from "@/src/lib/api-client";
import { formatMoneyDisplay } from "@/src/lib/format-money";
import type { CsvImportReportDto } from "@/src/lib/schemas";

type HouseholdOption = { id: string; name: string };

type CsvImportPanelProps = {
  households: HouseholdOption[];
  currency: string;
};

export function CsvImportPanel({ households, currency }: CsvImportPanelProps) {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [householdId, setHouseholdId] = useState("");
  const [report, setReport] = useState<CsvImportReportDto | null>(null);
  const [phase, setPhase] = useState<"idle" | "preview" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function buildForm(): FormData {
    if (!file) throw new Error("Choose a CSV file");
    const form = new FormData();
    form.append("file", file);
    if (householdId) form.append("householdId", householdId);
    return form;
  }

  function onPreview(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        const res = await apiFetch<CsvImportReportDto>(
          "/api/v1/imports/preview",
          { method: "POST", body: buildForm() },
        );
        setReport(res);
        setPhase("preview");
      } catch (err) {
        setError(
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : "Preview failed",
        );
      }
    });
  }

  function onConfirm() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await apiFetch<CsvImportReportDto>(
          "/api/v1/imports/confirm",
          { method: "POST", body: buildForm() },
        );
        setReport(res);
        setPhase("done");
        router.refresh();
      } catch (err) {
        setError(
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : "Import failed",
        );
      }
    });
  }

  function onCancel() {
    setReport(null);
    setPhase("idle");
    setError(null);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-[family-name:var(--font-display)] text-lg text-ink">
          CSV import
        </h2>
        <p className="mt-1 text-sm text-muted">
          Upload a German export (Titel…Geteilt). Preview first — nothing is
          written until you confirm. Only rows where Wer matches your display
          name (or email) are imported.
        </p>
      </div>

      <form className="space-y-4" onSubmit={onPreview}>
        <label className="block">
          <span className="text-xs font-medium text-muted">CSV file</span>
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            required
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPhase("idle");
              setReport(null);
            }}
            className="mt-1 block w-full text-sm text-ink file:mr-3 file:rounded-soft file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
          />
        </label>

        {households.length > 0 ? (
          <label className="block">
            <span className="text-xs font-medium text-muted">
              Household for Geteilt=TRUE rows
            </span>
            <select
              value={householdId}
              onChange={(e) => setHouseholdId(e.target.value)}
              className="mt-1 w-full rounded-soft border border-line bg-white px-3 py-2 text-sm outline-none focus:border-accent"
            >
              <option value="">None</option>
              {households.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {phase === "idle" || phase === "done" ? (
          <button
            type="submit"
            disabled={pending || !file}
            className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            Preview
          </button>
        ) : null}
      </form>

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {report ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-sm text-muted">
            <span>
              Delimiter: <span className="text-ink">{report.delimiter}</span>
            </span>
            <span>
              Create: <span className="text-ink">{report.createdCount}</span>
            </span>
            <span>
              Skip: <span className="text-ink">{report.skippedCount}</span>
            </span>
            <span>
              Fail: <span className="text-ink">{report.failedCount}</span>
            </span>
          </div>

          {report.accountsToCreate.length > 0 ? (
            <p className="text-sm text-muted">
              Accounts to create:{" "}
              <span className="text-ink">
                {report.accountsToCreate.join(", ")}
              </span>
            </p>
          ) : null}
          {report.categoriesToCreate.length > 0 ? (
            <p className="text-sm text-muted">
              Categories to create:{" "}
              <span className="text-ink">
                {report.categoriesToCreate
                  .map((c) => `${c.name} (${c.kind})`)
                  .join(", ")}
              </span>
            </p>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-muted">
                  <th className="py-2 pr-3 font-medium">Line</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Title</th>
                  <th className="py-2 pr-3 font-medium">Amount</th>
                  <th className="py-2 font-medium">Message</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.lineNumber} className="border-b border-line/60">
                    <td className="py-2 pr-3 tabular-nums text-ink">
                      {r.lineNumber}
                      {r.pairedLineNumber != null
                        ? ` ↔ ${r.pairedLineNumber}`
                        : ""}
                    </td>
                    <td className="py-2 pr-3 text-ink">{r.status}</td>
                    <td className="py-2 pr-3 text-ink">{r.title ?? "—"}</td>
                    <td className="py-2 pr-3 tabular-nums text-ink">
                      {r.amountMinor != null
                        ? formatMoneyDisplay(r.amountMinor, currency)
                        : "—"}
                    </td>
                    <td className="py-2 text-muted">{r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {phase === "preview" ? (
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={pending}
                onClick={onConfirm}
                className="rounded-soft bg-accent px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                Confirm import
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={onCancel}
                className="rounded-soft border border-line px-4 py-2 text-sm font-medium text-ink disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ) : null}

          {phase === "done" ? (
            <p className="text-sm text-ink" role="status">
              Import finished. Re-importing the same file will create duplicates.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
