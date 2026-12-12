/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { TSESLint } from "@typescript-eslint/utils";

type OverrideConfig = NonNullable<
  NonNullable<
    ConstructorParameters<typeof TSESLint.LegacyESLint>[0]
  >["overrideConfig"]
>;

const LAYERS_LOW_TO_HIGH = [
  "types",
  "data",
  "utility",
  "context",
  "components",
  "app",
] as const;

const root = path.join(__dirname, "..");
const { overrides } = JSON.parse(
  readFileSync(path.join(root, ".eslintrc.json"), "utf8")
) as { overrides: OverrideConfig["overrides"] };

async function restrictedImportMessages(
  filePath: string,
  source: string
): Promise<string[]> {
  const eslint = new TSESLint.LegacyESLint({
    cwd: root,
    useEslintrc: false,
    overrideConfig: {
      parser: "@typescript-eslint/parser",
      parserOptions: { sourceType: "module" },
      overrides,
    },
  });
  const [result] = await eslint.lintText(source, {
    filePath: path.join(root, filePath),
  });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId === "no-restricted-imports")
    .map((m) => m.message);
}

function pairs(higher: boolean): [string, string][] {
  const out: [string, string][] = [];
  LAYERS_LOW_TO_HIGH.forEach((from, i) => {
    LAYERS_LOW_TO_HIGH.forEach((to, j) => {
      if (higher ? j > i : j < i) out.push([from, to]);
    });
  });
  return out;
}

describe("eslint layer boundaries", () => {
  it("rejects an import from a higher layer", async () => {
    for (const [from, to] of pairs(true)) {
      const messages = await restrictedImportMessages(
        `${from}/fixture.ts`,
        `import { x } from "@/${to}/fixture";\nexport { x };\n`
      );
      expect(messages).toHaveLength(1);
      expect(messages[0]).toContain(`${from} は上位レイヤー`);
      expect(messages[0]).toContain(to);
    }
  });

  it("accepts an import from the same or a lower layer", async () => {
    for (const [from, to] of pairs(false)) {
      expect(
        await restrictedImportMessages(
          `${from}/fixture.ts`,
          `import { x } from "@/${to}/fixture";\nexport { x };\n`
        )
      ).toEqual([]);
    }
  });

  it("rejects relative, type-only and re-export forms", async () => {
    const sources = [
      'import { x } from "../../context/fixture";\nexport { x };\n',
      'import type { X } from "@/context/fixture";\nexport type { X };\n',
      'export { x } from "@/context/fixture";\n',
      'export * from "@/components/fixture";\n',
    ];
    for (const source of sources) {
      expect(
        await restrictedImportMessages("utility/api/fixture.ts", source)
      ).toHaveLength(1);
    }
  });
});
