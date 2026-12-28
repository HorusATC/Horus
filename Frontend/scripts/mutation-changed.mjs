#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import {
  writeFileSync,
  readFileSync,
  existsSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { availableParallelism, cpus, tmpdir } from "node:os";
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

const SCOPES = new Set(["all", "utility", "other"]);

const DEFAULT_INCREMENTAL_FILES = {
  all: "reports/stryker-incremental-all.json",
  utility: "reports/stryker-incremental-utility.json",
  other: "reports/stryker-incremental-other.json",
};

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

export function collectChangedRanges(baseRef) {
  const diff = execFileSync(
    "git",
    ["diff", "-U0", `${baseRef}...HEAD`, "--", "Frontend", "."],
    { encoding: "utf8", cwd: REPO_ROOT }
  );
  const ranges = new Map();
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

export function splitMutateTargets(ranges) {
  const utility = [];
  const other = [];
  for (const [file, rs] of ranges) {
    const specs = rs.map((r) => `${file}:${r}`);
    if (file.startsWith("utility/")) utility.push(...specs);
    else other.push(...specs);
  }
  return { utility, other };
}

export function parseMutateSpec(spec) {
  const idx = spec.lastIndexOf(":");
  const file = spec.slice(0, idx);
  const range = spec.slice(idx + 1);
  const dash = range.indexOf("-");
  const start = Number(dash === -1 ? range : range.slice(0, dash));
  const end = Number(dash === -1 ? range : range.slice(dash + 1));
  return { file, start, end };
}

export function selectShardMutate(mutate, shardIndex, shardCount) {
  if (!shardCount || shardCount <= 1) return [...mutate];
  const out = [];
  for (const spec of mutate) {
    const { file, start, end } = parseMutateSpec(spec);
    const len = end - start + 1;
    for (let i = 0; i < shardCount; i++) {
      const sliceStart = start + Math.floor((len * i) / shardCount);
      const sliceEnd = start + Math.floor((len * (i + 1)) / shardCount) - 1;
      if (sliceEnd < sliceStart) continue;
      if (i === shardIndex - 1) {
        out.push(`${file}:${sliceStart}-${sliceEnd}`);
      }
    }
  }
  return out;
}

function resolveMutateFile(file) {
  if (file.startsWith("/") && existsSync(file)) return file;
  const abs = join(FRONTEND_ROOT, file);
  return existsSync(abs) ? abs : null;
}

export async function loadLocatedNodes(file) {
  const abs = resolveMutateFile(file);
  if (!abs) return null;
  const ts = (await import("typescript")).default;
  const source = readFileSync(abs, "utf8");
  const kind = abs.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(
    abs,
    source,
    ts.ScriptTarget.Latest,
    true,
    kind
  );
  const nodes = [];
  const visit = (node) => {
    if (node.kind !== ts.SyntaxKind.SourceFile) {
      const startPos = node.getStart(sf);
      const endPos = node.getEnd();
      const start = sf.getLineAndCharacterOfPosition(startPos);
      const end = sf.getLineAndCharacterOfPosition(
        Math.max(startPos, endPos - 1)
      );
      nodes.push({ startLine: start.line + 1, endLine: end.line + 1 });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return nodes;
}

export function expandShardSliceEnd(
  nodes,
  origStart,
  origEnd,
  sliceStart,
  sliceEnd
) {
  let expanded = sliceEnd;
  for (const node of nodes) {
    if (
      node.startLine >= origStart &&
      node.endLine <= origEnd &&
      node.startLine >= sliceStart &&
      node.startLine <= sliceEnd &&
      node.endLine > expanded
    ) {
      expanded = node.endLine;
    }
  }
  return expanded;
}

export async function selectShardMutateCovering(
  mutate,
  shardIndex,
  shardCount
) {
  if (!shardCount || shardCount <= 1) return [...mutate];
  const out = [];
  const cache = new Map();
  for (const spec of mutate) {
    const { file, start, end } = parseMutateSpec(spec);
    const len = end - start + 1;
    const sliceIndex = shardIndex - 1;
    const sliceStart = start + Math.floor((len * sliceIndex) / shardCount);
    const sliceEnd =
      start + Math.floor((len * (sliceIndex + 1)) / shardCount) - 1;
    if (sliceEnd < sliceStart) continue;
    if (!cache.has(file)) {
      cache.set(file, await loadLocatedNodes(file));
    }
    const nodes = cache.get(file);
    const expandedEnd = nodes
      ? expandShardSliceEnd(nodes, start, end, sliceStart, sliceEnd)
      : sliceEnd;
    out.push(`${file}:${sliceStart}-${expandedEnd}`);
  }
  return out;
}

export function aggregateShardResults(shards, expectedCount) {
  if (!Array.isArray(shards) || shards.length !== expectedCount) {
    return {
      utilityBad: [],
      otherBad: [],
      reportMissingWithUtility: true,
      exitCode: 1,
      utilityInScope: true,
      otherInScope: false,
      missingShards: true,
    };
  }
  const utilityInScope = shards.some((s) => s.utilityInScope);
  const hadReport = shards.every((s) => s.hadReport || s.skipped);
  const unkilled = shards.flatMap((s) => s.unkilled ?? []);
  const result = aggregateMutationResult({
    scope: "utility",
    utilityInScope,
    otherInScope: false,
    unkilled,
    hadReport: utilityInScope ? hadReport : true,
  });
  return { ...result, missingShards: false };
}

export function selectMutateForScope(utility, other, scope) {
  if (scope === "utility") {
    return {
      mutate: [...utility],
      utilityInScope: utility.length > 0,
      otherInScope: false,
    };
  }
  if (scope === "other") {
    return {
      mutate: [...other],
      utilityInScope: false,
      otherInScope: other.length > 0,
    };
  }
  return {
    mutate: [...utility, ...other],
    utilityInScope: utility.length > 0,
    otherInScope: other.length > 0,
  };
}

export function assertNoReasonlessDisables(mutateFiles) {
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

export function collectUnkilled(r) {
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

export function partitionUnkilled(unkilled, which) {
  return unkilled.filter((line) => {
    const isUtility = line.startsWith("utility/");
    if (which === "utility") return isUtility;
    if (isUtility) return false;
    if (/\sStringLiteral\s/.test(line)) return false;
    return true;
  });
}

export function synthesizeNoCoverage(mutate) {
  return mutate.map((spec) => {
    const file = spec.split(":")[0];
    const start = (spec.split(":")[1] || "1").split("-")[0];
    return `${file}:${start} NoCoverage NoCoverage -> "(no related tests)"`;
  });
}

export function resolveRunnerConcurrency() {
  const n =
    typeof availableParallelism === "function"
      ? availableParallelism()
      : cpus().length;
  return Math.max(1, n);
}

export function aggregateMutationResult({
  scope,
  utilityInScope,
  otherInScope,
  unkilled,
  hadReport,
}) {
  const utilityBad = partitionUnkilled(unkilled, "utility");
  const otherBad = partitionUnkilled(unkilled, "other");
  const reportMissingWithUtility = utilityInScope && !hadReport;
  const fail =
    scope !== "other" && (reportMissingWithUtility || utilityBad.length > 0);
  return {
    utilityBad,
    otherBad,
    reportMissingWithUtility,
    exitCode: fail ? 1 : 0,
    utilityInScope,
    otherInScope,
  };
}

function appendSummary(text) {
  const path = process.env.GITHUB_STEP_SUMMARY;
  if (!path) return;
  writeFileSync(path, `${text}\n`, { flag: "a" });
}

export function buildStrykerConf({
  mutate,
  reportPath,
  concurrency,
  incremental,
  incrementalFile,
  excludeStringLiteral,
}) {
  const conf = {
    testRunner: "jest",
    jest: {
      projectType: "custom",
      configFile: "jest.config.js",
      enableFindRelatedTests: true,
      config: {
        maxWorkers: 1,
      },
    },
    coverageAnalysis: "perTest",
    ignoreStatic: true,
    concurrency,
    mutate,
    reporters: ["clear-text", "json"],
    jsonReporter: { fileName: reportPath },
    thresholds: { high: 100, low: 100, break: null },
    tempDirName: ".stryker-tmp",
  };
  if (excludeStringLiteral) {
    conf.mutator = { excludedMutations: ["StringLiteral"] };
  }
  if (incremental) {
    conf.incremental = true;
    conf.incrementalFile = incrementalFile;
  }
  return conf;
}

export function discardInvalidIncrementalFile(incrementalPath) {
  if (!existsSync(incrementalPath)) return false;
  try {
    const parsed = JSON.parse(readFileSync(incrementalPath, "utf8"));
    if (
      parsed &&
      typeof parsed === "object" &&
      parsed.files &&
      typeof parsed.files === "object" &&
      !Array.isArray(parsed.files)
    ) {
      return false;
    }
  } catch {}
  rmSync(incrementalPath, { force: true });
  console.log(
    `[mutation] discarded invalid incremental file ${incrementalPath}; full run`
  );
  return true;
}

function runStryker({
  mutate,
  label,
  incremental,
  incrementalFile,
  excludeStringLiteral,
}) {
  if (mutate.length === 0) return null;
  const confPath = join(FRONTEND_ROOT, `changed-${label}.conf.json`);
  const reportPath = join(
    FRONTEND_ROOT,
    "reports",
    "mutation",
    `changed-${label}.json`
  );
  mkdirSync(dirname(reportPath), { recursive: true });
  if (existsSync(reportPath)) rmSync(reportPath, { force: true });
  if (incremental) {
    mkdirSync(dirname(join(FRONTEND_ROOT, incrementalFile)), {
      recursive: true,
    });
    discardInvalidIncrementalFile(join(FRONTEND_ROOT, incrementalFile));
  }

  const concurrency = resolveRunnerConcurrency();
  const conf = buildStrykerConf({
    mutate,
    reportPath,
    concurrency,
    incremental,
    incrementalFile,
    excludeStringLiteral,
  });
  writeFileSync(confPath, JSON.stringify(conf, null, 2));
  console.log(
    `[mutation] scope=${label} concurrency=${concurrency} incremental=${incremental}:\n  ${mutate.join("\n  ")}`
  );
  try {
    execFileSync("npx", ["stryker", "run", confPath], {
      stdio: "inherit",
      cwd: FRONTEND_ROOT,
      env: {
        ...process.env,
        JEST_MAX_WORKERS: "1",
      },
    });
  } catch (err) {
    if (!existsSync(reportPath)) {
      const wrapped = new Error(
        "[mutation] Stryker failed without writing a report"
      );
      wrapped.cause = err;
      throw wrapped;
    }
  } finally {
    if (existsSync(confPath)) rmSync(confPath, { force: true });
  }
  if (!existsSync(reportPath)) {
    throw new Error("[mutation] Stryker finished without a JSON report");
  }
  return JSON.parse(readFileSync(reportPath, "utf8"));
}

export function parseArgs(argv) {
  let base = "origin/main";
  let scope = "all";
  let incremental = false;
  let incrementalFile = null;
  let selfTest = false;
  let shardIndex = 1;
  let shardCount = 1;
  let writeResult = null;
  let aggregateShards = null;
  let expectedShards = 3;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--self-test") {
      selfTest = true;
    } else if (arg === "--base" && argv[i + 1]) {
      base = argv[++i];
    } else if (arg === "--scope" && argv[i + 1]) {
      scope = argv[++i];
    } else if (arg === "--incremental") {
      incremental = true;
    } else if (arg === "--incremental-file" && argv[i + 1]) {
      incrementalFile = argv[++i];
      incremental = true;
    } else if (arg === "--shard-index" && argv[i + 1]) {
      shardIndex = Number(argv[++i]);
    } else if (arg === "--shard-count" && argv[i + 1]) {
      shardCount = Number(argv[++i]);
    } else if (arg === "--write-result" && argv[i + 1]) {
      writeResult = argv[++i];
    } else if (arg === "--aggregate-shards" && argv[i + 1]) {
      aggregateShards = argv[++i];
    } else if (arg === "--expected-shards" && argv[i + 1]) {
      expectedShards = Number(argv[++i]);
    }
  }
  if (!SCOPES.has(scope)) {
    throw new Error(
      `[mutation] invalid --scope ${JSON.stringify(scope)} (want all|utility|other)`
    );
  }
  if (
    !Number.isInteger(shardCount) ||
    shardCount < 1 ||
    !Number.isInteger(shardIndex) ||
    shardIndex < 1 ||
    shardIndex > shardCount
  ) {
    throw new Error(`[mutation] invalid shard ${shardIndex}/${shardCount}`);
  }
  if (incremental && !incrementalFile) {
    incrementalFile =
      shardCount > 1
        ? `reports/stryker-incremental-${scope}-shard-${shardIndex}.json`
        : DEFAULT_INCREMENTAL_FILES[scope];
  }
  return {
    selfTest,
    base,
    scope,
    incremental,
    incrementalFile,
    shardIndex,
    shardCount,
    writeResult,
    aggregateShards,
    expectedShards,
  };
}

function writeShardResult(path, payload) {
  if (!path) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`);
}

function runAggregateShards(dir, expectedCount) {
  const shards = [];
  for (let i = 1; i <= expectedCount; i++) {
    const path = join(dir, `mutation-utility-shard-${i}`, "shard-result.json");
    const alt = join(dir, `shard-result-${i}.json`);
    const chosen = existsSync(path) ? path : existsSync(alt) ? alt : null;
    if (!chosen) {
      console.error(`[mutation] missing shard result ${i}/${expectedCount}`);
      continue;
    }
    shards.push(JSON.parse(readFileSync(chosen, "utf8")));
  }
  const result = aggregateShardResults(shards, expectedCount);
  writeOutcomeSummary({
    scope: "utility",
    base: "shards",
    result,
  });
  if (result.missingShards) {
    console.error("[mutation] shard aggregation failed: missing shard results");
  }
  process.exit(result.exitCode);
}

async function runSelfTest() {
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

  const onlyUtility = selectMutateForScope(
    split.utility,
    split.other,
    "utility"
  );
  if (
    onlyUtility.mutate.length !== 1 ||
    !onlyUtility.utilityInScope ||
    onlyUtility.otherInScope
  ) {
    console.error("[self-test] FAIL selectMutateForScope utility");
    failed++;
  }
  const onlyOther = selectMutateForScope(split.utility, split.other, "other");
  if (
    onlyOther.mutate.length !== 1 ||
    onlyOther.utilityInScope ||
    !onlyOther.otherInScope
  ) {
    console.error("[self-test] FAIL selectMutateForScope other");
    failed++;
  }
  const allScope = selectMutateForScope(split.utility, split.other, "all");
  if (allScope.mutate.length !== 2 || !allScope.utilityInScope) {
    console.error("[self-test] FAIL selectMutateForScope all");
    failed++;
  }

  try {
    const parsed = parseArgs(["--scope", "utility", "--incremental"]);
    if (
      parsed.scope !== "utility" ||
      !parsed.incremental ||
      parsed.incrementalFile !== DEFAULT_INCREMENTAL_FILES.utility
    ) {
      console.error("[self-test] FAIL parseArgs incremental defaults");
      failed++;
    }
  } catch (e) {
    console.error("[self-test] FAIL parseArgs", e);
    failed++;
  }

  const incrementalFixture = join(
    tmpdir(),
    `mutation-incremental-${process.pid}.json`
  );
  writeFileSync(incrementalFixture, JSON.stringify({ files: {} }));
  if (discardInvalidIncrementalFile(incrementalFixture)) {
    console.error("[self-test] FAIL discardInvalidIncrementalFile kept valid");
    failed++;
  }
  if (!existsSync(incrementalFixture)) {
    console.error(
      "[self-test] FAIL discardInvalidIncrementalFile removed valid"
    );
    failed++;
  } else {
    rmSync(incrementalFixture, { force: true });
  }
  writeFileSync(incrementalFixture, "{");
  if (
    !discardInvalidIncrementalFile(incrementalFixture) ||
    existsSync(incrementalFixture)
  ) {
    console.error("[self-test] FAIL discardInvalidIncrementalFile corrupt");
    failed++;
  }
  writeFileSync(incrementalFixture, JSON.stringify({ mutants: [] }));
  if (
    !discardInvalidIncrementalFile(incrementalFixture) ||
    existsSync(incrementalFixture)
  ) {
    console.error("[self-test] FAIL discardInvalidIncrementalFile no files");
    failed++;
  }
  if (discardInvalidIncrementalFile(incrementalFixture)) {
    console.error("[self-test] FAIL discardInvalidIncrementalFile missing");
    failed++;
  }

  try {
    parseArgs(["--scope", "nope"]);
    console.error("[self-test] FAIL parseArgs should reject bad scope");
    failed++;
  } catch {
    void 0;
  }

  const unkilled = [
    'utility/foo.ts:1 ConditionalExpression Survived -> "false"',
    'components/bar.tsx:3 StringLiteral Survived -> ""',
    'components/bar.tsx:4 ConditionalExpression Survived -> "true"',
  ];
  const blocked = aggregateMutationResult({
    scope: "utility",
    utilityInScope: true,
    otherInScope: false,
    unkilled,
    hadReport: true,
  });
  if (blocked.exitCode !== 1 || blocked.utilityBad.length !== 1) {
    console.error("[self-test] FAIL aggregate blocking utility");
    failed++;
  }
  const reportOnly = aggregateMutationResult({
    scope: "other",
    utilityInScope: false,
    otherInScope: true,
    unkilled,
    hadReport: true,
  });
  if (reportOnly.exitCode !== 0 || reportOnly.otherBad.length !== 1) {
    console.error("[self-test] FAIL aggregate report-only other");
    failed++;
  }
  const missingReport = aggregateMutationResult({
    scope: "utility",
    utilityInScope: true,
    otherInScope: false,
    unkilled: [],
    hadReport: false,
  });
  if (missingReport.exitCode !== 1 || !missingReport.reportMissingWithUtility) {
    console.error("[self-test] FAIL aggregate missing report with utility");
    failed++;
  }
  const missingOther = aggregateMutationResult({
    scope: "other",
    utilityInScope: false,
    otherInScope: true,
    unkilled: synthesizeNoCoverage(["components/bar.tsx:3-4"]),
    hadReport: false,
  });
  if (missingOther.exitCode !== 0) {
    console.error("[self-test] FAIL aggregate missing report other exits 0");
    failed++;
  }

  const conf = buildStrykerConf({
    mutate: ["utility/foo.ts:1-2"],
    reportPath: "reports/mutation/x.json",
    concurrency: 4,
    incremental: true,
    incrementalFile: DEFAULT_INCREMENTAL_FILES.utility,
    excludeStringLiteral: false,
  });
  if (
    conf.concurrency !== 4 ||
    conf.incremental !== true ||
    conf.jest?.config?.maxWorkers !== 1
  ) {
    console.error("[self-test] FAIL buildStrykerConf");
    failed++;
  }
  const otherConf = buildStrykerConf({
    mutate: ["components/bar.tsx:3-4"],
    reportPath: "reports/mutation/y.json",
    concurrency: 2,
    incremental: false,
    incrementalFile: null,
    excludeStringLiteral: true,
  });
  if (
    otherConf.mutator?.excludedMutations?.[0] !== "StringLiteral" ||
    otherConf.incremental
  ) {
    console.error("[self-test] FAIL buildStrykerConf other excludes");
    failed++;
  }

  if (resolveRunnerConcurrency() < 1) {
    console.error("[self-test] FAIL resolveRunnerConcurrency");
    failed++;
  }

  const shardSource = [
    "utility/a.ts:1-9",
    "utility/b.ts:10-10",
    "utility/c.ts:1-2",
  ];
  const shardParts = [1, 2, 3].map((i) => selectShardMutate(shardSource, i, 3));
  const covered = new Set();
  for (const part of shardParts) {
    for (const spec of part) {
      const { file, start, end } = parseMutateSpec(spec);
      for (let line = start; line <= end; line++) {
        const key = `${file}:${line}`;
        if (covered.has(key)) {
          console.error(`[self-test] FAIL shard overlap ${key}`);
          failed++;
        }
        covered.add(key);
      }
    }
  }
  for (const spec of shardSource) {
    const { file, start, end } = parseMutateSpec(spec);
    for (let line = start; line <= end; line++) {
      if (!covered.has(`${file}:${line}`)) {
        console.error(`[self-test] FAIL shard gap ${file}:${line}`);
        failed++;
      }
    }
  }

  const spanning = expandShardSliceEnd(
    [{ startLine: 3, endLine: 8 }],
    1,
    9,
    1,
    3
  );
  if (spanning !== 8) {
    console.error("[self-test] FAIL expandShardSliceEnd spanning node");
    failed++;
  }
  const contained = expandShardSliceEnd(
    [{ startLine: 2, endLine: 3 }],
    1,
    9,
    1,
    3
  );
  if (contained !== 3) {
    console.error("[self-test] FAIL expandShardSliceEnd contained node");
    failed++;
  }

  const shardAgg = aggregateShardResults(
    [
      {
        skipped: false,
        hadReport: true,
        utilityInScope: true,
        unkilled: [],
      },
      {
        skipped: false,
        hadReport: true,
        utilityInScope: true,
        unkilled: [
          'utility/foo.ts:1 ConditionalExpression Survived -> "false"',
        ],
      },
      {
        skipped: true,
        hadReport: true,
        utilityInScope: false,
        unkilled: [],
      },
    ],
    3
  );
  if (shardAgg.exitCode !== 1 || shardAgg.utilityBad.length !== 1) {
    console.error("[self-test] FAIL aggregateShardResults unkilled");
    failed++;
  }
  const missingAgg = aggregateShardResults(
    [{ skipped: true, hadReport: true, utilityInScope: false, unkilled: [] }],
    3
  );
  if (missingAgg.exitCode !== 1 || !missingAgg.missingShards) {
    console.error("[self-test] FAIL aggregateShardResults missing shards");
    failed++;
  }

  try {
    const parsedShard = parseArgs([
      "--scope",
      "utility",
      "--shard-index",
      "2",
      "--shard-count",
      "3",
      "--incremental",
    ]);
    if (
      parsedShard.shardIndex !== 2 ||
      parsedShard.shardCount !== 3 ||
      parsedShard.incrementalFile !==
        "reports/stryker-incremental-utility-shard-2.json"
    ) {
      console.error("[self-test] FAIL parseArgs shard incremental file");
      failed++;
    }
  } catch (e) {
    console.error("[self-test] FAIL parseArgs shard", e);
    failed++;
  }

  const fixture = join(tmpdir(), `mutation-shard-cover-${process.pid}.ts`);
  writeFileSync(
    fixture,
    [
      "export function sample(flag: boolean): number {",
      "  if (flag) {",
      "    return 1;",
      "  }",
      "  return 0;",
      "}",
      "",
    ].join("\n")
  );
  try {
    const source = [`${fixture}:1-6`];
    const nodes = (await loadLocatedNodes(fixture)) ?? [];
    const inRange = nodes.filter(
      (node) => node.startLine >= 1 && node.endLine <= 6
    );
    const shardSpecs = [];
    for (let shard = 1; shard <= 3; shard++) {
      shardSpecs.push(await selectShardMutateCovering(source, shard, 3));
    }
    if (inRange.length === 0) {
      console.error("[self-test] FAIL shard covering found no nodes");
      failed++;
    }
    for (const node of inRange) {
      const covered = shardSpecs.some((specs) =>
        specs.some((spec) => {
          const parsed = parseMutateSpec(spec);
          return node.startLine >= parsed.start && node.endLine <= parsed.end;
        })
      );
      if (!covered) {
        console.error(
          `[self-test] FAIL shard covering missing node ${node.startLine}-${node.endLine}`
        );
        failed++;
        break;
      }
    }
  } finally {
    rmSync(fixture, { force: true });
  }

  if (failed > 0) {
    console.error(`[self-test] ${failed} failure(s)`);
    process.exit(1);
  }
  console.log("[self-test] ok");
  process.exit(0);
}

function writeOutcomeSummary({ scope, base, result }) {
  const title =
    scope === "utility"
      ? "## Mutation (changed lines) — utility/**"
      : scope === "other"
        ? "## Mutation report (non-utility)"
        : "## Mutation (changed lines)";
  const summaryLines = [
    title,
    "",
    `Base: \`${base}\``,
    `Scope: \`${scope}\``,
    "",
  ];
  if (result.utilityInScope) {
    if (result.utilityBad.length) {
      console.error(
        `[mutation] ${result.utilityBad.length} unkilled mutant(s) in utility/** (blocking):\n  ` +
          result.utilityBad.join("\n  ")
      );
      summaryLines.push(
        `### utility/** (blocking) — ${result.utilityBad.length} unkilled`,
        "",
        ...result.utilityBad.map((l) => `- \`${l}\``),
        ""
      );
    } else if (result.reportMissingWithUtility) {
      console.error(
        "[mutation] Stryker produced no report while utility is in scope"
      );
      summaryLines.push(
        "### utility/** (blocking)",
        "",
        "Stryker produced no report while utility is in scope",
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
  }
  if (result.otherInScope) {
    if (result.otherBad.length) {
      console.log(
        `[mutation] ${result.otherBad.length} unkilled mutant(s) outside utility/** (report only):\n  ` +
          result.otherBad.join("\n  ")
      );
      summaryLines.push(
        `### other paths (report only) — ${result.otherBad.length} unkilled`,
        "",
        ...result.otherBad.map((l) => `- \`${l}\``),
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
  }
  appendSummary(summaryLines.join("\n"));
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
  const {
    selfTest,
    base,
    scope,
    incremental,
    incrementalFile,
    shardIndex,
    shardCount,
    writeResult,
    aggregateShards,
    expectedShards,
  } = args;
  if (selfTest) {
    await runSelfTest();
    return;
  }
  if (aggregateShards) {
    runAggregateShards(aggregateShards, expectedShards);
    return;
  }

  const ranges = collectChangedRanges(base);
  if (ranges.size === 0) {
    console.log("[mutation] no changed production lines; skip");
    appendSummary(
      `## Mutation (${scope})\n\nno changed production lines; skip\n`
    );
    writeShardResult(writeResult, {
      skipped: true,
      hadReport: true,
      utilityInScope: false,
      unkilled: [],
    });
    process.exit(0);
  }

  const { utility, other } = splitMutateTargets(ranges);
  const selected = selectMutateForScope(utility, other, scope);
  const shardedMutate = await selectShardMutateCovering(
    selected.mutate,
    shardIndex,
    shardCount
  );
  if (selected.mutate.length === 0 || shardedMutate.length === 0) {
    console.log(
      `[mutation] no changed lines in scope=${scope} shard=${shardIndex}/${shardCount}; skip`
    );
    appendSummary(
      `## Mutation (${scope})\n\nno changed lines in scope; skip\n`
    );
    writeShardResult(writeResult, {
      skipped: true,
      hadReport: true,
      utilityInScope: false,
      unkilled: [],
    });
    process.exit(0);
  }
  selected.mutate = shardedMutate;
  selected.utilityInScope = shardedMutate.some((s) => s.startsWith("utility/"));
  selected.otherInScope = shardedMutate.some((s) => !s.startsWith("utility/"));

  const filesToCheck = [
    ...new Set(selected.mutate.map((m) => m.split(":")[0])),
  ];
  try {
    assertNoReasonlessDisables(filesToCheck);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }

  const excludeStringLiteral = scope === "other";
  let unkilled = [];
  let hadReport = false;
  try {
    const report = runStryker({
      mutate: selected.mutate,
      label: scope,
      incremental,
      incrementalFile,
      excludeStringLiteral,
    });
    if (!report) {
      console.error(
        "[mutation] internal error: empty mutate produced no report"
      );
      process.exit(1);
    }
    hadReport = true;
    unkilled = collectUnkilled(report);
  } catch (e) {
    console.error(e instanceof Error ? e.message : e);
    if (selected.utilityInScope) {
      const result = aggregateMutationResult({
        scope,
        utilityInScope: true,
        otherInScope: selected.otherInScope,
        unkilled: [],
        hadReport: false,
      });
      writeOutcomeSummary({ scope, base, result });
      writeShardResult(writeResult, {
        skipped: false,
        hadReport: false,
        utilityInScope: true,
        unkilled: [],
      });
      process.exit(result.exitCode);
    }
    console.warn(
      "[mutation] no Stryker report for non-utility scope; treating as NoCoverage (report only)"
    );
    unkilled = synthesizeNoCoverage(selected.mutate);
    hadReport = false;
  }

  const result = aggregateMutationResult({
    scope,
    utilityInScope: selected.utilityInScope,
    otherInScope: selected.otherInScope,
    unkilled,
    hadReport,
  });
  writeOutcomeSummary({ scope, base, result });
  writeShardResult(writeResult, {
    skipped: false,
    hadReport,
    utilityInScope: selected.utilityInScope,
    unkilled,
  });
  process.exit(result.exitCode);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
