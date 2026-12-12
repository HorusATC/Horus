import { describe, it, expect } from "@jest/globals";
import fs from "fs";
import path from "path";

/**
 * Why: PdM requires the single earth-radius / NM↔km definition to be enforced by
 * a static test (not only by rg in the PR checklist).
 */

const FRONTEND_ROOT = path.resolve(__dirname, "../..");
const CANONICAL_REL = "utility/measure/rangeBearing.ts";

const SKIP_DIR = new Set([
  "node_modules",
  ".next",
  ".stryker-tmp",
  "reports",
  "coverage",
]);

const RADIUS_LITERAL = /(?<!\d)(6378|6371)(\.\d+)?(?!\d)/;
const RADIUS_FIELD = /\bEARTH_RADIUS\w*\s*=(?!=)/;
const NM_LITERAL = /(?<!\d)1\.852(?!\d)/;
const NM_FIELD = /\bNM_TO_KM\s*=(?!=)/;
const DEG_TO_RAD = /Math\.PI\s*\)\s*\/\s*180|Math\.PI\s*\/\s*180/;
const HAVERSINE = /atan2\s*\(\s*Math\.sqrt/;

function stripCommentsAndStrings(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "")
    .replace(/(['"`])(?:\\.|(?!\1)[\s\S])*\1/g, '""');
}

function isProductionSource(rel: string): boolean {
  if (!/\.(ts|tsx)$/.test(rel)) {
    return false;
  }
  if (/\.(test|spec|repro)\./.test(rel)) {
    return false;
  }
  if (
    rel.startsWith("test-utils" + path.sep) ||
    rel.startsWith("test-utils/")
  ) {
    return false;
  }
  return true;
}

function walkProductionFiles(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIR.has(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkProductionFiles(full, out);
      continue;
    }
    const rel = path.relative(FRONTEND_ROOT, full).split(path.sep).join("/");
    if (isProductionSource(rel)) {
      out.push(rel);
    }
  }
}

function hits(body: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(body));
}

describe("earth radius and geodetic helpers single definition", () => {
  it("radius and NM↔km definitions live only in rangeBearing.ts among production sources", () => {
    const files: string[] = [];
    walkProductionFiles(FRONTEND_ROOT, files);
    const offenders = files.filter((rel) => {
      if (rel === CANONICAL_REL) {
        return false;
      }
      const body = stripCommentsAndStrings(
        fs.readFileSync(path.join(FRONTEND_ROOT, rel), "utf8")
      );
      return hits(body, [RADIUS_LITERAL, RADIUS_FIELD, NM_LITERAL, NM_FIELD]);
    });
    expect(offenders).toEqual([]);

    const canonical = stripCommentsAndStrings(
      fs.readFileSync(path.join(FRONTEND_ROOT, CANONICAL_REL), "utf8")
    );
    expect(RADIUS_LITERAL.test(canonical)).toBe(true);
    expect(NM_FIELD.test(canonical)).toBe(true);
    expect(NM_LITERAL.test(canonical)).toBe(true);
  });

  it("deg→rad and haversine kernels live only in rangeBearing.ts among production sources", () => {
    const files: string[] = [];
    walkProductionFiles(FRONTEND_ROOT, files);
    const offenders = files.filter((rel) => {
      if (rel === CANONICAL_REL) {
        return false;
      }
      const body = stripCommentsAndStrings(
        fs.readFileSync(path.join(FRONTEND_ROOT, rel), "utf8")
      );
      return hits(body, [DEG_TO_RAD, HAVERSINE]);
    });
    expect(offenders).toEqual([]);

    const canonical = stripCommentsAndStrings(
      fs.readFileSync(path.join(FRONTEND_ROOT, CANONICAL_REL), "utf8")
    );
    expect(DEG_TO_RAD.test(canonical)).toBe(true);
    expect(HAVERSINE.test(canonical)).toBe(true);
  });
});
