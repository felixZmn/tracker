import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const ciPath = resolve(root, ".github/workflows/ci.yml");
const chartReleasePath = resolve(root, ".github/workflows/chart-release.yml");
const legacyReleasePath = resolve(root, ".github/workflows/release.yml");

describe("tag-driven releases", () => {
  const yaml = readFileSync(ciPath, "utf8");

  it("has no auto-on-main release.yml", () => {
    expect(existsSync(legacyReleasePath)).toBe(false);
  });

  it("has no chart-release.yml", () => {
    expect(existsSync(chartReleasePath)).toBe(false);
  });

  it("ci.yml publishes images and charts only via v*.*.* tags", () => {
    expect(yaml).toMatch(/tags:\s*\n\s*-\s*["']v\*\.\*\.\*["']/);
    expect(yaml).toMatch(/ghcr\.io/);
    expect(yaml).not.toMatch(/^\s*paths:/m);
    expect(yaml).not.toMatch(/chart-\*\.\*\.\*/);
    expect(yaml).toMatch(/helm push/);
    expect(yaml).toMatch(/assert-release-tag\.sh/);
    expect(yaml).toMatch(/assert-tag-is-default-head\.sh/);
  });

  it("does not enable image push or helm push on pull_request", () => {
    expect(yaml).toMatch(/push:\s*false/);
    expect(yaml).not.toMatch(/^\s+push:\s*true\s*$/m);
    expect(yaml).toMatch(
      /if:\s*github\.ref_type == 'tag' && startsWith\(github\.ref, 'refs\/tags\/v'\)/,
    );
    expect(yaml).toContain("if: steps.meta.outputs.push == 'true'");
  });

  it("keeps tag concurrency from cancelling in-progress runs", () => {
    expect(yaml).toMatch(
      /cancel-in-progress:\s*\$\{\{\s*!startsWith\(github\.ref, 'refs\/tags\/'\)\s*\}\}/,
    );
  });

  it("publishes the chart only after a matching image", () => {
    expect(yaml).toMatch(/chart:[\s\S]*needs:\s*image/);
  });

  it("skips identical artifacts and refuses overwrite", () => {
    expect(yaml).toMatch(/digest/);
    expect(yaml).toMatch(/helm pull/);
    expect(yaml).toMatch(/sha256/);
    expect(yaml).not.toMatch(/--force/);
  });
});
