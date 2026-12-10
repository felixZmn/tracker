import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    oidcSubject?: string;
  }

  interface Session {
    error?: "UpsertUser" | "UserMissing";
    user?: {
      id?: string;
      oidcSubject?: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    oidcSubject?: string;
    userId?: string;
    error?: "UpsertUser" | "UserMissing";
  }
}
