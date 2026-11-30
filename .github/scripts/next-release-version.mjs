import { pathToFileURL } from "node:url";

function parseVersion(value) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(value);
  if (!match) return null;
  const parts = match.slice(1).map(Number);
  return parts.every(Number.isSafeInteger) ? parts : null;
}

export function nextReleaseVersion(develop, main, tags) {
  const versions = [develop, main].map((version) => {
    const parsed = parseVersion(version);
    if (!parsed) throw new Error(`Versión estable inválida en package.json: ${version}`);
    return parsed;
  });
  for (const tag of tags) {
    if (!tag.startsWith("v")) continue;
    const parsed = parseVersion(tag.slice(1));
    if (parsed) versions.push(parsed);
  }
  versions.sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2]);
  const [major, minor, patch] = versions[0];
  if (!Number.isSafeInteger(patch + 1)) throw new Error("No se puede incrementar la versión patch.");
  return `${major}.${minor}.${patch + 1}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , develop, main, ...tags] = process.argv;
  console.log(nextReleaseVersion(develop, main, tags));
}
