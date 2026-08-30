import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const chart = resolve(root, "charts/tracker");

const authArgs = [
  "--set",
  "postgresql.auth.password=testpass",
  "--set",
  "app.existingSecret=tracker-app",
  "--set",
  "app.appBaseUrl=https://tracker.example.com",
  "--set",
  "app.oidc.issuer=https://idp.example.com/application/o/tracker/",
  "--set",
  "app.oidc.clientId=tracker",
];

function helmTemplate(extraArgs: string[] = []): string {
  return execFileSync(
    "helm",
    ["template", "test", chart, ...authArgs, ...extraArgs],
    { encoding: "utf8", cwd: root },
  );
}

function helmTemplateExpectFail(extraArgs: string[]): string {
  try {
    helmTemplate(extraArgs);
    throw new Error("expected helm template to fail");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return message;
  }
}

describe("recurring scheduler Helm chart", () => {
  it("renders CronJob with default schedule when enabled with inline secret", () => {
    const out = helmTemplate([
      "--set",
      "recurringScheduler.enabled=true",
      "--set",
      "recurringScheduler.secret.create=true",
      "--set",
      "recurringScheduler.secret.value=test-secret",
    ]);

    expect(out).toContain("kind: CronJob");
    expect(out).toContain("name: test-tracker-recurring-scheduler");
    expect(out).toMatch(/schedule:\s+"0 5 \* \* \*"/);
    expect(out).toContain("concurrencyPolicy: Forbid");
    expect(out).toContain("/api/internal/recurring/run-all");
    expect(out).toContain("name: SCHEDULER_SECRET");
  });

  it("fails when enabled without a secret source", () => {
    const err = helmTemplateExpectFail([
      "--set",
      "recurringScheduler.enabled=true",
    ]);
    expect(err).toMatch(
      /recurringScheduler\.enabled=true requires|recurringScheduler\/existingSecret|recurringScheduler\/secret/,
    );
  });

  it("does not render CronJob when disabled", () => {
    const out = helmTemplate([
      "--set",
      "recurringScheduler.enabled=false",
    ]);
    expect(out).not.toContain("kind: CronJob");
  });
});
