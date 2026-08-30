import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");

function walk(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...walk(full));
    } else {
      files.push(full);
    }
  }
  return files;
}

function readTextFilesUnder(relativeDir: string, extensions: string[]): string[] {
  const dir = resolve(root, relativeDir);
  return walk(dir)
    .filter((file) => extensions.some((ext) => file.endsWith(ext)))
    .map((file) => readFileSync(file, "utf8"));
}

describe("scheduler auth layout (SR-002)", () => {
  it("does not expose scheduler secret via NEXT_PUBLIC env", () => {
    const envExample = readFileSync(resolve(root, ".env.example"), "utf8");
    expect(envExample).not.toMatch(/NEXT_PUBLIC_SCHEDULER/);
  });

  it("client bundles do not reference SCHEDULER_SECRET", () => {
    const clientSources = [
      ...readTextFilesUnder("src/components", [".ts", ".tsx"]),
      ...readTextFilesUnder("src/lib", [".ts", ".tsx"]),
      ...readTextFilesUnder("app", [".ts", ".tsx"]),
    ].filter((source) => !source.includes('"use server"'));

    for (const source of clientSources) {
      if (source.includes("scheduler-auth")) continue;
      expect(source).not.toContain("SCHEDULER_SECRET");
      expect(source).not.toContain("NEXT_PUBLIC_SCHEDULER");
    }
  });
});
