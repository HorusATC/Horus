import type { components } from "@/types/api.generated";
import type { ScenarioAircraft } from "@/types/scenario";
import type { MessageKey } from "@/utility/i18n";
import { INT32_MAX, INT32_MIN } from "@/utility/api/scenario";
import { parseNumericText } from "@/utility/input/parseNumericText";
import {
  AUTO_SPAWN_DIFFICULTY_PRESETS,
  DEFAULT_AUTO_SPAWN_DIFFICULTY_ID,
  type AutoSpawnDifficultyId,
} from "@/utility/scenario/autoSpawnDifficultyPresets";
import {
  AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS,
  AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS,
  AUTO_SPAWN_TEMPLATE_SET_IDS,
  DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS,
  DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT,
  DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID,
  templatesForAutoSpawnSet,
  type AutoSpawnIntervalSeconds,
  type AutoSpawnMaxAircraft,
  type AutoSpawnTemplateSetId,
} from "@/utility/scenario/autoSpawnTemplates";
import {
  defaultTemplateWeights,
  remappedTemplateWeights,
  templateWeightsForStartRequest,
} from "@/utility/scenario/autoSpawnTemplateWeights";

export type ScenarioAutoSpawnBlock =
  components["schemas"]["AutoSpawnStartRequestDto"];

export const AUTO_SPAWN_SEED_RULE = {
  kind: "integer",
  min: INT32_MIN,
  max: INT32_MAX,
} as const;

const INTERVAL_OPTION_SET = new Set<number>(
  AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS
);
const MAX_AIRCRAFT_OPTION_SET = new Set<number>(
  AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS
);

export function isAutoSpawnIntervalOption(
  value: number
): value is AutoSpawnIntervalSeconds {
  return INTERVAL_OPTION_SET.has(value);
}

export function isAutoSpawnMaxAircraftOption(
  value: number
): value is AutoSpawnMaxAircraft {
  return MAX_AIRCRAFT_OPTION_SET.has(value);
}

export function difficultyForAutoSpawnIntervalAndCap(
  intervalSeconds: number,
  maxAircraft: number
): AutoSpawnDifficultyId {
  for (const id of ["EASY", "NORMAL", "HARD"] as const) {
    const preset = AUTO_SPAWN_DIFFICULTY_PRESETS[id];
    if (
      preset.intervalSeconds === intervalSeconds &&
      preset.maxAircraft === maxAircraft
    ) {
      return id;
    }
  }
  return "CUSTOM";
}

export function matchAutoSpawnTemplateSetId(
  templates: readonly ScenarioAircraft[]
): AutoSpawnTemplateSetId | null {
  const encoded = JSON.stringify(templates);
  for (const id of AUTO_SPAWN_TEMPLATE_SET_IDS) {
    if (JSON.stringify(templatesForAutoSpawnSet(id)) === encoded) {
      return id;
    }
  }
  return null;
}

export function intervalOptionsForValue(current: number): number[] {
  if (isAutoSpawnIntervalOption(current)) {
    return [...AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS];
  }
  return [...AUTO_SPAWN_INTERVAL_SECONDS_OPTIONS, current].sort(
    (left, right) => left - right
  );
}

export function maxAircraftOptionsForValue(current: number): number[] {
  if (isAutoSpawnMaxAircraftOption(current)) {
    return [...AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS];
  }
  return [...AUTO_SPAWN_MAX_AIRCRAFT_OPTIONS, current].sort(
    (left, right) => left - right
  );
}

export function seedTextFromAutoSpawn(
  autoSpawn: ScenarioAutoSpawnBlock | undefined
): string {
  if (autoSpawn === undefined) {
    return "";
  }
  if (autoSpawn.seed === undefined || autoSpawn.seed === null) {
    return "";
  }
  return String(autoSpawn.seed);
}

export function weightsFromAutoSpawn(
  autoSpawn: ScenarioAutoSpawnBlock | undefined,
  templateCount: number
): number[] {
  const weights = autoSpawn?.templateWeights;
  if (weights == null || weights.length !== templateCount) {
    return defaultTemplateWeights(templateCount);
  }
  return [...weights];
}

export function parseAutoSpawnSeedText(
  text: string
):
  | { ok: true; seed: number | undefined }
  | { ok: false; errorKey: MessageKey } {
  const trimmed = text.trim();
  if (trimmed === "") {
    return { ok: true, seed: undefined };
  }
  const parsed = parseNumericText(trimmed, AUTO_SPAWN_SEED_RULE);
  if (!parsed.ok) {
    return { ok: false, errorKey: "fps.autoSpawn.error.seed" };
  }
  return { ok: true, seed: parsed.value };
}

export function defaultNormalAutoSpawnBlock(): ScenarioAutoSpawnBlock {
  const preset = AUTO_SPAWN_DIFFICULTY_PRESETS.NORMAL;
  return {
    intervalSeconds: preset.intervalSeconds,
    maxAircraft: preset.maxAircraft,
    templates: templatesForAutoSpawnSet(DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID),
  };
}

export function templatesForEditor(
  templateSetId: AutoSpawnTemplateSetId | null,
  customTemplates: readonly ScenarioAircraft[]
): ScenarioAircraft[] {
  if (templateSetId === null) {
    return [...customTemplates];
  }
  return templatesForAutoSpawnSet(templateSetId);
}

export function remapWeightsForTemplateSetChange(input: {
  previousSetId: AutoSpawnTemplateSetId | null;
  previousCustomTemplates: readonly ScenarioAircraft[];
  previousWeights: readonly number[];
  nextSetId: AutoSpawnTemplateSetId;
}): number[] {
  const previousTemplates = templatesForEditor(
    input.previousSetId,
    input.previousCustomTemplates
  );
  const nextTemplates = templatesForAutoSpawnSet(input.nextSetId);
  return remappedTemplateWeights(
    previousTemplates.map((template) => template.flightPlan.callsign),
    input.previousWeights,
    nextTemplates.map((template) => template.flightPlan.callsign)
  );
}

function sameNumberArray(
  left: readonly number[] | null | undefined,
  right: readonly number[] | null | undefined
): boolean {
  if (left == null && right == null) {
    return true;
  }
  if (left == null || right == null) {
    return false;
  }
  if (left.length !== right.length) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return false;
    }
  }
  return true;
}

function sameSeed(
  left: number | null | undefined,
  right: number | undefined
): boolean {
  if (left === undefined || left === null) {
    return right === undefined;
  }
  return left === right;
}

export function autoSpawnEditorMatchesBlock(input: {
  block: ScenarioAutoSpawnBlock;
  intervalSeconds: number;
  maxAircraft: number;
  templates: readonly ScenarioAircraft[];
  templateWeights: readonly number[];
  seed: number | undefined;
}): boolean {
  if (input.block.intervalSeconds !== input.intervalSeconds) {
    return false;
  }
  if (input.block.maxAircraft !== input.maxAircraft) {
    return false;
  }
  if (
    JSON.stringify(input.block.templates) !== JSON.stringify(input.templates)
  ) {
    return false;
  }
  const blockWeights = weightsFromAutoSpawn(
    input.block,
    input.block.templates.length
  );
  if (!sameNumberArray(blockWeights, input.templateWeights)) {
    return false;
  }
  return sameSeed(input.block.seed, input.seed);
}

export function buildAutoSpawnBlock(input: {
  previous: ScenarioAutoSpawnBlock | undefined;
  intervalSeconds: number;
  maxAircraft: number;
  templates: readonly ScenarioAircraft[];
  templateWeights: readonly number[];
  seedText: string;
}):
  | { ok: true; block: ScenarioAutoSpawnBlock }
  | { ok: false; errorKey: MessageKey } {
  const seedParsed = parseAutoSpawnSeedText(input.seedText);
  if (!seedParsed.ok) {
    return { ok: false, errorKey: seedParsed.errorKey };
  }

  if (
    input.previous !== undefined &&
    autoSpawnEditorMatchesBlock({
      block: input.previous,
      intervalSeconds: input.intervalSeconds,
      maxAircraft: input.maxAircraft,
      templates: input.templates,
      templateWeights: input.templateWeights,
      seed: seedParsed.seed,
    })
  ) {
    return { ok: true, block: input.previous };
  }

  const desiredWeights = templateWeightsForStartRequest(input.templateWeights);
  const previous = input.previous;
  const previousRecord = previous as Record<string, unknown> | undefined;
  const previousKeyOrder: string[] = [];
  const extras: Record<string, unknown> = {};
  if (previousRecord !== undefined) {
    for (const key of Object.keys(previousRecord)) {
      previousKeyOrder.push(key);
      if (
        key !== "intervalSeconds" &&
        key !== "maxAircraft" &&
        key !== "templates" &&
        key !== "templateWeights" &&
        key !== "seed"
      ) {
        extras[key] = previousRecord[key];
      }
    }
  }

  const templatesUnchanged =
    previous !== undefined &&
    JSON.stringify(previous.templates) === JSON.stringify(input.templates);
  const previousEffectiveWeights =
    previous === undefined
      ? null
      : weightsFromAutoSpawn(previous, previous.templates.length);
  const weightsUnchanged =
    previousEffectiveWeights !== null &&
    sameNumberArray(previousEffectiveWeights, input.templateWeights);
  const seedUnchanged =
    previous !== undefined && sameSeed(previous.seed, seedParsed.seed);

  const keepPreviousWeightsKey =
    weightsUnchanged &&
    previousRecord !== undefined &&
    Object.prototype.hasOwnProperty.call(previousRecord, "templateWeights");
  const keepPreviousSeedKey =
    seedUnchanged &&
    previousRecord !== undefined &&
    Object.prototype.hasOwnProperty.call(previousRecord, "seed");
  const writeFreshWeights =
    !keepPreviousWeightsKey && desiredWeights !== undefined;
  const writeFreshSeed = !keepPreviousSeedKey && seedParsed.seed !== undefined;

  const orderedKeys: string[] = [];
  const seen = new Set<string>();
  const addKey = (key: string) => {
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    orderedKeys.push(key);
  };

  for (const key of previousKeyOrder) {
    if (key === "seed" && !keepPreviousSeedKey && !writeFreshSeed) {
      continue;
    }
    if (
      key === "templateWeights" &&
      !keepPreviousWeightsKey &&
      !writeFreshWeights
    ) {
      continue;
    }
    addKey(key);
  }
  addKey("intervalSeconds");
  addKey("maxAircraft");
  addKey("templates");
  if (keepPreviousWeightsKey || writeFreshWeights) {
    addKey("templateWeights");
  }
  if (keepPreviousSeedKey || writeFreshSeed) {
    addKey("seed");
  }

  const block: Record<string, unknown> = {};
  for (const key of orderedKeys) {
    if (key === "intervalSeconds") {
      block.intervalSeconds = input.intervalSeconds;
      continue;
    }
    if (key === "maxAircraft") {
      block.maxAircraft = input.maxAircraft;
      continue;
    }
    if (key === "templates") {
      if (templatesUnchanged && previous !== undefined) {
        block.templates = previous.templates;
      } else {
        block.templates = [...input.templates];
      }
      continue;
    }
    if (key === "templateWeights") {
      if (keepPreviousWeightsKey && previous !== undefined) {
        block.templateWeights = previous.templateWeights;
      } else {
        block.templateWeights = desiredWeights;
      }
      continue;
    }
    if (key === "seed") {
      if (keepPreviousSeedKey && previous !== undefined) {
        block.seed = previous.seed;
      } else {
        block.seed = seedParsed.seed;
      }
      continue;
    }
    block[key] = extras[key];
  }

  return { ok: true, block: block as ScenarioAutoSpawnBlock };
}

export function valuesFromAutoSpawnBlock(
  autoSpawn: ScenarioAutoSpawnBlock | undefined
): {
  enabled: boolean;
  difficultyId: AutoSpawnDifficultyId;
  intervalSeconds: number;
  maxAircraft: number;
  templateSetId: AutoSpawnTemplateSetId | null;
  customTemplates: ScenarioAircraft[];
  templateWeights: number[];
  seedText: string;
} {
  if (autoSpawn === undefined) {
    return {
      enabled: false,
      difficultyId: DEFAULT_AUTO_SPAWN_DIFFICULTY_ID,
      intervalSeconds: DEFAULT_AUTO_SPAWN_INTERVAL_SECONDS,
      maxAircraft: DEFAULT_AUTO_SPAWN_MAX_AIRCRAFT,
      templateSetId: DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID,
      customTemplates: [],
      templateWeights: defaultTemplateWeights(
        templatesForAutoSpawnSet(DEFAULT_AUTO_SPAWN_TEMPLATE_SET_ID).length
      ),
      seedText: "",
    };
  }

  const templateSetId = matchAutoSpawnTemplateSetId(autoSpawn.templates);
  const customTemplates =
    templateSetId === null ? [...autoSpawn.templates] : [];
  const templateCount = autoSpawn.templates.length;
  return {
    enabled: true,
    difficultyId: difficultyForAutoSpawnIntervalAndCap(
      autoSpawn.intervalSeconds,
      autoSpawn.maxAircraft
    ),
    intervalSeconds: autoSpawn.intervalSeconds,
    maxAircraft: autoSpawn.maxAircraft,
    templateSetId,
    customTemplates,
    templateWeights: weightsFromAutoSpawn(autoSpawn, templateCount),
    seedText: seedTextFromAutoSpawn(autoSpawn),
  };
}
