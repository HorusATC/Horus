/**
 * @jest-environment node
 *
 * Proves the committed ESLint config bans `<input type="number">` (and that the escape hatch works).
 * Reads the real rule entries from `.eslintrc.json`, so removing or weakening the selector fails here.
 * Also scans production sources so every `no-restricted-syntax` disable carries a non-empty `--` reason
 * (plugin-free stand-in for eslint-comments/require-description).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

// `eslint` ships no types and `@types/eslint` is not a dependency, so keep a minimal local shape.
type LintMessage = { ruleId: string | null; message: string };
type LinterLike = {
  defineParser(name: string, parser: unknown): void;
  verify(
    source: string,
    config: unknown,
    options: { filename: string }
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

function lint(source: string): LintMessage[] {
  const linter = new Linter();
  linter.defineParser("ts", tsParser);
  return linter.verify(
    source,
    {
      parser: "ts",
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
      rules: { "no-restricted-syntax": ["error", ...restricted] },
    },
    { filename: "components/example.tsx" }
  );
}

/** Lines that disable no-restricted-syntax without a non-empty `-- reason`. */
export function reasonlessNoRestrictedSyntaxDisables(
  source: string
): { line: number; text: string }[] {
  const hits: { line: number; text: string }[] = [];
  const lines = source.split(/\r?\n/);
  const disable = /^\s*\/\/\s*eslint-disable(?:-next-line|-line)?\s+([^\n]*)$/;
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i] ?? "";
    const m = text.match(disable);
    if (!m) continue;
    const body = m[1] ?? "";
    if (!/(?:^|,)\s*no-restricted-syntax(?:\s|,|$)/.test(body)) continue;
    const dash = body.indexOf("--");
    const reason = dash < 0 ? "" : body.slice(dash + 2).trim();
    if (reason.length === 0) {
      hits.push({ line: i + 1, text: text.trim() });
    }
  }
  return hits;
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

  it("honors a justified eslint-disable-next-line", () => {
    const source = [
      "export const A = () => (",
      "  <input",
      "    // eslint-disable-next-line no-restricted-syntax -- reason",
      '    type="number"',
      "  />",
      ");",
    ].join("\n");
    expect(lint(source)).toHaveLength(0);
  });

  it("flags a reasonless no-restricted-syntax disable (mutant / fixture)", () => {
    const missingDash = [
      "export const A = () => (",
      "  <input",
      "    // eslint-disable-next-line no-restricted-syntax",
      '    type="number"',
      "  />",
      ");",
    ].join("\n");
    const emptyReason = [
      "export const A = () => (",
      "  <input",
      "    // eslint-disable-next-line no-restricted-syntax --",
      '    type="number"',
      "  />",
      ");",
    ].join("\n");
    expect(reasonlessNoRestrictedSyntaxDisables(missingDash)).toEqual([
      {
        line: 3,
        text: "// eslint-disable-next-line no-restricted-syntax",
      },
    ]);
    expect(reasonlessNoRestrictedSyntaxDisables(emptyReason)).toEqual([
      {
        line: 3,
        text: "// eslint-disable-next-line no-restricted-syntax --",
      },
    ]);
    expect(
      reasonlessNoRestrictedSyntaxDisables(
        "// eslint-disable-next-line no-restricted-syntax -- legacy: keep for now"
      )
    ).toEqual([]);
  });

  it("requires a non-empty -- reason on every production no-restricted-syntax disable", () => {
    const dirs = ["components", "app", "utility", "context", "types"].map((d) =>
      path.join(frontendRoot, d)
    );
    const hits: string[] = [];
    for (const dir of dirs) {
      for (const file of walkTsxFiles(dir)) {
        const src = readFileSync(file, "utf8");
        for (const h of reasonlessNoRestrictedSyntaxDisables(src)) {
          hits.push(
            `${path.relative(frontendRoot, file)}:${h.line}: ${h.text}`
          );
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
