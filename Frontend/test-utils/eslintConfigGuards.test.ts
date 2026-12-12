/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(__dirname, "..");

describe("eslint config guards", () => {
  it("keeps noInlineConfig and exhaustive-deps as error in .eslintrc.json", () => {
    const config = JSON.parse(
      readFileSync(path.join(root, ".eslintrc.json"), "utf8")
    ) as {
      noInlineConfig?: boolean;
      rules?: Record<string, unknown>;
    };
    expect(config.noInlineConfig).toBe(true);
    expect(config.rules?.["react-hooks/exhaustive-deps"]).toBe("error");
  });

  it("fails lint on warnings via --max-warnings 0", () => {
    const pkg = JSON.parse(
      readFileSync(path.join(root, "package.json"), "utf8")
    ) as { scripts?: { lint?: string } };
    expect(pkg.scripts?.lint ?? "").toContain("--max-warnings 0");
  });
});
