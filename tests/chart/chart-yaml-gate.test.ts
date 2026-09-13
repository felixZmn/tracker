import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const releaseScript = resolve(root, "scripts/assert-release-tag.sh");
const bumpScript = resolve(root, "scripts/assert-chart-yaml-bumped.sh");

function run(
  script: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  cwd = root,
) {
  return spawnSync("bash", [script, ...args], {
    encoding: "utf8",
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      ...env,
    },
  });
}

function writeChartYaml(
  dir: string,
  version: string,
  appVersion: string,
  quoteApp = false,
) {
  mkdirSync(join(dir, "charts/tracker"), { recursive: true });
  const app = quoteApp ? `"${appVersion}"` : appVersion;
  writeFileSync(
    join(dir, "charts/tracker/Chart.yaml"),
    `apiVersion: v2\nname: tracker\nversion: ${version}\nappVersion: ${app}\n`,
  );
}

function git(cwd: string, args: string[]) {
  const result = spawnSync("git", ["-c", "core.hooksPath=/dev/null", ...args], {
    encoding: "utf8",
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_SYSTEM: "/dev/null",
      GIT_AUTHOR_NAME: "test",
      GIT_AUTHOR_EMAIL: "test@example.com",
      GIT_COMMITTER_NAME: "test",
      GIT_COMMITTER_EMAIL: "test@example.com",
    },
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed: ${result.stderr || result.stdout}`,
    );
  }
  return result.stdout.trim();
}

function initRepo(dir: string) {
  git(dir, ["init", "-b", "fixture"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "test"]);
}

describe("assert-release-tag.sh", () => {
  it("prints X.Y.Z when tag matches both Chart.yaml fields", () => {
    const dir = mkdtempSync(join(tmpdir(), "release-tag-ok-"));
    try {
      writeChartYaml(dir, "1.2.3", "1.2.3");
      const result = run(releaseScript, ["v1.2.3"], { TRACKER_ROOT: dir });
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe("1.2.3");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("accepts quoted appVersion", () => {
    const dir = mkdtempSync(join(tmpdir(), "release-tag-quoted-"));
    try {
      writeChartYaml(dir, "4.5.6", "4.5.6", true);
      const result = run(releaseScript, ["v4.5.6"], { TRACKER_ROOT: dir });
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe("4.5.6");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when version matches but appVersion does not", () => {
    const dir = mkdtempSync(join(tmpdir(), "release-tag-app-"));
    try {
      writeChartYaml(dir, "1.2.3", "1.2.2");
      const result = run(releaseScript, ["v1.2.3"], { TRACKER_ROOT: dir });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/appVersion/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when appVersion matches but version does not", () => {
    const dir = mkdtempSync(join(tmpdir(), "release-tag-ver-"));
    try {
      writeChartYaml(dir, "1.2.2", "1.2.3");
      const result = run(releaseScript, ["v1.2.3"], { TRACKER_ROOT: dir });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/version/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("rejects chart-* tags", () => {
    const dir = mkdtempSync(join(tmpdir(), "release-tag-chart-"));
    try {
      writeChartYaml(dir, "1.2.3", "1.2.3");
      const result = run(releaseScript, ["chart-1.2.3"], { TRACKER_ROOT: dir });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/chart-\*/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("assert-chart-yaml-bumped.sh", () => {
  function seedChartRepo(): { dir: string; base: string } {
    const dir = mkdtempSync(join(tmpdir(), "chart-bump-"));
    writeChartYaml(dir, "1.0.0", "1.0.0");
    mkdirSync(join(dir, "charts/tracker/templates"), { recursive: true });
    writeFileSync(
      join(dir, "charts/tracker/templates/deploy.yaml"),
      "kind: Deployment\n",
    );
    writeFileSync(join(dir, "app.ts"), "export {}\n");
    initRepo(dir);
    git(dir, ["add", "."]);
    git(dir, ["commit", "-m", "base"]);
    const base = git(dir, ["rev-parse", "HEAD"]);
    return { dir, base };
  }

  it("fails when a chart template changes without a Chart.yaml bump", () => {
    const { dir, base } = seedChartRepo();
    try {
      writeFileSync(
        join(dir, "charts/tracker/templates/deploy.yaml"),
        "kind: Deployment\n# changed\n",
      );
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "template"]);
      const result = run(bumpScript, [base], { TRACKER_ROOT: dir }, dir);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/not both bumped/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("passes when both Chart.yaml fields are bumped and equal", () => {
    const { dir, base } = seedChartRepo();
    try {
      writeFileSync(
        join(dir, "charts/tracker/templates/deploy.yaml"),
        "kind: Deployment\n# changed\n",
      );
      writeChartYaml(dir, "1.1.0", "1.1.0");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "bump"]);
      const result = run(bumpScript, [base], { TRACKER_ROOT: dir }, dir);
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("passes for app-only changes", () => {
    const { dir, base } = seedChartRepo();
    try {
      writeFileSync(join(dir, "app.ts"), "export const n = 1;\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "app"]);
      const result = run(bumpScript, [base], { TRACKER_ROOT: dir }, dir);
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("passes for Chart.yaml-only changes", () => {
    const { dir, base } = seedChartRepo();
    try {
      writeChartYaml(dir, "1.1.0", "1.1.0");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "chart yaml only"]);
      const result = run(bumpScript, [base], { TRACKER_ROOT: dir }, dir);
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when version is bumped but appVersion is stale", () => {
    const { dir, base } = seedChartRepo();
    try {
      writeFileSync(
        join(dir, "charts/tracker/templates/deploy.yaml"),
        "kind: Deployment\n# changed\n",
      );
      writeChartYaml(dir, "1.1.0", "1.0.0");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "partial bump"]);
      const result = run(bumpScript, [base], { TRACKER_ROOT: dir }, dir);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/appVersion/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
