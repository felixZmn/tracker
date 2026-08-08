import Link from "next/link";

type SetupBannerProps = {
  missingCurrency: boolean;
  missingAccount: boolean;
  missingCategory: boolean;
};

export function SetupBanner({
  missingCurrency,
  missingAccount,
  missingCategory,
}: SetupBannerProps) {
  if (!missingCurrency && !missingAccount && !missingCategory) {
    return null;
  }

  const steps: string[] = [];
  if (missingCurrency) steps.push("choose a currency");
  if (missingAccount) steps.push("create an account");
  if (missingCategory) steps.push("add income and expense categories");

  return (
    <div className="mb-6 rounded-soft border border-accent/20 bg-accent/[0.06] px-4 py-3 sm:px-5">
      <p className="text-sm font-medium text-ink">Finish setup to start tracking</p>
      <p className="mt-1 text-sm text-muted">
        Please {steps.join(", then ")}.{" "}
        <Link href="/settings" className="text-accent hover:underline">
          Open settings
        </Link>
      </p>
    </div>
  );
}
