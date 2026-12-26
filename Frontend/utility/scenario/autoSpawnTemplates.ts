import type { ScenarioAircraft } from "@/types/scenario";
import { SAMPLE_SCENARIOS } from "@/utility/scenario/sampleScenarios";

export const AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS = [
  15, 30, 60, 120, 180, 300,
] as const;

export type AutoSpawnIntervalSeconds =
  (typeof AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS)[number];

export const DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS: AutoSpawnIntervalSeconds = 60;

export const AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS = [5, 10, 15, 20, 30, 50] as const;

export type AutoSpawnMaxAircraft =
  (typeof AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS)[number];

export const DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT: AutoSpawnMaxAircraft = 10;

export const AUTO_SPAWN_TEMPLATE_SET_IDS = [
  "rjtt-star-arrivals",
  "rjtt-vamos-departures",
  "rjtt-star-arrivals-and-vamos-departures",
] as const;

export type AutoSpawnTemplateSetId =
  (typeof AUTO_SPAWN_TEMPLATE_SET_IDS)[number];

export const DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID: AutoSpawnTemplateSetId =
  "rjtt-star-arrivals";

export const AUTO_SPAWN_TEMPLATE_SET_OPTIONS: ReadonlyArray<{
  id: AutoSpawnTemplateSetId;
  label: string;
}> = [
  { id: "rjtt-star-arrivals", label: "RJTT STAR arrivals" },
  { id: "rjtt-vamos-departures", label: "RJTT VAMOS departures" },
  {
    id: "rjtt-star-arrivals-and-vamos-departures",
    label: "RJTT STAR arrivals + VAMOS departures",
  },
];

export function templatesForAutoSpawnSet(
  id: AutoSpawnTemplateSetId
): ScenarioAircraft[] {
  const arrivals = SAMPLE_SCENARIOS["arrival-star"].scenario.aircraft;
  const departures = SAMPLE_SCENARIOS["departure-vamos"].scenario.aircraft;
  switch (id) {
    case "rjtt-star-arrivals":
      return [...arrivals];
    case "rjtt-vamos-departures":
      return [...departures];
    case "rjtt-star-arrivals-and-vamos-departures":
      return [...arrivals, ...departures];
  }
}
