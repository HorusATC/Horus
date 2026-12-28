import type { ScenarioJson } from "@/types/scenario";
import type { MessageKey } from "@/utility/i18n/messages";
import { scenarioFromUnknown } from "@/utility/api/scenario";
import quickstartArrivalSample from "@/data/quickstart-arrival-sample.json";
import quickstartDepartureSample from "@/data/quickstart-departure-sample.json";
import quickstartArrivalOpenVector from "@/data/quickstart-arrival-open-vector.json";
import tokyoApproachScenario from "@/public/samples/tokyo-approach-scenario.json";
import tokyoWeatherScenario from "@/public/samples/tokyo-weather-scenario.json";
import hanedaTemplateJson from "@/data/haneda-template.json";

export const SAMPLE_SCENARIO_IDS = [
  "arrival-star",
  "departure-vamos",
  "arrival-open-vector",
  "tokyo-approach",
  "haneda-28",
  "tokyo-weather",
] as const;

export type SampleScenarioId = (typeof SAMPLE_SCENARIO_IDS)[number];

export type BundledScenarioPath =
  | `data/${string}.json`
  | `public/samples/${string}.json`;

type SampleScenario = {
  id: SampleScenarioId;
  labelKey: MessageKey;
  summaryKey: MessageKey;
  sourcePath: BundledScenarioPath;
  scenario: ScenarioJson;
};

type BundledExclusionReason =
  | "byte-identical-copy-of-data"
  | "staggered-spawn-demo-not-on-home-catalog";

export const BUNDLED_JSON_NOT_IN_CATALOG = {
  "public/samples/quickstart-arrival-open-vector.json":
    "byte-identical-copy-of-data",
  "public/samples/tokyo-staggered-arrival.json":
    "staggered-spawn-demo-not-on-home-catalog",
} as const satisfies Readonly<
  Partial<Record<BundledScenarioPath, BundledExclusionReason>>
>;

function entry(
  id: SampleScenarioId,
  labelKey: MessageKey,
  summaryKey: MessageKey,
  sourcePath: BundledScenarioPath,
  raw: unknown
): SampleScenario {
  const scenario = scenarioFromUnknown(raw);
  return {
    id,
    labelKey,
    summaryKey,
    sourcePath,
    scenario,
  };
}

export const SAMPLE_SCENARIOS: Readonly<
  Record<SampleScenarioId, SampleScenario>
> = {
  "arrival-star": entry(
    "arrival-star",
    "sample.arrival-star.label",
    "sample.arrival-star.summary",
    "data/quickstart-arrival-sample.json",
    quickstartArrivalSample
  ),
  "departure-vamos": entry(
    "departure-vamos",
    "sample.departure-vamos.label",
    "sample.departure-vamos.summary",
    "data/quickstart-departure-sample.json",
    quickstartDepartureSample
  ),
  "arrival-open-vector": entry(
    "arrival-open-vector",
    "sample.arrival-open-vector.label",
    "sample.arrival-open-vector.summary",
    "data/quickstart-arrival-open-vector.json",
    quickstartArrivalOpenVector
  ),
  "tokyo-approach": entry(
    "tokyo-approach",
    "sample.tokyo-approach.label",
    "sample.tokyo-approach.summary",
    "public/samples/tokyo-approach-scenario.json",
    tokyoApproachScenario
  ),
  "haneda-28": entry(
    "haneda-28",
    "sample.haneda-28.label",
    "sample.haneda-28.summary",
    "data/haneda-template.json",
    hanedaTemplateJson
  ),
  "tokyo-weather": entry(
    "tokyo-weather",
    "sample.tokyo-weather.label",
    "sample.tokyo-weather.summary",
    "public/samples/tokyo-weather-scenario.json",
    tokyoWeatherScenario
  ),
};
