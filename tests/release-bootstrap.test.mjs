import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("el workflow de publicación usa los scripts de la rama predeterminada", () => {
  const workflow = readFileSync(".github/workflows/publish-release.yml", "utf8");
  assert.match(workflow, /pull_request_review:/);
  assert.match(workflow, /workflow_run:/);
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/);
  assert.match(workflow, /bash \.github\/scripts\/publish-approved-release\.sh "\$number"/);
});

test("el publicador no opera sobre un PR que no sea de release", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "ventabase-bootstrap-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "gh"), `#!/usr/bin/env node
console.log(JSON.stringify({ state: "open", base: { ref: "main" }, head: { ref: "feature/example", repo: { full_name: "owner/repo" } } }));
`, { mode: 0o755 });
  const result = spawnSync("bash", [resolve(".github/scripts/publish-approved-release.sh"), "7"], {
    encoding: "utf8",
    env: { ...process.env, PATH: `${dir}${delimiter}${process.env.PATH}`, GITHUB_REPOSITORY: "owner/repo" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /no es una release interna abierta/);
});
