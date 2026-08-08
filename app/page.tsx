import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/src/server/auth/auth";

export default async function HomePage() {
  const session = await auth();
  if (session?.user) {
    redirect("/dashboard");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <p className="font-[family-name:var(--font-display)] text-5xl tracking-tight text-ink">
        Tracker
      </p>
      <p className="mt-4 max-w-md text-lg text-muted">
        Expense and income tracking for individuals and households.
      </p>
      <div className="mt-8">
        <Link
          href="/sign-in"
          className="inline-flex rounded-soft bg-accent px-5 py-2.5 text-sm font-medium text-white shadow-sm transition hover:brightness-105"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
