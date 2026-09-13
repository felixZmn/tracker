import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const script = resolve(root, "scripts/assert-tag-is-default-head.sh");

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

function run(cwd: string, env: NodeJS.ProcessEnv) {
  return spawnSync("bash", [script], {
    encoding: "utf8",
    cwd,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      ...env,
    },
  });
}

describe("assert-tag-is-default-head.sh", () => {
  it("passes when GITHUB_SHA is origin/main tip", () => {
    const dir = mkdtempSync(join(tmpdir(), "tag-tip-ok-"));
    try {
      initRepo(dir);
      writeFileSync(join(dir, "f"), "a\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "a"]);
      const sha = git(dir, ["rev-parse", "HEAD"]);
      git(dir, ["update-ref", "refs/remotes/origin/main", sha]);
      const result = run(dir, { GITHUB_SHA: sha, GITHUB_RUN_ATTEMPT: "1" });
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("fails when GITHUB_SHA is not the tip", () => {
    const dir = mkdtempSync(join(tmpdir(), "tag-tip-bad-"));
    try {
      initRepo(dir);
      writeFileSync(join(dir, "f"), "a\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "a"]);
      const base = git(dir, ["rev-parse", "HEAD"]);
      writeFileSync(join(dir, "f"), "b\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "b"]);
      const head = git(dir, ["rev-parse", "HEAD"]);
      git(dir, ["update-ref", "refs/remotes/origin/main", head]);
      const result = run(dir, { GITHUB_SHA: base, GITHUB_RUN_ATTEMPT: "1" });
      expect(result.status).not.toBe(0);
      expect(result.stderr).toMatch(/not the default-branch tip/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("skips the compare when GITHUB_RUN_ATTEMPT is 2", () => {
    const dir = mkdtempSync(join(tmpdir(), "tag-tip-retry-"));
    try {
      initRepo(dir);
      writeFileSync(join(dir, "f"), "a\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "a"]);
      const base = git(dir, ["rev-parse", "HEAD"]);
      writeFileSync(join(dir, "f"), "b\n");
      git(dir, ["add", "."]);
      git(dir, ["commit", "-m", "b"]);
      const head = git(dir, ["rev-parse", "HEAD"]);
      git(dir, ["update-ref", "refs/remotes/origin/main", head]);
      const result = run(dir, { GITHUB_SHA: base, GITHUB_RUN_ATTEMPT: "2" });
      expect(result.status).toBe(0);
      expect(result.stdout).toMatch(/retry: skipping/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
