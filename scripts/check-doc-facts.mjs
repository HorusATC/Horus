#!/usr/bin/env node
// Documentation fact lint for agent-facing and README text. No dependencies.
//   node scripts/check-doc-facts.mjs [--root <dir>]
// Checks (exit 1 on any finding):
//   FRONTMATTER  every *.mdc has alwaysApply: true, or non-empty globs, or non-empty description
//   REF          backticked / linked repo paths exist (relative links resolve from the linking file)
//   VERSION      Java / Spring Boot / Gradle / Next.js / Node versions equal their source of truth
//   FEATURE      .cursor/skills/*/features/*.md: listed code/tests/spec/drive paths exist, headings are fixed, every
//                Sub-features id is asserted in the drive script, the index links every file, every Frontend page is claimed
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const rootArg = process.argv.indexOf("--root");
const ROOT = path.resolve(rootArg >= 0 ? process.argv[rootArg + 1] : path.join(import.meta.dirname, ".."));

const tracked = execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
const trackedSet = new Set(tracked);
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

const DOC_FILES = tracked.filter(
  (f) =>
    f === "AGENTS.md" ||
    /(^|\/)\.cursor\/rules\/[^/]+\.mdc$/.test(f) ||
    /^\.cursor\/skills\/[^/]+\/(SKILL\.md|features\/[^/]+\.md)$/.test(f) ||
    f === "docs/DEVELOPMENT.md" ||
    f === ".github/PULL_REQUEST_TEMPLATE.md" ||
    /^(Backend\/|Frontend\/)?README\.md$/.test(f)
);

const findings = [];
const add = (file, line, rule, msg) => findings.push(`${file}${line ? ":" + line : ""}: [${rule}] ${msg}`);

// ---- FRONTMATTER -------------------------------------------------------------------------
export function frontmatterProblem(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return "no YAML frontmatter";
  const fm = m[1];
  if (/^alwaysApply:\s*true\s*$/m.test(fm)) return null;
  const globs = fm.match(/^globs:[ \t]*(.*)$/m);
  const hasGlobs = (globs && globs[1].trim() !== "") || /^globs:\s*\n\s+- \S/m.test(fm);
  const desc = fm.match(/^description:[ \t]*(.*)$/m);
  const hasDesc = desc && desc[1].trim() !== "";
  return hasGlobs || hasDesc ? null : "alwaysApply is not true and neither globs nor description is set (rule can only be @-mentioned: dead)";
}
for (const f of DOC_FILES.filter((f) => f.endsWith(".mdc"))) {
  const problem = frontmatterProblem(read(f));
  if (problem) add(f, 0, "FRONTMATTER", problem);
}

// ---- REF ---------------------------------------------------------------------------------
const SKIP_PREFIX = /^(https?:|mailto:|\/|--|-|\$|@|#)/;
const PLACEHOLDER = /[*<>{}()=,;|[\]…]|\.\.\.|YYYY|xxxx/i;
const classNames = new Set(tracked.filter((t) => /\.(java|ts|tsx)$/.test(t)).map((t) => path.basename(t).replace(/\.[^.]+$/, "")));
let sourceText = null;
const sources = () => (sourceText ??= tracked.filter((t) => /\.(java|ts|tsx)$/.test(t) && !t.startsWith("spec/")).map(read).join("\n"));
export function resolves(tok, docFile) {
  const bare = tok.startsWith("./") ? tok.slice(2) : tok;
  const candidates = [bare, path.posix.normalize(path.posix.join(path.posix.dirname(docFile), tok)), "Backend/" + bare, "Frontend/" + bare];
  return candidates.some((c) => trackedSet.has(c) || tracked.some((t) => t.startsWith(c.replace(/\/$/, "") + "/") || t.endsWith("/" + c)));
}
for (const f of DOC_FILES) {
  const lines = read(f).split("\n");
  let fence = false;
  lines.forEach((line, i) => {
    if (line.startsWith("```")) fence = !fence;
    if (fence) return;
    for (const m of line.matchAll(/`([^`\s]+)`|\]\(([^)#\s]+)\)/g)) {
      const tok = m[1] ?? m[2];
      if (SKIP_PREFIX.test(tok) || PLACEHOLDER.test(tok)) continue;
      if (tok.includes("/") && /\.\w{1,5}$/.test(tok)) {
        if (!resolves(tok, f)) add(f, i + 1, "REF", `missing path ${tok}`);
      } else if (/^[A-Za-z0-9_.-]+\.(java|ts|tsx|md|mdc|json|sh|py|mjs|yml|yaml)$/.test(tok)) {
        if (!trackedSet.has(tok) && !tracked.some((t) => path.basename(t) === tok)) add(f, i + 1, "REF", `missing file ${tok}`);
      } else if (/^[A-Z][A-Za-z0-9]+(Service|Controller|Dto|Exception|Utils|Detector|Repository|Factory|Config|Handler|Test|Converter|Mapper|Manager)$/.test(tok)) {
        if (!classNames.has(tok) && !sources().includes(tok)) add(f, i + 1, "REF", `unknown identifier ${tok}`);
      }
    }
  });
}

// ---- VERSION -----------------------------------------------------------------------------
export function truth(root = ROOT) {
  const rd = (r) => readFileSync(path.join(root, r), "utf8");
  const t = {};
  t.java = rd("Backend/build.gradle").match(/JavaLanguageVersion\.of\((\d+)\)/)?.[1];
  t.boot = rd("Backend/build.gradle").match(/id 'org\.springframework\.boot' version '([\d.]+)'/)?.[1];
  t.gradle = rd("Backend/gradle/wrapper/gradle-wrapper.properties").match(/gradle-([\d.]+)-bin\.zip/)?.[1];
  const lock = JSON.parse(rd("Frontend/package-lock.json"));
  t.next = lock.packages?.["node_modules/next"]?.version;
  t.node = rd(".github/workflows/ci.yml").match(/node-version:\s*"?(\d+)/)?.[1];
  return t;
}
const NEGATIVE_CONTEXT = /禁止|使用しない|使用しないで|互換性|ではなく|DO NOT|NOT|never|not /i;
export function versionProblems(line, t) {
  const out = [];
  // A line naming both 22 and 24 is a prohibition list ("Java 22/24 are not supported"); anything else must be the toolchain version.
  const prohibitionList = /\b22\b/.test(line) && /\b24\b/.test(line);
  for (const m of line.matchAll(/\b(?:Java|JDK)\s*(\d+)(?:\s*[/／]\s*(\d+))?/g)) {
    if (NEGATIVE_CONTEXT.test(line) || prohibitionList) continue;
    if (m[1] !== t.java || (m[2] && m[2] !== t.java)) out.push(`Java ${m[0].replace(/^\D+/, "")} (build.gradle toolchain is ${t.java})`);
  }
  for (const m of line.matchAll(/Spring Boot\s*(\d+(?:\.\d+){0,2})/g)) {
    if (!t.boot.startsWith(m[1]) || (m[1].split(".").length === 3 && m[1] !== t.boot)) out.push(`Spring Boot ${m[1]} (build.gradle is ${t.boot})`);
  }
  for (const m of line.matchAll(/Gradle\s*(\d+\.\d+(?:\.\d+)?)/g)) {
    if (m[1].split(".").length === 3 && m[1] !== t.gradle) out.push(`Gradle ${m[1]} (wrapper is ${t.gradle})`);
    if (m[1].split(".").length === 2 && !t.gradle.startsWith(m[1] + ".")) out.push(`Gradle ${m[1]} (wrapper is ${t.gradle})`);
  }
  for (const m of line.matchAll(/Next(?:\.js)?\s*(\d+(?:\.\d+){0,2})/g)) {
    if (!(t.next + ".").startsWith(m[1] + ".") && !(t.next === m[1])) out.push(`Next.js ${m[1]} (package-lock resolves ${t.next})`);
  }
  // "Node 18 以上" style minimums are fine between Next 14's floor (18) and the CI version.
  for (const m of line.matchAll(/Node(?:\.js)?\s*(\d+)/g)) {
    if (Number(m[1]) < 18 || Number(m[1]) > Number(t.node)) out.push(`Node ${m[1]} (supported range is 18..${t.node}; ci.yml uses ${t.node})`);
  }
  return out;
}
const T = truth();
for (const [k, v] of Object.entries(T)) if (!v) add("scripts/check-doc-facts.mjs", 0, "VERSION", `could not read source of truth for ${k}`);
if (Object.values(T).every(Boolean)) {
  for (const f of DOC_FILES) {
    read(f).split("\n").forEach((line, i) => {
      for (const p of versionProblems(line, T)) add(f, i + 1, "VERSION", p);
    });
  }
}

// ---- FEATURE -----------------------------------------------------------------------------
const FEATURE_HEADINGS = ["Sub-features", "How to get to it (user POV)", "Driving it with", "Gotchas"];
export function parseFeature(text) {
  const fm = text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? "";
  const lists = {};
  let key = null;
  for (const line of fm.split("\n")) {
    const item = line.match(/^\s+- (\S+)\s*$/);
    const head = line.match(/^(\w+):\s*(\S*)\s*$/);
    if (item && key) lists[key].push(item[1]);
    else if (head) {
      key = head[1];
      lists[key] = head[2] ? [head[2]] : [];
    }
  }
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, "");
  const headings = [...body.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  const subSection = body.split(/^## /m).find((x) => x.startsWith("Sub-features")) ?? "";
  const ids = [...subSection.matchAll(/^- `([a-z0-9-]+)`/gm)].map((m) => m[1]);
  return { lists, headings, ids };
}
const isTracked = (p) => trackedSet.has(p) || (p.endsWith("/") && tracked.some((t) => t.startsWith(p)));
const claimedCode = new Set();
const featureDirs = new Set();
for (const f of tracked.filter((t) => /^\.cursor\/skills\/[^/]+\/features\/(?!README\.md$)[^/]+\.md$/.test(t))) {
  featureDirs.add(path.posix.dirname(f));
  const { lists, headings, ids } = parseFeature(read(f));
  for (const key of ["code", "tests", "spec", "drive"]) {
    if (!lists[key]?.length) add(f, 0, "FEATURE", `frontmatter list ${key} is empty or missing`);
    for (const p of lists[key] ?? []) if (!isTracked(p)) add(f, 0, "FEATURE", `${key} path does not exist: ${p}`);
  }
  for (const p of lists.code ?? []) claimedCode.add(p);
  const shape = headings.map((h) => FEATURE_HEADINGS.find((x) => h.startsWith(x)) ?? h);
  if (shape.join("|") !== FEATURE_HEADINGS.join("|")) add(f, 0, "FEATURE", `H2 sections must be: ${FEATURE_HEADINGS.join(" / ")} (got ${headings.join(" / ")})`);
  const drive = lists.drive?.[0];
  if (drive && trackedSet.has(drive)) {
    const source = read(drive);
    for (const id of ids) if (!source.includes(`"${id}"`)) add(f, 0, "FEATURE", `sub-feature ${id} is never asserted in ${drive}`);
  }
}
for (const dir of featureDirs) {
  const index = trackedSet.has(`${dir}/README.md`) ? read(`${dir}/README.md`) : "";
  for (const t of tracked.filter((x) => path.posix.dirname(x) === dir && x.endsWith(".md") && !x.endsWith("/README.md"))) {
    if (!index.includes(`(./${path.posix.basename(t)})`)) add(`${dir}/README.md`, 0, "FEATURE", `index does not link ${path.posix.basename(t)}`);
  }
}
if (featureDirs.size) {
  for (const page of tracked.filter((t) => /^Frontend\/app\/(.*\/)?page\.tsx$/.test(t))) {
    if (!claimedCode.has(page)) add("Frontend/app", 0, "FEATURE", `${page} is not listed in any feature's code`);
  }
}

if (findings.length) {
  console.error(findings.join("\n"));
  console.error(`\ncheck-doc-facts: ${findings.length} finding(s)`);
  process.exit(1);
}
console.log(`check-doc-facts: ok (${DOC_FILES.length} files)`);
