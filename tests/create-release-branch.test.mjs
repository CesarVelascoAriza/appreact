import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = resolve(".github/scripts/create-release-branch.sh");
const versionScript = resolve(".github/scripts/next-release-version.mjs");
const cleanupScript = resolve(".github/scripts/cleanup-release-branch.sh");

test("crea la rama desde develop y reintenta el PR si su creación falla", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ventabase-branch-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const remote = join(dir, "remote.git");
  const work = join(dir, "work");
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const run = (command, args, cwd = dir, env = process.env) => {
    const result = spawnSync(command, args, { cwd, env, encoding: "utf8" });
    assert.equal(result.status, 0, `${command}: ${result.stderr}`);
    return result.stdout.trim();
  };
  run("git", ["init", "--bare", remote]);
  run("git", ["clone", remote, work]);
  run("git", ["switch", "-c", "main"], work);
  run("git", ["config", "user.name", "Test"], work);
  run("git", ["config", "user.email", "test@example.invalid"], work);
  mkdirSync(join(work, ".github", "scripts"), { recursive: true });
  mkdirSync(join(work, ".github", "workflows"), { recursive: true });
  copyFileSync(versionScript, join(work, ".github", "scripts", "next-release-version.mjs"));
  copyFileSync(cleanupScript, join(work, ".github", "scripts", "cleanup-release-branch.sh"));
  writeFileSync(join(work, ".github", "workflows", "publish-release.yml"), "name: release\n");
  writeFileSync(join(work, "package.json"), JSON.stringify({ name: "test", version: "0.1.0" }));
  writeFileSync(join(work, "package-lock.json"), JSON.stringify({ name: "test", version: "0.1.0", lockfileVersion: 3, packages: { "": { name: "test", version: "0.1.0" } } }));
  run("git", ["add", "."], work);
  run("git", ["commit", "-m", "main"], work);
  run("git", ["tag", "v0.1.0"], work);
  run("git", ["push", "origin", "main", "--tags"], work);
  run("git", ["switch", "-c", "develop"], work);
  writeFileSync(join(work, "feature.txt"), "nuevo cambio");
  run("git", ["add", "feature.txt"], work);
  run("git", ["commit", "-m", "feature"], work);
  run("git", ["push", "origin", "develop"], work);
  const sha = run("git", ["rev-parse", "HEAD"], work);
  const statePath = join(dir, "state.json");
  writeFileSync(statePath, JSON.stringify({ fail: true, prs: 0 }));
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const fs = require("node:fs");
const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "pr" && args[1] === "create") {
  if (state.fail) {
    state.fail = false;
    fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(state));
    console.error("Fallo simulado al crear PR");
    process.exit(1);
  }
  state.prs++;
  fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(state));
} else if (args.some((arg) => arg.includes("/git/ref/heads/develop"))) {
  console.log(process.env.GITHUB_SHA);
} else if (args.includes("--slurp")) {
  console.log("[[]]");
} else {
  console.log("0");
}
`, { mode: 0o755 });
  const env = {
    ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, TEST_STATE: statePath,
    GITHUB_SHA: sha, GITHUB_REPOSITORY: "owner/repo", GITHUB_REPOSITORY_OWNER: "owner",
  };
  const first = spawnSync("bash", [script], { cwd: work, env, encoding: "utf8" });
  assert.equal(first.status, 1, first.stderr);
  const releaseSha = run("git", ["rev-parse", "origin/release/v0.1.1"], work);
  assert.equal(run("git", ["rev-parse", `${releaseSha}^`], work), sha);
  assert.equal(JSON.parse(run("git", ["show", `${releaseSha}:package.json`], work)).version, "0.1.1");
  assert.equal(JSON.parse(run("git", ["show", `${releaseSha}:package-lock.json`], work)).version, "0.1.1");
  run("git", ["switch", "develop"], work);
  const second = spawnSync("bash", [script], { cwd: work, env, encoding: "utf8" });
  assert.equal(second.status, 0, second.stderr);
  assert.equal(run("git", ["rev-parse", "origin/release/v0.1.1"], work), releaseSha);
  assert.equal(JSON.parse(readFileSync(statePath, "utf8")).prs, 1);
  run("git", ["switch", "main"], work);
  run("git", ["merge", "--squash", "release/v0.1.1"], work);
  run("git", ["commit", "-m", "integrar release"], work);
  run("git", ["push", "origin", "main"], work);
  run("git", ["switch", "develop"], work);
  const afterSquash = spawnSync("bash", [script], { cwd: work, env, encoding: "utf8" });
  assert.equal(afterSquash.status, 0, afterSquash.stderr);
  assert.match(afterSquash.stdout, /No hay cambios de develop pendientes/);
  assert.equal(JSON.parse(readFileSync(statePath, "utf8")).prs, 1);
});
