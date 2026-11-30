import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { nextReleaseVersion } from "../.github/scripts/next-release-version.mjs";

const script = resolve(".github/scripts/publish-approved-release.sh");
const marker = "<!-- ventabase-automatic-release -->";
const head = "1111111111111111111111111111111111111111";
const merge = "2222222222222222222222222222222222222222";

function fixture(t, changes = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ventabase-publish-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const statePath = join(dir, "state.json");
  const old = {
    id: 1, tag_name: "v0.1.0", draft: false, published_at: "2026-01-01T00:00:00Z",
    author: { login: "github-actions[bot]" }, body: marker,
  };
  writeFileSync(statePath, JSON.stringify({
    pr: { state: "open", base: { ref: "main" }, head: { ref: "release/v0.1.1", sha: head, repo: { full_name: "owner/repo" } }, merge_commit_sha: merge },
    reviews: [{ user: { login: "reviewer" }, state: "APPROVED", commit_id: head, submitted_at: "2026-01-02T00:00:00Z" }],
    checks: [{ name: "Lint, pruebas y compilación", status: "completed", conclusion: "success", app: { slug: "github-actions" } }],
    releases: [old], refs: [{ ref: "refs/tags/v0.1.0", object: { type: "commit", sha: "old" } }],
    operations: [], ...changes,
  }));
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node
const fs = require("node:fs");
const path = process.env.TEST_STATE;
const state = JSON.parse(fs.readFileSync(path, "utf8"));
const args = process.argv.slice(2);
const endpoint = args.find((arg) => arg.startsWith("repos/")) || "";
const save = () => fs.writeFileSync(path, JSON.stringify(state));
if (args[0] === "release" && args[1] === "create") {
  state.operations.push("release:" + args[2]);
  state.releases.push({ id: 2, tag_name: args[2], draft: false, published_at: "2026-01-03T00:00:00Z", author: { login: "github-actions[bot]" }, body: ${JSON.stringify(marker)} });
  save();
} else if (args.includes("POST")) {
  const ref = args.find((arg) => arg.startsWith("ref=")).slice(4);
  const sha = args.find((arg) => arg.startsWith("sha=")).slice(4);
  state.operations.push("tag:" + ref);
  state.refs.push({ ref, object: { type: "commit", sha } });
  save();
} else if (args.includes("DELETE")) {
  state.operations.push("delete:" + endpoint);
  const match = endpoint.match(/\\/releases\\/(\\d+)$/);
  if (match) state.releases = state.releases.filter((item) => item.id !== Number(match[1]));
  else state.refs = state.refs.filter((item) => !endpoint.endsWith(item.ref.slice(4)));
  save();
} else if (endpoint.endsWith("/pulls/7")) {
  state.prReads = (state.prReads || 0) + 1;
  if (state.changeOnRecheck && state.prReads > 1) state.pr.head.sha = "changed";
  save();
  console.log(JSON.stringify(state.pr));
} else if (endpoint.includes("/reviews?")) {
  console.log(JSON.stringify([state.reviews]));
} else if (endpoint.includes("/check-runs?")) {
  console.log(JSON.stringify([{ check_runs: state.checks }]));
} else if (endpoint.includes("/contents/package.json?")) {
  console.log(Buffer.from(JSON.stringify({ version: "0.1.1" })).toString("base64"));
} else if (endpoint.includes("/matching-refs/tags/")) {
  const prefix = endpoint.split("/matching-refs/tags/")[1];
  console.log(JSON.stringify(state.refs.filter((item) => item.ref.startsWith("refs/tags/" + prefix))));
} else if (endpoint.endsWith("/releases?per_page=100")) {
  console.log(JSON.stringify([state.releases]));
} else if (endpoint.includes("/releases/tags/")) {
  console.log(state.releases.find((item) => endpoint.endsWith("/" + item.tag_name)).id);
} else if (endpoint.match(/\\/releases\\/\\d+$/)) {
  console.log(JSON.stringify(state.releases.find((item) => endpoint.endsWith("/" + item.id))));
} else {
  console.error("Endpoint inesperado:", endpoint);
  process.exit(1);
}
`, { mode: 0o755 });
  return {
    run() {
      return spawnSync("bash", [script, "7"], {
        encoding: "utf8",
        env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, TEST_STATE: statePath, GITHUB_REPOSITORY: "owner/repo" },
      });
    },
    state() {
      return JSON.parse(readFileSync(statePath, "utf8"));
    },
  };
}

test("incrementa patch desde la versión más reciente de develop, main o tags", () => {
  assert.equal(nextReleaseVersion("0.1.0", "0.1.1", ["v0.1.3", "v0.2.0-rc.1"]), "0.1.4");
  assert.equal(nextReleaseVersion("1.2.0", "1.1.9", []), "1.2.1");
  assert.throws(() => nextReleaseVersion("invalid", "0.1.0", []), /Versión estable inválida/);
});

test("publica el commit aprobado con CI exitoso y elimina el release automático anterior", (t) => {
  const f = fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(f.state().releases.map(({ tag_name }) => tag_name), ["v0.1.1"]);
  assert.deepEqual(f.state().refs.map(({ ref }) => ref), ["refs/tags/v0.1.1"]);
  assert.equal(f.run().status, 0);
  assert.equal(f.state().operations.filter((op) => op === "release:v0.1.1").length, 1);
});

test("no publica si falta aprobación vigente o si el check falló", (t) => {
  const stale = fixture(t, { reviews: [{ user: { login: "reviewer" }, state: "APPROVED", commit_id: "old", submitted_at: "2026-01-02T00:00:00Z" }] });
  assert.equal(stale.run().status, 0);
  assert.deepEqual(stale.state().operations, []);
  const failed = fixture(t, { checks: [{ name: "Lint, pruebas y compilación", status: "completed", conclusion: "failure", app: { slug: "github-actions" } }] });
  assert.equal(failed.run().status, 0);
  assert.deepEqual(failed.state().operations, []);
  const requested = fixture(t, { reviews: [
    { user: { login: "reviewer" }, state: "APPROVED", commit_id: head, submitted_at: "2026-01-02T00:00:00Z" },
    { user: { login: "other" }, state: "CHANGES_REQUESTED", commit_id: head, submitted_at: "2026-01-03T00:00:00Z" },
  ] });
  assert.equal(requested.run().status, 0);
  assert.deepEqual(requested.state().operations, []);
});

test("no sobrescribe un tag existente que apunta a otro commit", (t) => {
  const f = fixture(t, { refs: [{ ref: "refs/tags/v0.1.1", object: { type: "commit", sha: "otro" } }] });
  assert.equal(f.run().status, 1);
  assert.deepEqual(f.state().operations, []);
});

test("no publica si el PR cambia mientras se comprueba", (t) => {
  const f = fixture(t, { changeOnRecheck: true });
  assert.equal(f.run().status, 0);
  assert.deepEqual(f.state().operations, []);
});
