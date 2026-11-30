import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

const script = resolve(".github/scripts/cleanup-releases.sh");
const marker = "<!-- ventabase-automatic-release -->";

function release(id, automatic = true) {
  return {
    id,
    tag_name: `v1.0.${id}`,
    draft: false,
    published_at: `2026-01-${String(id).padStart(2, "0")}T00:00:00Z`,
    author: { login: automatic ? "github-actions[bot]" : "user" },
    body: automatic ? marker : "Publicación manual",
  };
}

function fixture(t, releases, extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ventabase-release-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const statePath = join(dir, "state.json");
  writeFileSync(statePath, JSON.stringify({
    releases,
    tags: releases.map(({ tag_name }) => tag_name),
    calls: [],
    ...extra,
  }));
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node
const fs = require("node:fs");
const statePath = process.env.TEST_STATE;
const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
const args = process.argv.slice(2);
const endpoint = args.find((arg) => arg.startsWith("repos/"));
const save = () => fs.writeFileSync(statePath, JSON.stringify(state));
const match = endpoint.match(/\\/releases\\/(\\d+)$/);
if (args.includes("DELETE")) {
  state.calls.push(endpoint);
  if (match && state.failReleaseDelete) {
    state.failReleaseDelete = false;
    save();
    console.error("Fallo simulado al eliminar release");
    process.exit(1);
  }
  if (match) state.releases = state.releases.filter((item) => item.id !== Number(match[1]));
  else state.tags = state.tags.filter((tag) => !endpoint.endsWith("/tags/" + tag));
  save();
} else if (match) {
  const item = state.releases.find((item) => item.id === Number(match[1]));
  if (!item) process.exit(1);
  console.log(JSON.stringify(item));
} else if (endpoint.includes("matching-refs/tags/")) {
  const prefix = endpoint.split("matching-refs/tags/")[1];
  console.log(JSON.stringify(state.tags.filter((tag) => tag.startsWith(prefix)).map((tag) => ({ ref: "refs/tags/" + tag }))));
} else {
  console.log(JSON.stringify([state.releases]));
}
`, { mode: 0o755 });

  return {
    run(id) {
      return spawnSync("bash", [script, String(id)], {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${dir}${delimiter}${process.env.PATH}`,
          TEST_STATE: statePath,
          GITHUB_REPOSITORY: "owner/repo",
        },
      });
    },
    state() {
      return JSON.parse(readFileSync(statePath, "utf8"));
    },
  };
}

test("un release manual elimina solo el anterior automático y conserva los manuales", (t) => {
  const f = fixture(t, [release(1, false), release(2), release(3, false)]);
  assert.equal(f.run(3).status, 0);
  assert.deepEqual(f.state().releases.map(({ id }) => id), [1, 3]);
  assert.deepEqual(f.state().tags, ["v1.0.1", "v1.0.3"]);
  assert.equal(f.run(3).status, 0);
  assert.equal(f.state().calls.length, 2);
});

test("el primer release y un evento anterior no eliminan versiones más recientes", (t) => {
  const f = fixture(t, [release(1, false), release(2)]);
  assert.equal(f.run(1).status, 0);
  assert.deepEqual(f.state().tags, ["v1.0.1", "v1.0.2"]);
  assert.deepEqual(f.state().calls, []);
});

test("rechaza varios candidatos anteriores sin eliminar ninguno", (t) => {
  const f = fixture(t, [release(1), release(2), release(3)]);
  assert.equal(f.run(3).status, 1);
  assert.deepEqual(f.state().calls, []);
});

test("reintenta la eliminación si falla después de borrar el tag", (t) => {
  const f = fixture(t, [release(1), release(2)], { failReleaseDelete: true });
  assert.equal(f.run(2).status, 1);
  assert.deepEqual(f.state().tags, ["v1.0.2"]);
  assert.equal(f.run(2).status, 0);
  assert.deepEqual(f.state().releases.map(({ id }) => id), [2]);
});
