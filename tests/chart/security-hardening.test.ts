import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const values = readFileSync(resolve(root, "charts/tracker/values.yaml"), "utf8");
const service = readFileSync(
  resolve(root, "charts/tracker/templates/service.yaml"),
  "utf8",
);
const deployment = readFileSync(
  resolve(root, "charts/tracker/templates/deployment.yaml"),
  "utf8",
);
const cronjob = readFileSync(
  resolve(root, "charts/tracker/templates/cronjob-recurring.yaml"),
  "utf8",
);
const netpol = readFileSync(
  resolve(root, "charts/tracker/templates/networkpolicy.yaml"),
  "utf8",
);
const entrypoint = readFileSync(resolve(root, "scripts/docker-entrypoint.sh"), "utf8");
const renovate = JSON.parse(
  readFileSync(resolve(root, "renovate.json"), "utf8"),
) as { extends?: string[]; packageRules?: Array<{ minimumReleaseAge?: string | null }> };

describe("security hardening chart/ci policy", () => {
  it("enables networkPolicy by default and pins postgres away from latest", () => {
    expect(values).toMatch(/networkPolicy:\s*\n\s*enabled:\s*true/);
    expect(values).toMatch(/tag:\s*"18\./);
    expect(values).not.toMatch(/tag:\s*["']?latest["']?/);
  });

  it("Service selects web pods only; CronJob uses recurring-scheduler component", () => {
    expect(service).toContain("app.kubernetes.io/component: web");
    expect(deployment).toContain("app.kubernetes.io/component: web");
    expect(cronjob).toContain("app.kubernetes.io/component: recurring-scheduler");
    expect(cronjob).toContain("activeDeadlineSeconds");
  });

  it("NetworkPolicy targets web component", () => {
    expect(netpol).toContain("app.kubernetes.io/component: web");
  });

  it("entrypoint rejects hostile schema names and requires AUTH_URL in production", () => {
    expect(entrypoint).toMatch(/must match \[A-Za-z0-9_\]\+/);
    expect(entrypoint).toMatch(/error: AUTH_URL is unset/);
  });

  it("Renovate pins action digests and enforces release age", () => {
    expect(renovate.extends ?? []).toEqual(
      expect.arrayContaining(["helpers:pinGitHubActionDigests"]),
    );
    const ages = (renovate.packageRules ?? [])
      .map((r) => r.minimumReleaseAge)
      .filter((a) => a != null);
    expect(ages).toContain("3 days");
  });
});
