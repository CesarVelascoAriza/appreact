import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { nextReleaseVersion } from "../.github/scripts/next-release-version.mjs";

const syncScript = resolve(".github/scripts/sync-production-release.sh");
const cleanupScript = resolve(".github/scripts/cleanup-release-branch.sh");

test("solo inicia producción tras CI exitoso de un push a main", () => {
  const workflow = readFileSync(".github/workflows/publish-release.yml", "utf8");
  assert.match(workflow, /workflow_run:/);
  assert.match(workflow, /workflow_run\.event == 'push'/);
  assert.match(workflow, /workflow_run\.head_branch == 'main'/);
  assert.match(workflow, /workflow_run\.conclusion == 'success'/);
  assert.doesNotMatch(workflow, /pull_request_review:/);
});

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "ventabase-production-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const remote = join(dir, "remote.git");
  const work = join(dir, "work");
  const bin = join(dir, "bin");
  mkdirSync(bin);
  const run = (command, args, cwd = dir) => {
    const result = spawnSync(command, args, { cwd, encoding: "utf8" });
    assert.equal(result.status, 0, `${command}: ${result.stderr}`);
    return result.stdout.trim();
  };
  run("git", ["init", "--bare", remote]);
  run("git", ["clone", remote, work]);
  run("git", ["switch", "-c", "main"], work);
  run("git", ["config", "user.name", "Test"], work);
  run("git", ["config", "user.email", "test@example.invalid"], work);
  writeFileSync(join(work, "package.json"), '{"version":"0.1.0"}');
  run("git", ["add", "."], work);
  run("git", ["commit", "-m", "base"], work);
  run("git", ["push", "origin", "main"], work);
  run("git", ["switch", "-c", "develop"], work);
  run("git", ["push", "origin", "develop"], work);
  run("git", ["switch", "-c", "release/v0.1.1"], work);
  writeFileSync(join(work, "package.json"), '{"version":"0.1.1"}');
  run("git", ["commit", "-am", "release"], work);
  const head = run("git", ["rev-parse", "HEAD"], work);
  run("git", ["push", "origin", "release/v0.1.1"], work);
  run("git", ["switch", "main"], work);
  run("git", ["merge", "--no-ff", "release/v0.1.1", "-m", "integrar release"], work);
  const sha = run("git", ["rev-parse", "HEAD"], work);
  run("git", ["push", "origin", "main"], work);
  const statePath = join(dir, "state.json");
  const pr = { number: 7, merged_at: "2026-01-02", merge_commit_sha: sha,
    base: { ref: "main" }, head: { ref: "release/v0.1.1", sha: head, repo: { full_name: "owner/repo" } } };
  writeFileSync(statePath, JSON.stringify({ prs: [pr], open: [], dispatches: 0 }));
  writeFileSync(join(bin, "gh"), `#!/usr/bin/env node
const fs = require("node:fs");
const state = JSON.parse(fs.readFileSync(process.env.TEST_STATE, "utf8"));
const args = process.argv.slice(2);
if (args[0] === "workflow" && args[1] === "run") {
  state.dispatches++;
  fs.writeFileSync(process.env.TEST_STATE, JSON.stringify(state));
} else if (args.includes("state=open")) {
  console.log(JSON.stringify([state.open]));
} else if (args[0] === "api") {
  console.log(JSON.stringify([state.prs]));
} else {
  process.exit(1);
}
`, { mode: 0o755 });
  const env = { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}`, TEST_STATE: statePath,
    GITHUB_REPOSITORY: "owner/repo", GITHUB_REPOSITORY_OWNER: "owner", MAIN_SHA: sha };
  return {
    work, sha, head, run,
    state: () => JSON.parse(readFileSync(statePath, "utf8")),
    setState: (value) => writeFileSync(statePath, JSON.stringify(value)),
    sync: () => spawnSync("bash", [syncScript], { cwd: work, env, encoding: "utf8" }),
    cleanup: (branch) => spawnSync("bash", [cleanupScript, branch], { cwd: work, env, encoding: "utf8" }),
  };
}

test("calcula la siguiente versión patch estable", () => {
  assert.equal(nextReleaseVersion("0.1.0", "0.1.1", ["v0.1.3", "v0.2.0-rc.1"]), "0.1.4");
  assert.throws(() => nextReleaseVersion("invalid", "0.1.0", []), /Versión estable inválida/);
});

test("marca el merge validado y sincroniza develop de forma idempotente", (t) => {
  const f = fixture(t);
  const result = f.sync();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(f.run("git", ["rev-parse", "refs/tags/v0.1.1"], f.work), f.sha);
  assert.equal(f.run("git", ["rev-parse", "origin/develop"], f.work), f.sha);
  assert.equal(f.state().dispatches, 1);
  assert.equal(f.sync().status, 0);
  assert.equal(f.state().dispatches, 2);
});

test("ignora merges que no son release y no sobrescribe tags", (t) => {
  const f = fixture(t);
  const state = f.state();
  state.prs[0].head.ref = "feature/example";
  f.setState(state);
  assert.equal(f.sync().status, 0);
  assert.equal(f.state().dispatches, 0);
  f.run("git", ["tag", "v0.1.1", `${f.sha}^`], f.work);
  state.prs[0].head.ref = "release/v0.1.1";
  f.setState(state);
  const result = f.sync();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /ya apunta a otro commit/);
  assert.equal(f.state().dispatches, 0);
});

test("conserva cambios nuevos de develop al sincronizar", (t) => {
  const f = fixture(t);
  f.run("git", ["switch", "develop"], f.work);
  writeFileSync(join(f.work, "feature.txt"), "nuevo trabajo");
  f.run("git", ["add", "feature.txt"], f.work);
  f.run("git", ["commit", "-m", "feature"], f.work);
  const feature = f.run("git", ["rev-parse", "HEAD"], f.work);
  f.run("git", ["push", "origin", "develop"], f.work);
  const result = f.sync();
  assert.equal(result.status, 0, result.stderr);
  f.run("git", ["merge-base", "--is-ancestor", feature, "origin/develop"], f.work);
  f.run("git", ["merge-base", "--is-ancestor", f.sha, "origin/develop"], f.work);
});

test("no sobrescribe develop ante conflictos y permite reintentar", (t) => {
  const f = fixture(t);
  f.run("git", ["switch", "develop"], f.work);
  writeFileSync(join(f.work, "package.json"), '{"version":"2.0.0"}');
  f.run("git", ["commit", "-am", "version incompatible"], f.work);
  const develop = f.run("git", ["rev-parse", "HEAD"], f.work);
  f.run("git", ["push", "origin", "develop"], f.work);
  const result = f.sync();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /resuelve los conflictos/);
  assert.equal(f.run("git", ["rev-parse", "origin/develop"], f.work), develop);
  assert.equal(f.state().dispatches, 0);
  assert.equal(f.run("git", ["rev-parse", "refs/tags/v0.1.1"], f.work), f.sha);
});

test("elimina únicamente la rama anterior integrada sin cambios posteriores", (t) => {
  const f = fixture(t);
  assert.equal(f.cleanup("release/v0.1.2").status, 0);
  assert.equal(f.run("git", ["ls-remote", "--heads", "origin", "release/v0.1.1"], f.work), "");
  assert.equal(f.cleanup("release/v0.1.2").status, 0);
});

test("conserva una rama anterior modificada o con PR abierto", (t) => {
  const f = fixture(t);
  const state = f.state();
  state.open = [{ number: 8 }];
  f.setState(state);
  assert.notEqual(f.cleanup("release/v0.1.2").status, 0);
  state.open = [];
  state.prs[0].head.sha = f.sha;
  f.setState(state);
  assert.notEqual(f.cleanup("release/v0.1.2").status, 0);
  assert.match(f.run("git", ["ls-remote", "--heads", "origin", "release/v0.1.1"], f.work), new RegExp(f.head));
});

test("no elimina una release más reciente que la rama nueva", (t) => {
  const f = fixture(t);
  const result = f.cleanup("release/v0.1.0");
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /no es anterior/);
  assert.match(f.run("git", ["ls-remote", "--heads", "origin", "release/v0.1.1"], f.work), new RegExp(f.head));
});
