import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(__dirname, "../..");
const script = resolve(root, "scripts/compute-next-version.sh");

const dirs: string[] = [];

afterEach(() => {
  while (dirs.length > 0) {
    const dir = dirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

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
    } as unknown as NodeJS.ProcessEnv,
  });
  if (result.status !== 0) {
    throw new Error(
      `git ${args.join(" ")} failed: ${result.stderr || result.stdout}`,
    );
  }
  return result.stdout.trim();
}

function initRepo() {
  const dir = mkdtempSync(join(tmpdir(), "compute-ver-"));
  dirs.push(dir);
  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "test"]);
  return dir;
}

function commitFile(
  dir: string,
  path: string,
  content: string,
  message: string,
) {
  const full = join(dir, path);
  mkdirSync(resolve(full, ".."), { recursive: true });
  writeFileSync(full, content);
  git(dir, ["add", path]);
  git(dir, ["commit", "-m", message]);
}

function run(
  dir: string,
  env: Record<string, string> = {},
): { status: number | null; stdout: string; stderr: string } {
  const result = spawnSync("bash", [script], {
    encoding: "utf8",
    cwd: dir,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TRACKER_ROOT: dir,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function parse(stdout: string) {
  const out: Record<string, string> = {};
  for (const line of stdout.trim().split("\n")) {
    const i = line.indexOf("=");
    if (i < 0) continue;
    out[line.slice(0, i)] = line.slice(i + 1);
  }
  return out;
}

describe("compute-next-version.sh", () => {
  it("bumps minor for feat commits", () => {
    const dir = initRepo();
    commitFile(dir, "app/page.tsx", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(dir, "app/page.tsx", "b", "feat (household): add spend card");

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.3.0",
      bump: "minor",
    });
  });

  it("bumps patch for fix commits", () => {
    const dir = initRepo();
    commitFile(dir, "src/lib.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(dir, "src/lib.ts", "b", "fix (ui): sanitize titles");

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.2.1",
      bump: "patch",
    });
  });

  it("bumps major for breaking change marker", () => {
    const dir = initRepo();
    commitFile(dir, "src/api.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(dir, "src/api.ts", "b", "feat (api)!: drop legacy endpoint");

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "2.0.0",
      bump: "major",
    });
  });

  it("treats Renovate free-form commits as patch when shipping paths change", () => {
    const dir = initRepo();
    commitFile(dir, "package.json", '{"v":1}\n', "chore: initial");
    git(dir, ["tag", "v1.2.9"]);
    commitFile(
      dir,
      "package.json",
      '{"v":2}\n',
      "Update dependency next to v16.4.5 [SECURITY]",
    );
    commitFile(
      dir,
      "pnpm-lock.yaml",
      "lock: 2\n",
      "Update dependency next to v16.4.5",
    );

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.2.10",
      bump: "patch",
    });
  });

  it("treats Renovate chart dependency bumps as patch", () => {
    const dir = initRepo();
    commitFile(
      dir,
      "charts/tracker/Chart.yaml",
      "version: 0.0.0-dev\ndependencies: []\n",
      "chore: initial",
    );
    git(dir, ["tag", "v1.2.9"]);
    commitFile(
      dir,
      "charts/tracker/Chart.yaml",
      "version: 0.0.0-dev\ndependencies:\n  - name: postgresql\n    version: 18.11.0\n",
      "Update helm chart dependency postgresql to v18.11.0",
    );

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.2.10",
      bump: "patch",
    });
  });

  it("skips release when only docs and specs change", () => {
    const dir = initRepo();
    commitFile(dir, "src/a.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(dir, "README.md", "# docs\n", "docs: update readme");
    commitFile(dir, "specs/021/spec.md", "spec\n", "docs: add spec");

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "false",
      version: "",
      bump: "none",
    });
  });

  it("skips release when only .github paths change", () => {
    const dir = initRepo();
    commitFile(dir, "src/a.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(
      dir,
      ".github/workflows/ci.yml",
      "name: CI\n",
      "Update actions/checkout",
    );

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout).release).toBe("false");
  });

  it("skips a commit marked [skip release]", () => {
    const dir = initRepo();
    commitFile(dir, "src/a.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(
      dir,
      "src/a.ts",
      "b",
      "fix: experimental tweak [skip release]",
    );

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout).release).toBe("false");
  });

  it("reuses an existing vX.Y.Z tag on HEAD", () => {
    const dir = initRepo();
    commitFile(dir, "src/a.ts", "a", "chore: initial");
    git(dir, ["tag", "v1.2.0"]);
    commitFile(dir, "src/a.ts", "b", "feat: something");
    git(dir, ["tag", "v1.3.0"]);

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.3.0",
      bump: "none",
    });
  });

  it("honors FORCE_BUMP=patch", () => {
    const dir = initRepo();
    commitFile(dir, "README.md", "a\n", "docs: initial");
    git(dir, ["tag", "v1.0.0"]);
    commitFile(dir, "README.md", "b\n", "docs: more");

    const result = run(dir, { FORCE_BUMP: "patch" });
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "1.0.1",
      bump: "patch",
    });
  });

  it("picks the highest bump across multiple commits", () => {
    const dir = initRepo();
    commitFile(dir, "src/a.ts", "a", "chore: initial");
    git(dir, ["tag", "v2.0.0"]);
    commitFile(dir, "src/a.ts", "b", "fix: bug");
    commitFile(dir, "src/a.ts", "c", "feat: feature");
    commitFile(dir, "src/a.ts", "d", "fix: another");

    const result = run(dir);
    expect(result.status).toBe(0);
    expect(parse(result.stdout)).toEqual({
      release: "true",
      version: "2.1.0",
      bump: "minor",
    });
  });
});
