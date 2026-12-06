/**
 * @jest-environment node
 *
 * Proves the committed ESLint config bans `<input type="number">` (and that the escape hatch works).
 * Reads the real rule entries from `.eslintrc.json`, so removing or weakening the selector fails here.
 */
import { readFileSync } from "node:fs";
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

const config = JSON.parse(
  readFileSync(path.join(__dirname, "..", ".eslintrc.json"), "utf8")
) as { rules: Record<string, unknown[]> };
const restricted = (config.rules["no-restricted-syntax"]?.slice(1) ??
  []) as RestrictedEntry[];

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

describe("eslint: no <input type=number>", () => {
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
});
