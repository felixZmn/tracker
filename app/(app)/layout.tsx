import { redirect } from "next/navigation";
import { auth, signOut } from "@/src/server/auth/auth";
import { requireUser } from "@/src/server/auth/session";
import { AppShell } from "@/src/components/AppShell";
import { AuthError } from "@/src/server/auth/session";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (session?.error === "UpsertUser" || session?.error === "UserMissing") {
    await signOut({ redirect: false });
    redirect(`/sign-in?error=${session.error}`);
  }
  if (!session?.user) {
    redirect("/sign-in?error=SessionRequired");
  }

  let displayName = session.user.name ?? null;
  let email = session.user.email ?? null;

  try {
    const user = await requireUser();
    displayName = user.displayName ?? displayName;
    email = user.email ?? email;
  } catch (err) {
    if (err instanceof AuthError) {
      // Clear zombie JWT (e.g. after DB wipe) so /sign-in does not bounce back.
      await signOut({ redirect: false });
      redirect("/sign-in?error=AccountLink");
    }
    throw err;
  }

  return (
    <AppShell displayName={displayName} email={email}>
      {children}
    </AppShell>
  );
}
