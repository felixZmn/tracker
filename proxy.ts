import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "@/src/server/auth/auth.config";

const { auth } = NextAuth(authConfig);

function authUrlHost(): string | null {
  const raw = process.env.AUTH_URL?.trim() || process.env.APP_BASE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).host.toLowerCase();
  } catch {
    return null;
  }
}

function isMutating(method: string): boolean {
  return method !== "GET" && method !== "HEAD" && method !== "OPTIONS";
}

function assertSameOriginApi(req: Request): NextResponse | null {
  if (!isMutating(req.method)) return null;

  const expectedHost = authUrlHost();
  const origin = req.headers.get("origin");
  const secFetchSite = req.headers.get("sec-fetch-site");

  // Non-browser clients (no Origin, no Sec-Fetch-Site) are allowed.
  if (!origin && !secFetchSite) {
    const contentType = req.headers.get("content-type") ?? "";
    if (contentType && !contentType.toLowerCase().includes("application/json")) {
      return NextResponse.json(
        { error: { code: "validation_error", message: "Content-Type must be application/json" } },
        { status: 400 },
      );
    }
    return null;
  }

  if (secFetchSite === "cross-site") {
    return NextResponse.json(
      { error: { code: "forbidden", message: "Cross-site request blocked" } },
      { status: 403 },
    );
  }

  if (origin && expectedHost) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      if (originHost !== expectedHost) {
        return NextResponse.json(
          { error: { code: "forbidden", message: "Origin not allowed" } },
          { status: 403 },
        );
      }
    } catch {
      return NextResponse.json(
        { error: { code: "forbidden", message: "Origin not allowed" } },
        { status: 403 },
      );
    }
  }

  const contentType = req.headers.get("content-type") ?? "";
  if (contentType && !contentType.toLowerCase().includes("application/json")) {
    return NextResponse.json(
      { error: { code: "validation_error", message: "Content-Type must be application/json" } },
      { status: 400 },
    );
  }

  return null;
}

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
    const blocked = assertSameOriginApi(req);
    if (blocked) return blocked;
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
