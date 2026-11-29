#!/usr/bin/env node
/**
 * Mutate only changed lines of non-test Frontend sources vs a base ref.
 *
 * Usage (from Frontend/):
 *   npm run test:mutation:changed -- [--base <ref>]
 *   node scripts/mutation-changed.mjs --self-test
 *
 * (a) utility/** — all mutators; Survived / NoCoverage fails the run
 * (b) other paths — StringLiteral excluded; report only (exit 0)
 */
import { execFileSync } from "node:child_process";
import {
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = join(__dirname, "..");
const REPO_ROOT = join(FRONTEND_ROOT, "..");

const PROD_PATH =
  /^(?:Frontend\/)?(components|utility|context|app)\/.+\.(ts|tsx)$/;
const TEST_OR_DTS = /\.(test|spec)\.tsx?$|\.d\.ts$/;
const DISABLE_WITH_REASON =
  /\/\/\s*Stryker\s+disable(?:\s+next-line)?(?:\s+[A-Za-z0-9_,\s]+)?:\s*\S/;

/**
 * @param {string} source
 * @returns {string[]} reasonless disable comment lines
 */
export function findReasonlessStrykerDisables(source) {
  const bad = [];
  for (const line of source.split("\n")) {
    if (!/\/\/\s*Stryker\s+disable/.test(line)) continue;
    if (!DISABLE_WITH_REASON.test(line)) {
      bad.push(line.trim());
    }
  }
  return bad;
}

/**
 * @param {string} baseRef
 * @returns {Map<string, string[]>} relative Frontend path → ["start-end", ...]
 */
export function collectChangedRanges(baseRef) {
  const diff = execFileSync(
    "git",
    ["diff", "-U0", `${baseRef}...HEAD`, "--", "Frontend", "."],
    { encoding: "utf8", cwd: REPO_ROOT }
  );
  /** @type {Map<string, string[]>} */
  const ranges = new Map();
  /** @type {string | null} */
  let file = null;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      const raw = line.slice(4).replace(/^b\//, "");
      const normalized = raw.replace(/^Frontend\//, "");
      const full = raw.startsWith("Frontend/") ? raw : `Frontend/${normalized}`;
      const ok =
        PROD_PATH.test(full) &&
        !TEST_OR_DTS.test(normalized) &&
        !TEST_OR_DTS.test(full);
      file = ok ? normalized : null;
      continue;
    }
    const m = file && line.match(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/);
    if (m) {
      const start = Number(m[1]);
      const count = m[2] === undefined ? 1 : Number(m[2]);
      if (count > 0) {
        if (!ranges.has(file)) ranges.set(file, []);
        ranges.get(file).push(`${start}-${start + count - 1}`);
      }
    }
  }
  return ranges;
}

/**
 * @param {Map<string, string[]>} ranges
 * @returns {{ utility: string[], other: string[] }}
 */
export function splitMutateTargets(ranges) {
  /** @type {string[]} */
  const utility = [];
  /** @type {string[]} */
  const other = [];
  for (const [file, rs] of ranges) {
    const specs = rs.map((r) => `${file}:${r}`);
    if (file.startsWith("utility/")) utility.push(...specs);
    else other.push(...specs);
  }
  return { utility, other };
}

/**
 * @param {string[]} mutateFiles relative paths like utility/foo.ts
 */
export function assertNoReasonlessDisables(mutateFiles) {
  /** @type {string[]} */
  const violations = [];
  const unique = [...new Set(mutateFiles.map((m) => m.split(":")[0]))];
  for (const rel of unique) {
    const abs = join(FRONTEND_ROOT, rel);
    if (!existsSync(abs)) continue;
    const source = readFileSync(abs, "utf8");
    for (const bad of findReasonlessStrykerDisables(source)) {
      violations.push(`${rel}: ${bad}`);
    }
  }
  if (violations.length > 0) {
    throw new Error(
      `[mutation] reasonless Stryker disable (need "// Stryker disable next-line <Mutator>: <reason>"):\n  ` +
        violations.join("\n  ")
    );
  }
}

/**
 * @param {object} r Stryker JSON report
 * @returns {string[]}
 */
export function collectUnkilled(r) {
  /** @type {string[]} */
  const bad = [];
  for (const [f, v] of Object.entries(r.files ?? {})) {
    for (const m of v.mutants ?? []) {
      if (m.status === "Survived" || m.status === "NoCoverage") {
        bad.push(
          `${f}:${m.location.start.line} ${m.mutatorName} ${m.status} -> ${JSON.stringify(m.replacement ?? "")}`
        );
      }
    }
  }
  return bad;
}

/**
 * @param {string} text
 */
function appendSummary(text) {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (!path) return;
  writeFileSync(path, `${text}\n`, { flag: "a" });
}

/**
 * @param {string[]} mutate
 * @param {{ excludeStringLiteral: boolean, reportName: string, label: string }} opts
 * @returns {string[]}
 */
function runStryker(mutate, opts) {
  if (mutate.length === 0) return [];
  const confPath = join(
    FRONTEND_ROOT,
    opts.reportName.replace(/\.json$/, ".conf.json")
  );
  const reportPath = join(
    FRONTEND_ROOT,
    "reports",
    "mutation",
    opts.reportName
  );
  mkdirSync(dirname(reportPath), { recursive: true });
  /** @type {Record<string, unknown>} */
  const conf = {
    testRunner: "jest",
    jest: {
      projectType: "custom",
      configFile: "jest.config.js",
      enableFindRelatedTests: true,
    },
    coverageAnalysis: "perTest",
    ignoreStatic: true,
    mutate,
    reporters: ["clear-text", "json"],
    jsonReporter: { fileName: reportPath },
    thresholds: { high: 100, low: 100, break: null },
    tempDirName: ".stryker-tmp",
  };
  if (opts.excludeStringLiteral) {
    conf.mutator = { excludedMutations: ["StringLiteral"] };
  }
  writeFileSync(confPath, JSON.stringify(conf, null, 2));
  console.log(`[mutation] ${opts.label} scope:\n  ${mutate.join("\n  ")}`);
  try {
    execFileSync("npx", ["stryker", "run", confPath], {
      stdio: "inherit",
      cwd: FRONTEND_ROOT,
    });
  } finally {
    if (existsSync(confPath)) rmSync(confPath, { force: true });
  }
  if (!existsSync(reportPath)) {
    throw new Error(`[mutation] missing report ${reportPath}`);
  }
  const report = JSON.parse(readFileSync(reportPath, "utf8"));
  return collectUnkilled(report);
}

function parseArgs(argv) {
  let base = "origin/main";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--base" && argv[i + 1]) {
      base = argv[++i];
    } else if (argv[i] === "--self-test") {
      return { selfTest: true, base };
    }
  }
  return { selfTest: false, base };
}

function runSelfTest() {
  const cases = [
    {
      src: "// Stryker disable next-line ConditionalExpression: equivalent JSX",
      expectBad: 0,
    },
    {
      src: "// Stryker disable next-line ConditionalExpression",
      expectBad: 1,
    },
    {
      src: "// Stryker disable next-line",
      expectBad: 1,
    },
    {
      src: "const x = 1; // not a disable",
      expectBad: 0,
    },
    {
      src: "// Stryker disable next-line EqualityOperator: a === b is intentional",
      expectBad: 0,
    },
  ];
  let failed = 0;
  for (const c of cases) {
    const bad = findReasonlessStrykerDisables(c.src);
    if (bad.length !== c.expectBad) {
      console.error(
        `[self-test] FAIL for ${JSON.stringify(c.src)}: got ${bad.length}, want ${c.expectBad}`
      );
      failed++;
    }
  }
  const split = splitMutateTargets(
    new Map([
      ["utility/foo.ts", ["1-2"]],
      ["components/bar.tsx", ["3-4"]],
    ])
  );
  if (split.utility.length !== 1 || split.other.length !== 1) {
    console.error("[self-test] FAIL splitMutateTargets");
    failed++;
  }
  if (failed > 0) {
    console.error(`[self-test] ${failed} failure(s)`);
    process.exit(1);
  }
  console.log("[self-test] ok");
  process.exit(0);
}

function main() {
  const { selfTest, base } = parseArgs(process.argv.slice(2));
  if (selfTest) {
    runSelfTest();
    return;
  }

  const ranges = collectChangedRanges(base);
  if (ranges.size === 0) {
    console.log("[mutation] no changed production lines; skip");
    appendSummary(
      "## Mutation (changed lines)\n\nno changed production lines; skip\n"
    );
    process.exit(0);
  }

  const { utility, other } = splitMutateTargets(ranges);
  const allFiles = [...ranges.keys()];
  try {
    assertNoReasonlessDisables(allFiles);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }

  /** @type {string[]} */
  let utilityBad = [];
  /** @type {string[]} */
  let otherBad = [];

  if (utility.length > 0) {
    utilityBad = runStryker(utility, {
      excludeStringLiteral: false,
      reportName: "changed-utility.json",
      label: "utility/** (blocking)",
    });
  }
  if (other.length > 0) {
    otherBad = runStryker(other, {
      excludeStringLiteral: true,
      reportName: "changed-other.json",
      label: "components|context|app (report only)",
    });
  }

  const summaryLines = [
    "## Mutation (changed lines)",
    "",
    `Base: \`${base}\``,
    "",
  ];
  if (utilityBad.length) {
    console.error(
      `[mutation] ${utilityBad.length} unkilled mutant(s) in utility/** (blocking):\n  ` +
        utilityBad.join("\n  ")
    );
    summaryLines.push(
      `### utility/** (blocking) — ${utilityBad.length} unkilled`,
      "",
      ...utilityBad.map((l) => `- \`${l}\``),
      ""
    );
  } else {
    console.log("[mutation] utility/**: all mutants killed (or none)");
    summaryLines.push(
      "### utility/** (blocking)",
      "",
      "all mutants killed (or none)",
      ""
    );
  }
  if (otherBad.length) {
    console.log(
      `[mutation] ${otherBad.length} unkilled mutant(s) outside utility/** (report only):\n  ` +
        otherBad.join("\n  ")
    );
    summaryLines.push(
      `### other paths (report only) — ${otherBad.length} unkilled`,
      "",
      ...otherBad.map((l) => `- \`${l}\``),
      ""
    );
  } else {
    console.log("[mutation] other paths: all mutants killed (or none)");
    summaryLines.push(
      "### other paths (report only)",
      "",
      "all mutants killed (or none)",
      ""
    );
  }
  appendSummary(summaryLines.join("\n"));

  if (utilityBad.length > 0) {
    process.exit(1);
  }
  process.exit(0);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
