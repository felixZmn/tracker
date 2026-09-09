import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Keep the native pg driver and Prisma adapter out of the Turbopack/webpack
  // bundle — bundling them breaks TCP/TLS auth and surfaces as P1010.
  serverExternalPackages: ["pg", "@prisma/adapter-pg"],
};

export default nextConfig;
