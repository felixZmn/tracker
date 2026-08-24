import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/src/server/auth/auth.config";

const { auth } = NextAuth(authConfig);

/**
 * Protect authenticated app routes and default-deny unauthenticated /api/v1.
 * Uses edge-safe auth config (no Prisma). Handlers still call requireUser()
 * for zombie JWT / missing DB user checks.
 */
export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = !!req.auth?.user;

  if (pathname.startsWith("/api/v1")) {
    if (!isLoggedIn) {
      return NextResponse.json(
        {
          error: {
            code: "unauthorized",
            message: "Authentication required",
          },
        },
        { status: 401 },
      );
    }
    return NextResponse.next();
  }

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
  matcher: [
    "/dashboard/:path*",
    "/households/:path*",
    "/settings/:path*",
    "/api/v1/:path*",
  ],
};
