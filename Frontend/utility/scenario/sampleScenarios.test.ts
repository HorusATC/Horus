import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { scenarioFromUnknown } from "@/utility/api/scenario";
import { translate } from "@/utility/i18n";
import {
  BUNDLED_JSON_NOT_IN_CATALOG,
  SAMPLE_SCENARIO_IDS,
  SAMPLE_SCENARIOS,
  type BundledScenarioPath,
  type SampleScenarioId,
} from "./sampleScenarios";

const frontendRoot = path.join(__dirname, "../..");

function listBundledJsonFiles(): BundledScenarioPath[] {
  const paths: BundledScenarioPath[] = [];
  for (const name of readdirSync(path.join(frontendRoot, "data"))) {
    if (name.endsWith(".json")) {
      paths.push(`data/${name}` as BundledScenarioPath);
    }
  }
  for (const name of readdirSync(path.join(frontendRoot, "public/samples"))) {
    if (name.endsWith(".json")) {
      paths.push(`public/samples/${name}` as BundledScenarioPath);
    }
  }
  return paths.sort();
}

describe("SAMPLE_SCENARIOS catalog", () => {
  it("covers every bundled JSON via catalog or exclusion table", () => {
    const catalogPaths = new Set(
      SAMPLE_SCENARIO_IDS.map((id) => SAMPLE_SCENARIOS[id].sourcePath)
    );
    const excludedPaths = new Set(Object.keys(BUNDLED_JSON_NOT_IN_CATALOG));
    const bundled = listBundledJsonFiles();
    expect(bundled.length).toBeGreaterThan(0);
    for (const filePath of bundled) {
      const inCatalog = catalogPaths.has(filePath);
      const excluded = excludedPaths.has(filePath);
      expect(inCatalog || excluded).toBe(true);
      expect(inCatalog && excluded).toBe(false);
    }
  });

  it("keeps the excluded public/samples copy byte-identical to data/", () => {
    const excluded = "public/samples/quickstart-arrival-open-vector.json";
    expect(BUNDLED_JSON_NOT_IN_CATALOG[excluded]).toBe(
      "byte-identical-copy-of-data"
    );
    const copy = readFileSync(path.join(frontendRoot, excluded));
    const original = readFileSync(
      path.join(frontendRoot, "data/quickstart-arrival-open-vector.json")
    );
    expect(Buffer.compare(copy, original)).toBe(0);
  });

  it("keeps sample ids unique and ordered as SAMPLE_SCENARIO_IDS", () => {
    expect(SAMPLE_SCENARIO_IDS).toEqual([
      "arrival-star",
      "departure-vamos",
      "arrival-open-vector",
      "tokyo-approach",
      "haneda-28",
      "tokyo-weather",
    ]);
    expect(new Set(SAMPLE_SCENARIO_IDS).size).toBe(SAMPLE_SCENARIO_IDS.length);
    for (const id of SAMPLE_SCENARIO_IDS) {
      expect(SAMPLE_SCENARIOS[id].id).toBe(id);
    }
  });

  it("keeps the two existing start-button labels word for word via ja dictionary", () => {
    expect(translate("ja", SAMPLE_SCENARIOS["arrival-star"].labelKey)).toBe(
      "START WITH SAMPLE (サンプルで始める)"
    );
    expect(translate("ja", SAMPLE_SCENARIOS["departure-vamos"].labelKey)).toBe(
      "START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)"
    );
  });

  it.each<[SampleScenarioId, number]>([
    ["arrival-star", 5],
    ["departure-vamos", 1],
    ["arrival-open-vector", 5],
    ["tokyo-approach", 3],
    ["haneda-28", 28],
    ["tokyo-weather", 3],
  ])(
    "exposes aircraft count %s = %i from scenario.aircraft.length",
    (id, n) => {
      const sample = SAMPLE_SCENARIOS[id];
      expect(sample.scenario.aircraft.length).toBe(n);
      expect(
        translate("en", sample.summaryKey, { count: n }).startsWith(
          `${n} aircraft ·`
        )
      ).toBe(true);
      expect(
        translate("ja", sample.summaryKey, { count: n }).startsWith(`${n} 機 ·`)
      ).toBe(true);
    }
  );

  it("passes every catalog entry through scenarioFromUnknown", () => {
    for (const id of SAMPLE_SCENARIO_IDS) {
      const raw = JSON.parse(
        readFileSync(
          path.join(frontendRoot, SAMPLE_SCENARIOS[id].sourcePath),
          "utf8"
        )
      ) as unknown;
      const parsed = scenarioFromUnknown(raw);
      expect(parsed.aircraft.length).toBe(
        SAMPLE_SCENARIOS[id].scenario.aircraft.length
      );
    }
  });

  it("parses tokyo-staggered-arrival.json with staggered spawnTime and non-empty routes", () => {
    const staggeredPath = "public/samples/tokyo-staggered-arrival.json";
    expect(BUNDLED_JSON_NOT_IN_CATALOG[staggeredPath]).toBe(
      "staggered-spawn-demo-not-on-home-catalog"
    );
    const raw = JSON.parse(
      readFileSync(path.join(frontendRoot, staggeredPath), "utf8")
    ) as unknown;
    const parsed = scenarioFromUnknown(raw);
    expect(parsed.aircraft).toHaveLength(3);
    expect(parsed.aircraft.map((a) => a.spawnTime)).toEqual([0, 60, 120]);
    for (const ac of parsed.aircraft) {
      expect(ac.flightPlan.route.length).toBeGreaterThan(0);
      expect(ac.flightPlan.departureAirport).toMatch(/^RJ/);
      expect(ac.flightPlan.arrivalAirport).toMatch(/^RJ/);
    }
  });

  it("parses tokyo-weather catalog entry with non-empty cells and windProfile", () => {
    const weatherPath = "public/samples/tokyo-weather-scenario.json";
    expect(SAMPLE_SCENARIOS["tokyo-weather"].sourcePath).toBe(weatherPath);
    expect(Object.keys(BUNDLED_JSON_NOT_IN_CATALOG)).not.toContain(weatherPath);
    const raw = JSON.parse(
      readFileSync(path.join(frontendRoot, weatherPath), "utf8")
    ) as unknown;
    const parsed = scenarioFromUnknown(raw);
    expect(parsed.aircraft).toHaveLength(3);
    expect(parsed.weather).toBeDefined();
    expect(parsed.weather?.cells.length).toBeGreaterThan(0);
    expect(parsed.weather?.windProfile?.length).toBeGreaterThan(0);
    const heavy = parsed.weather?.cells.find(
      (cell) => cell.intensity === "HEAVY"
    );
    expect(heavy?.driftSpeedKt).toBe(30);
    expect(heavy?.driftHeadingDeg).toBe(90);
    for (const cell of parsed.weather?.cells ?? []) {
      if (cell.intensity === "HEAVY") {
        continue;
      }
      expect(cell.driftSpeedKt).toBeUndefined();
      expect(cell.driftHeadingDeg).toBeUndefined();
    }
  });
});
