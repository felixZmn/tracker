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

describe("chart security hardening", () => {
  it("renders pod/container securityContext, tmp volume, and drops SA token", () => {
    const out = helmTemplate();

    expect(out).toContain("automountServiceAccountToken: false");
    expect(out).toContain("runAsNonRoot: true");
    expect(out).toContain("runAsUser: 1001");
    expect(out).toContain("runAsGroup: 1001");
    expect(out).toContain("type: RuntimeDefault");
    expect(out).toContain("allowPrivilegeEscalation: false");
    expect(out).toContain("readOnlyRootFilesystem: true");
    expect(out).toContain("- ALL");
    expect(out).toContain("mountPath: /tmp");
    expect(out).toContain("emptyDir: {}");
    expect(out).toMatch(/memory:\s+256Mi/);
    expect(out).toMatch(/cpu:\s+100m/);
  });

  it("applies securityContext and resources to the CronJob", () => {
    const out = helmTemplate();
    expect(out).toContain("kind: CronJob");
    expect(out).toContain("app.kubernetes.io/component: recurring-scheduler");
    // CronJob template includes the same helpers / resources block
    const cronIdx = out.indexOf("kind: CronJob");
    const cronSlice = out.slice(cronIdx);
    expect(cronSlice).toContain("automountServiceAccountToken: false");
    expect(cronSlice).toContain("readOnlyRootFilesystem: true");
    expect(cronSlice).toContain("mountPath: /tmp");
    expect(cronSlice).toMatch(/memory:\s+256Mi/);
  });

  it("does not render the app NetworkPolicy by default", () => {
    const out = helmTemplate();
    // Bitnami postgresql subchart may still emit its own NetworkPolicy.
    expect(out).not.toContain("Source: tracker/templates/networkpolicy.yaml");
  });

  it("renders NetworkPolicy when enabled with gateway peers", () => {
    const out = helmTemplate([
      "--set",
      "networkPolicy.enabled=true",
      "--set",
      "networkPolicy.ingress[0].from[0].namespaceSelector.matchLabels.kubernetes\\.io/metadata\\.name=envoy",
      "--set",
      "networkPolicy.ingress[0].ports[0].protocol=TCP",
      "--set",
      "networkPolicy.ingress[0].ports[0].port=3000",
    ]);

    expect(out).toContain("Source: tracker/templates/networkpolicy.yaml");
    expect(out).toContain("name: test-tracker");
    expect(out).toContain("app.kubernetes.io/component: recurring-scheduler");
    expect(out).toContain("envoy");
    expect(out).toMatch(/port:\s+3000/);
  });
});
