// node --test scripts/check-doc-facts.test.mjs
// Each case builds a throwaway git repo and proves check-doc-facts.mjs fails on a constructed violation.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const SCRIPT = path.join(import.meta.dirname, "check-doc-facts.mjs");

function fixture(extra = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "docfacts-"));
  const files = {
    "Backend/build.gradle": "plugins {\n\tid 'org.springframework.boot' version '4.1.3'\n}\njava { toolchain { languageVersion = JavaLanguageVersion.of(21) } }\n",
    "Backend/gradle/wrapper/gradle-wrapper.properties": "distributionUrl=https\\://services.gradle.org/distributions/gradle-8.14.8-bin.zip\n",
    "Frontend/package-lock.json": JSON.stringify({ packages: { "node_modules/next": { version: "14.2.35" } } }),
    ".github/workflows/ci.yml": 'node-version: "20"\n',
    "README.md": "Java 21 と Node.js 18 以上。Next.js 14.2.35、Spring Boot 4.1.3、Gradle 8.14.8。Java 22 / 24 は使わない。\n",
    "docs/DEVELOPMENT.md": "# dev\n",
    ".cursor/rules/ok.mdc": "---\ndescription: x\nglobs:\nalwaysApply: false\n---\nbody\n",
    ...extra,
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    writeFileSync(path.join(dir, rel), text);
  }
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  return dir;
}
const run = (dir) => spawnSync("node", [SCRIPT, "--root", dir], { encoding: "utf8" });

test("clean fixture passes", () => {
  const r = run(fixture());
  assert.equal(r.status, 0, r.stderr);
});

test("a rule with alwaysApply false and no globs/description is rejected (dead rule)", () => {
  const r = run(fixture({ ".cursor/rules/dead.mdc": "---\ndescription:\nglobs:\nalwaysApply: false\n---\nbody\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[FRONTMATTER\] alwaysApply is not true/);
});

test("a rule without frontmatter is rejected", () => {
  const r = run(fixture({ ".cursor/rules/none.mdc": "just text\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no YAML frontmatter/);
});

test("a relative link that does not resolve from the linking file is rejected (the real project_wide.mdc bug)", () => {
  const bad = run(fixture({ ".cursor/rules/link.mdc": "---\nalwaysApply: true\n---\n[x](../docs/DEVELOPMENT.md)\n" }));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /\[REF\] missing path \.\.\/docs\/DEVELOPMENT\.md/);
  const good = run(fixture({ ".cursor/rules/link.mdc": "---\nalwaysApply: true\n---\n[x](../../docs/DEVELOPMENT.md)\n" }));
  assert.equal(good.status, 0, good.stderr);
});

test("a stale Next.js version is rejected", () => {
  const r = run(fixture({ "README.md": "Next.js 14.2.15 を使う。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\[VERSION\] Next\.js 14\.2\.15 \(package-lock resolves 14\.2\.35\)/);
});

test("Java 22 as a supported version and Spring Boot 3.3.2 are rejected", () => {
  const r = run(fixture({ "README.md": "Java 22 で動く。Spring Boot 3.3.2。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Java 22/);
  assert.match(r.stderr, /Spring Boot 3\.3\.2/);
});

test("Node 16 and Node 22 are outside the supported range", () => {
  const r = run(fixture({ "README.md": "Node.js 16 以上。Node 22 推奨。\n" }));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Node 16/);
  assert.match(r.stderr, /Node 22/);
});
