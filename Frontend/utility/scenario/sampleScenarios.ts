import type { ScenarioJson } from "@/types/scenario";
import { scenarioFromUnknown } from "@/utility/api/scenario";
import quickstartArrivalSample from "@/data/quickstart-arrival-sample.json";
import quickstartDepartureSample from "@/data/quickstart-departure-sample.json";
import quickstartArrivalOpenVector from "@/data/quickstart-arrival-open-vector.json";
import tokyoApproachScenario from "@/public/samples/tokyo-approach-scenario.json";
import hanedaTemplateJson from "@/data/haneda-template.json";

export const SAMPLE_SCENARIO_IDS = [
  "arrival-star",
  "departure-vamos",
  "arrival-open-vector",
  "tokyo-approach",
  "haneda-28",
] as const;

export type SampleScenarioId = (typeof SAMPLE_SCENARIO_IDS)[number];

export type BundledScenarioPath =
  | `data/${string}.json`
  | `public/samples/${string}.json`;

type SampleScenario = {
  id: SampleScenarioId;
  label: string;
  summary: string;
  sourcePath: BundledScenarioPath;
  scenario: ScenarioJson;
};

type BundledExclusionReason =
  | "byte-identical-copy-of-data"
  | "staggered-spawn-demo-not-on-home-catalog"
  | "weather-cells-and-wind-profile-demo-not-on-home-catalog";

export const BUNDLED_JSON_NOT_IN_CATALOG = {
  "public/samples/quickstart-arrival-open-vector.json":
    "byte-identical-copy-of-data",
  // Demo for GET /api/scenario/scheduled Operator UI; not a 6th Home START button.
  "public/samples/tokyo-staggered-arrival.json":
    "staggered-spawn-demo-not-on-home-catalog",
  "public/samples/tokyo-weather-scenario.json":
    "weather-cells-and-wind-profile-demo-not-on-home-catalog",
} as const satisfies Readonly<
  Partial<Record<BundledScenarioPath, BundledExclusionReason>>
>;

function entry(
  id: SampleScenarioId,
  label: string,
  summarySuffix: string,
  sourcePath: BundledScenarioPath,
  raw: unknown
): SampleScenario {
  const scenario = scenarioFromUnknown(raw);
  return {
    id,
    label,
    summary: `${scenario.aircraft.length} aircraft · ${summarySuffix}`,
    sourcePath,
    scenario,
  };
}

export const SAMPLE_SCENARIOS: Readonly<
  Record<SampleScenarioId, SampleScenario>
> = {
  "arrival-star": entry(
    "arrival-star",
    "START WITH SAMPLE (サンプルで始める)",
    "RJTT RNAV STAR · ATIS 34L",
    "data/quickstart-arrival-sample.json",
    quickstartArrivalSample
  ),
  "departure-vamos": entry(
    "departure-vamos",
    "START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)",
    "RJTT VAMOS FOUR · ATIS 34L",
    "data/quickstart-departure-sample.json",
    quickstartDepartureSample
  ),
  "arrival-open-vector": entry(
    "arrival-open-vector",
    "START OPEN-VECTOR ARRIVALS (経路なし到着・誘導練習)",
    "open vector (no STAR) · ATIS default 16R",
    "data/quickstart-arrival-open-vector.json",
    quickstartArrivalOpenVector
  ),
  "tokyo-approach": entry(
    "tokyo-approach",
    "START TOKYO APPROACH SAMPLE (東京アプローチ 3 機)",
    "Tokyo Approach · ATIS default 16R",
    "public/samples/tokyo-approach-scenario.json",
    tokyoApproachScenario
  ),
  "haneda-28": entry(
    "haneda-28",
    "START HANEDA 28-AIRCRAFT SAMPLE (羽田 28 機・混雑)",
    "Haneda congestion · STCA on start",
    "data/haneda-template.json",
    hanedaTemplateJson
  ),
};
