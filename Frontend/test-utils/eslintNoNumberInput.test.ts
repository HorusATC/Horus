/**
 * @jest-environment node
 *
 * Proves the committed ESLint config bans `<input type="number">` with no production escape hatch.
 * Reads the real rule entries from `.eslintrc.json`, so removing or weakening the selector fails here.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

type LintMessage = { ruleId: string | null; message: string };
type LinterLike = {
  defineParser(name: string, parser: unknown): void;
  verify(
    source: string,
    config: unknown,
    options: { filename: string; allowInlineConfig?: boolean }
  ): LintMessage[];
};
/* eslint-disable @typescript-eslint/no-require-imports */
const { Linter } = require("eslint") as { Linter: new () => LinterLike };
const tsParser: unknown = require("@typescript-eslint/parser");
/* eslint-enable @typescript-eslint/no-require-imports */

type RestrictedEntry = { selector: string; message: string };

const frontendRoot = path.join(__dirname, "..");
const config = JSON.parse(
  readFileSync(path.join(frontendRoot, ".eslintrc.json"), "utf8")
) as { rules: Record<string, unknown[]> };
const restricted = (config.rules["no-restricted-syntax"]?.slice(1) ??
  []) as RestrictedEntry[];

const NUMBER_INPUT_SELECTORS = restricted.filter((e) =>
  /type.*number|Literal\[value='number'\]|cooked='number'/.test(e.selector)
);

function lint(
  source: string,
  options?: { allowInlineConfig?: boolean }
): LintMessage[] {
  const linter = new Linter();
  linter.defineParser("ts", tsParser);
  return linter.verify(
    source,
    {
      parser: "ts",
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
      rules: { "no-restricted-syntax": ["error", ...restricted] },
    },
    {
      filename: "components/example.tsx",
      allowInlineConfig: options?.allowInlineConfig,
    }
  );
}

function walkTsxFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".next" || name === "reports") {
        continue;
      }
      walkTsxFiles(full, out);
    } else if (
      /\.(tsx|ts|jsx|js)$/.test(name) &&
      !/\.(test|spec)\./.test(name)
    ) {
      out.push(full);
    }
  }
  return out;
}

function countNoRestrictedSyntaxDisables(source: string): number {
  let count = 0;
  const lines = source.split(/\r?\n/);
  const lineDisable =
    /^\s*\/\/\s*eslint-disable(?:-next-line|-line)?\s+([^\n]*)$/;
  const blockDisable = /\/\*\s*eslint-disable\b([^*]*)\*\//;
  for (const text of lines) {
    const m = text.match(lineDisable);
    if (m) {
      const body = m[1] ?? "";
      if (
        body.trim() === "" ||
        /(?:^|,)\s*no-restricted-syntax(?:\s|,|$)/.test(body)
      ) {
        count += 1;
      }
      continue;
    }
  }
  const blockMatches = source.matchAll(
    /\/\*\s*eslint-disable(?:\s+([^*]*))?\*\//g
  );
  for (const m of Array.from(blockMatches)) {
    const body = (m[1] ?? "").trim();
    if (body === "" || /(?:^|,)\s*no-restricted-syntax(?:\s|,|$)/.test(body)) {
      count += 1;
    }
  }
  void blockDisable;
  return count;
}

describe("eslint: no <input type=number>", () => {
  it("keeps string, expression-literal, and template selectors in .eslintrc.json", () => {
    const selectors = NUMBER_INPUT_SELECTORS.map((e) => e.selector);
    expect(selectors.some((s) => s.includes("[value.value='number']"))).toBe(
      true
    );
    expect(
      selectors.some((s) =>
        s.includes("JSXExpressionContainer > Literal[value='number']")
      )
    ).toBe(true);
    expect(
      selectors.some(
        (s) =>
          s.includes("TemplateLiteral[expressions.length=0]") &&
          s.includes("cooked='number'")
      )
    ).toBe(true);
  });

  it("reports a lowercase input with type=number", () => {
    const messages = lint(
      `export const A = () => <input type="number" value={1} />;`
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
    expect(messages[0]?.message).toMatch(/type="number"/);
  });

  it("reports it when other attributes come first", () => {
    const messages = lint(
      `export const A = () => <input id="x" step={100} type="number" />;`
    );
    expect(messages).toHaveLength(1);
  });

  it('reports type={"number"} (JSXExpressionContainer Literal)', () => {
    const messages = lint(
      `export const A = () => <input type={"number"} value={1} />;`
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
  });

  it("reports type={`number`} (TemplateLiteral with no expressions)", () => {
    const messages = lint(
      "export const A = () => <input type={`number`} value={1} />;"
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
  });

  it("allows text inputs and unrelated type attributes", () => {
    expect(
      lint(`export const A = () => <input type="text" inputMode="numeric" />;`)
    ).toHaveLength(0);
    expect(
      lint(`export const A = () => <button type="submit">x</button>;`)
    ).toHaveLength(0);
  });

  it("points the ban message at NumericTextInput", () => {
    for (const entry of NUMBER_INPUT_SELECTORS) {
      expect(entry.message).toMatch(/NumericTextInput/);
      expect(entry.message).not.toMatch(/eslint-disable/);
    }
  });

  it("has zero no-restricted-syntax disables in production sources", () => {
    const dirs = ["components", "app", "utility", "context", "types"].map((d) =>
      path.join(frontendRoot, d)
    );
    const hits: string[] = [];
    for (const dir of dirs) {
      for (const file of walkTsxFiles(dir)) {
        const src = readFileSync(file, "utf8");
        const n = countNoRestrictedSyntaxDisables(src);
        if (n > 0) {
          hits.push(`${path.relative(frontendRoot, file)}: ${n}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("reports number inputs even when an eslint-disable is present (allowInlineConfig false)", () => {
    const source = [
      "export const A = () => (",
      "  <input",
      "    // eslint-disable-next-line no-restricted-syntax -- reason",
      '    type="number"',
      "  />",
      ");",
    ].join("\n");
    const messages = lint(source, { allowInlineConfig: false });
    expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(
      true
    );
  });
});
