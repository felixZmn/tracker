import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "tests/unit/**/*.test.ts",
      "tests/integration/**/*.test.ts",
      "tests/contract/**/*.test.ts",
      "tests/chart/**/*.test.ts",
    ],
    globals: false,
    // Vitest 4 forks harder by default; runAllDueRecurring scans all active
    // definitions and races with parallel cleanupUser() in other files.
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
    },
  },
});
