/**
 * @jest-environment node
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

const PRODUCTION_DIRS = [
  "components",
  "app",
  "utility",
  "context",
  "types",
] as const;

function lintNumberInputs(
  source: string,
  options: { filename?: string; allowInlineConfig?: boolean } = {}
): LintMessage[] {
  const linter = new Linter();
  linter.defineParser("ts", tsParser);
  return linter.verify(
    source,
    {
      parser: "ts",
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
      rules: { "no-restricted-syntax": ["error", ...NUMBER_INPUT_SELECTORS] },
    },
    {
      filename: options.filename ?? "components/example.tsx",
      allowInlineConfig: options.allowInlineConfig,
    }
  );
}

function walkProductionTsFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "node_modules" || name === ".next" || name === "reports") {
        continue;
      }
      walkProductionTsFiles(full, out);
    } else if (/\.(tsx|ts)$/.test(name) && !/\.(test|spec)\./.test(name)) {
      out.push(full);
    }
  }
  return out;
}

function productionSourceFiles(): string[] {
  const files: string[] = [];
  for (const d of PRODUCTION_DIRS) {
    walkProductionTsFiles(path.join(frontendRoot, d), files);
  }
  return files;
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
    const messages = lintNumberInputs(
      `export const A = () => <input type="number" value={1} />;`
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
    expect(messages[0]?.message).toMatch(/type="number"/);
  });

  it("reports it when other attributes come first", () => {
    const messages = lintNumberInputs(
      `export const A = () => <input id="x" step={100} type="number" />;`
    );
    expect(messages).toHaveLength(1);
  });

  it('reports type={"number"} (JSXExpressionContainer Literal)', () => {
    const messages = lintNumberInputs(
      `export const A = () => <input type={"number"} value={1} />;`
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
  });

  it("reports type={`number`} (TemplateLiteral with no expressions)", () => {
    const messages = lintNumberInputs(
      "export const A = () => <input type={`number`} value={1} />;"
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
  });

  it("allows text inputs and unrelated type attributes", () => {
    expect(
      lintNumberInputs(
        `export const A = () => <input type="text" inputMode="numeric" />;`
      )
    ).toHaveLength(0);
    expect(
      lintNumberInputs(
        `export const A = () => <button type="submit">x</button>;`
      )
    ).toHaveLength(0);
  });

  it("points the ban message at NumericTextInput", () => {
    for (const entry of NUMBER_INPUT_SELECTORS) {
      expect(entry.message).toMatch(/NumericTextInput/);
      expect(entry.message).not.toMatch(/eslint-disable/);
    }
  });

  it("reports zero number-input violations on production sources with allowInlineConfig false", () => {
    const hits: string[] = [];
    for (const file of productionSourceFiles()) {
      const src = readFileSync(file, "utf8");
      const relative = path.relative(frontendRoot, file);
      const messages = lintNumberInputs(src, {
        filename: relative,
        allowInlineConfig: false,
      });
      for (const m of messages) {
        if (m.ruleId === "no-restricted-syntax") {
          hits.push(`${relative}: ${m.message}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it.each([
    [
      "next-line",
      [
        "export const A = () => (",
        "  <input",
        "    // eslint-disable-next-line no-restricted-syntax -- reason",
        '    type="number"',
        "  />",
        ");",
      ].join("\n"),
    ],
    [
      "trailing line",
      [
        "export const A = () => (",
        '  <input type="number" // eslint-disable-line no-restricted-syntax -- reason',
        "  />",
        ");",
      ].join("\n"),
    ],
    [
      "JSX block",
      [
        "export const A = () => (",
        "  <>",
        "    {/* eslint-disable-next-line no-restricted-syntax */}",
        '    <input type="number" />',
        "  </>",
        ");",
      ].join("\n"),
    ],
    [
      "bare block",
      [
        "/* eslint-disable no-restricted-syntax */",
        'export const A = () => <input type="number" />;',
      ].join("\n"),
    ],
    [
      "reasonless next-line",
      [
        "export const A = () => (",
        "  <input",
        "    // eslint-disable-next-line no-restricted-syntax",
        '    type="number"',
        "  />",
        ");",
      ].join("\n"),
    ],
  ])(
    "fixture: allowInlineConfig false still reports type=number with %s disable",
    (_label, source) => {
      const messages = lintNumberInputs(source, { allowInlineConfig: false });
      expect(messages.some((m) => m.ruleId === "no-restricted-syntax")).toBe(
        true
      );
    }
  );
});
