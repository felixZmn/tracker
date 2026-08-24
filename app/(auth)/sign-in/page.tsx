import { redirect } from "next/navigation";
import { signIn, signOut, auth } from "@/src/server/auth/auth";
import { requireUser, AuthError } from "@/src/server/auth/session";
import { safeCallbackUrl } from "@/src/lib/safe-redirect";

type SearchParams = Promise<{ callbackUrl?: string }>;

export default async function SignInPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await auth();
  if (session?.user) {
    try {
      await requireUser();
      redirect("/dashboard");
    } catch (err) {
      if (err instanceof AuthError) {
        await signOut({ redirect: false });
      } else {
        throw err;
      }
    }
  }

  const params = await searchParams;
  const callbackUrl = safeCallbackUrl(params.callbackUrl);

  return (
    <main className="relative mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 opacity-70"
        style={{
          background:
            "radial-gradient(800px 400px at 20% 0%, rgba(0,113,227,0.08), transparent 60%)",
        }}
      />
      <p className="font-[family-name:var(--font-display)] text-4xl tracking-tight text-ink">
        Tracker
      </p>
      <h1 className="mt-6 text-2xl font-medium tracking-tight text-ink">
        Sign in
      </h1>
      <p className="mt-2 text-sm text-muted">
        Continue with your organization&apos;s OIDC identity provider. Password
        login is not available.
      </p>

      <form
        className="mt-8"
        action={async () => {
          "use server";
          await signIn("oidc", { redirectTo: callbackUrl });
        }}
      >
        <button
          type="submit"
          className="w-full rounded-soft bg-accent px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:brightness-105 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Continue with OIDC
        </button>
      </form>

      <p className="mt-6 text-xs text-muted">
        Configure <code className="text-ink">AUTH_OIDC_*</code> environment
        variables for your IdP. See <code className="text-ink">.env.example</code>.
      </p>
    </main>
  );
}
