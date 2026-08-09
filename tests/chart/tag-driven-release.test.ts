import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const ciPath = resolve(root, ".github/workflows/ci.yml");
const chartReleasePath = resolve(root, ".github/workflows/chart-release.yml");
const legacyReleasePath = resolve(root, ".github/workflows/release.yml");

describe("tag-driven releases", () => {
  it("has no auto-on-main release.yml", () => {
    expect(existsSync(legacyReleasePath)).toBe(false);
  });

  it("ci.yml publishes images only via v*.*.* tags", () => {
    const yaml = readFileSync(ciPath, "utf8");

    expect(yaml).toMatch(/tags:\s*\n\s*-\s*["']v\*\.\*\.\*["']/);
    expect(yaml).toMatch(/ghcr\.io/);
    // Branch pushes must not use path-filtered auto-publish
    expect(yaml).not.toMatch(/^\s*paths:/m);
    // Chart tags are not handled here
    expect(yaml).not.toMatch(/chart-\*\.\*\.\*/);
  });

  it("chart-release.yml triggers only on chart-*.*.* and asserts Chart.yaml version", () => {
    const yaml = readFileSync(chartReleasePath, "utf8");

    expect(yaml).toMatch(/tags:\s*\n\s*-\s*["']chart-\*\.\*\.\*["']/);
    expect(yaml).toMatch(/assert-chart-tag-version\.sh/);
    expect(yaml).toMatch(/helm push/);
    // Never on branches
    expect(yaml).not.toMatch(/branches:/);
  });
});
