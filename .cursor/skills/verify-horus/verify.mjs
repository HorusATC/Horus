#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { makeTools } from "./harness.mjs";
import { ROOT, VERIFY_DIR, doctor, down, up, urls } from "./stack.mjs";

const SKILL_DIR = import.meta.dirname;
const FEATURES_DIR = path.join(SKILL_DIR, "features");
const featureIds = () =>
  readdirSync(FEATURES_DIR)
    .filter((f) => f.endsWith(".md") && f !== "README.md")
    .map((f) => f.slice(0, -3));
const declaredChecks = (id) => {
  const body = readFileSync(path.join(FEATURES_DIR, `${id}.md`), "utf8");
  const section =
    body.split(/^## /m).find((s) => s.startsWith("Sub-features")) ?? "";
  return [...section.matchAll(/^- `([a-z0-9-]+)`/gm)].map((m) => m[1]);
};

const takeFlag = (argv, name) => {
  const i = argv.indexOf(name);
  return i < 0
    ? [undefined, argv]
    : [argv[i + 1], argv.filter((_, j) => j !== i && j !== i + 1)];
};

async function drive(argv) {
  const [external, requested] = takeFlag(argv, "--url");
  const health = await doctor(external);
  if (!health.ok)
    throw new Error(`doctor failed:\n  ${health.problems.join("\n  ")}`);
  if (!existsSync(path.join(SKILL_DIR, "node_modules", "playwright-core"))) {
    execFileSync("npm", ["ci", "--no-audit", "--no-fund"], {
      cwd: SKILL_DIR,
      stdio: "inherit",
    });
  }
  const { chromium } = await import("playwright-core");
  const ids = requested.length ? requested : featureIds();
  const unknown = ids.filter((id) => !featureIds().includes(id));
  if (unknown.length)
    throw new Error(
      `unknown feature: ${unknown.join(", ")} (known: ${featureIds().join(", ")})`
    );
  const runDir = path.join(
    VERIFY_DIR,
    "evidence",
    new Date().toISOString().replace(/[:.]/g, "-")
  );
  const results = [];
  const record = (r) => {
    results.push(r);
    console.log(
      `${r.ok ? "PASS" : "FAIL"} ${r.feature}/${r.id}${r.detail ? ` — ${r.detail}` : ""}`
    );
  };
  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
    ...(process.env.HORUS_VERIFY_CHROME
      ? { executablePath: process.env.HORUS_VERIFY_CHROME }
      : { channel: "chrome" }),
  });
  try {
    for (const feature of ids) {
      const t = makeTools({
        feature,
        browser,
        urls: health.urls,
        dir: path.join(runDir, feature),
        record,
      });
      const before = results.length;
      try {
        await (await import(`./drive/${feature}.mjs`)).default(t);
      } catch (e) {
        record({
          feature,
          id: "drive-completed",
          ok: false,
          detail: e.message.split("\n")[0],
        });
      } finally {
        await t.close();
      }
      const asserted = new Set(results.slice(before).map((r) => r.id));
      for (const id of declaredChecks(feature)) {
        if (!asserted.has(id))
          record({
            feature,
            id,
            ok: false,
            detail: "declared in features/ but never asserted",
          });
      }
    }
  } finally {
    await browser.close();
    mkdirSync(runDir, { recursive: true });
    writeFileSync(
      path.join(runDir, "results.json"),
      JSON.stringify({ head: health.head, results }, null, 2)
    );
  }
  const failed = results.filter((r) => !r.ok);
  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed; evidence: ${path.relative(ROOT, runDir)}`
  );
  if (failed.length) process.exitCode = 1;
}

const [cmd, ...args] = process.argv.slice(2);
try {
  if (cmd === "up") {
    const s = await up();
    console.log(`up: ${JSON.stringify(urls(s))} pid ${s.pid}`);
  } else if (cmd === "doctor") {
    const h = await doctor(takeFlag(args, "--url")[0]);
    console.log(
      h.ok
        ? `doctor: ok ${JSON.stringify(h.urls)} head ${h.head}`
        : `doctor: FAIL\n  ${h.problems.join("\n  ")}`
    );
    process.exitCode = h.ok ? 0 : 1;
  } else if (cmd === "drive") {
    await drive(args);
  } else if (cmd === "down") {
    console.log((await down()) ? "down: stopped" : "down: nothing running");
  } else if (cmd === "run") {
    try {
      await up();
      await drive(args);
    } finally {
      await down();
    }
  } else {
    console.error(
      "usage: node verify.mjs run [feature…] | up | doctor | drive [feature…] | down\nfeatures: " +
        featureIds().join(", ")
    );
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
