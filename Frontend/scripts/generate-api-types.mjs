import { readFileSync, writeFileSync } from "node:fs";
import openapiTS, { astToString } from "openapi-typescript";
import { format, resolveConfig } from "prettier";

const target = new URL("../types/api.generated.ts", import.meta.url);
const source = new URL("../../Backend/openapi.json", import.meta.url);

const raw = astToString(await openapiTS(source));
const generated = await format(raw, {
  ...(await resolveConfig(target.pathname)),
  filepath: target.pathname,
});

if (process.argv.includes("--check")) {
  if (readFileSync(target, "utf8") !== generated) {
    console.error("types/api.generated.ts is stale; run npm run api:generate");
    process.exit(1);
  }
} else {
  writeFileSync(target, generated);
}
