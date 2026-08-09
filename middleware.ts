import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/src/server/auth/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Protect authenticated app routes. Uses edge-safe auth config (no Prisma).
 */
export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = !!req.auth?.user;

  const isAppRoute =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/households") ||
    pathname.startsWith("/settings");

  if (isAppRoute && !isLoggedIn) {
    const signIn = new URL("/sign-in", req.nextUrl.origin);
    signIn.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(signIn);
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*", "/households/:path*", "/settings/:path*"],
};
