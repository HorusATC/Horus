import {
  INT32_MAX,
  INT32_MIN,
  parseScenarioJson,
  toScenarioJsonString,
} from "@/utility/api/scenario";
import type { ScenarioJson } from "@/types/scenario";
import { AUTO_SPAWN_DIFFICULTY_PRESETS } from "./autoSpawnDifficultyPresets";
import { templatesForAutoSpawnSet } from "./autoSpawnTemplates";
import {
  autoSpawnEditorMatchesBlock,
  buildAutoSpawnBlock,
  defaultNormalAutoSpawnBlock,
  difficultyForAutoSpawnIntervalAndCap,
  intervalOptionsForValue,
  isAutoSpawnIntervalOption,
  isAutoSpawnMaxAircraftOption,
  matchAutoSpawnTemplateSetId,
  maxAircraftOptionsForValue,
  parseAutoSpawnSeedText,
  remapWeightsForTemplateSetChange,
  seedTextFromAutoSpawn,
  templatesForEditor,
  valuesFromAutoSpawnBlock,
  weightsFromAutoSpawn,
  type ScenarioAutoSpawnBlock,
} from "./scenarioAutoSpawnDraft";

const starTemplates = templatesForAutoSpawnSet("rjtt-star-arrivals");
const mixedTemplates = templatesForAutoSpawnSet(
  "rjtt-star-arrivals-and-vamos-departures"
);

describe("scenarioAutoSpawnDraft", () => {
  it("enables to a default NORMAL block", () => {
    const block = defaultNormalAutoSpawnBlock();
    expect(block.intervalSeconds).toBe(
      AUTO_SPAWN_DIFFICULTY_PRESETS.NORMAL.intervalSeconds
    );
    expect(block.maxAircraft).toBe(
      AUTO_SPAWN_DIFFICULTY_PRESETS.NORMAL.maxAircraft
    );
    expect(block.templates).toEqual(starTemplates);
    expect(block.seed).toBeUndefined();
    expect(block.templateWeights).toBeUndefined();
    expect(valuesFromAutoSpawnBlock(block).difficultyId).toBe("NORMAL");
    expect(valuesFromAutoSpawnBlock(block).enabled).toBe(true);
  });

  it("maps difficulty both ways including CUSTOM", () => {
    expect(difficultyForAutoSpawnIntervalAndCap(120, 5)).toBe("EASY");
    expect(difficultyForAutoSpawnIntervalAndCap(60, 10)).toBe("NORMAL");
    expect(difficultyForAutoSpawnIntervalAndCap(30, 20)).toBe("HARD");
    expect(difficultyForAutoSpawnIntervalAndCap(15, 10)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnIntervalAndCap(45, 7)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnIntervalAndCap(5, 1)).toBe("CUSTOM");
    expect(difficultyForAutoSpawnIntervalAndCap(3600, 100)).toBe("CUSTOM");
  });

  it("detects option-list membership at boundaries", () => {
    expect(isAutoSpawnIntervalOption(5)).toBe(false);
    expect(isAutoSpawnIntervalOption(15)).toBe(true);
    expect(isAutoSpawnIntervalOption(300)).toBe(true);
    expect(isAutoSpawnIntervalOption(3600)).toBe(false);
    expect(isAutoSpawnMaxAircraftOption(1)).toBe(false);
    expect(isAutoSpawnMaxAircraftOption(5)).toBe(true);
    expect(isAutoSpawnMaxAircraftOption(50)).toBe(true);
    expect(isAutoSpawnMaxAircraftOption(100)).toBe(false);
  });

  it("adds out-of-list interval and cap values to select options", () => {
    expect(intervalOptionsForValue(60)).toEqual([15, 30, 60, 120, 180, 300]);
    expect(intervalOptionsForValue(45)).toEqual([
      15, 30, 45, 60, 120, 180, 300,
    ]);
    expect(maxAircraftOptionsForValue(10)).toEqual([5, 10, 15, 20, 30, 50]);
    expect(maxAircraftOptionsForValue(7)).toEqual([5, 7, 10, 15, 20, 30, 50]);
  });

  it("matches known template sets and rejects unknown mixes", () => {
    expect(matchAutoSpawnTemplateSetId(starTemplates)).toBe(
      "rjtt-star-arrivals"
    );
    expect(matchAutoSpawnTemplateSetId(mixedTemplates)).toBe(
      "rjtt-star-arrivals-and-vamos-departures"
    );
    expect(
      matchAutoSpawnTemplateSetId(
        templatesForAutoSpawnSet("rjtt-vamos-departures")
      )
    ).toBe("rjtt-vamos-departures");
    expect(matchAutoSpawnTemplateSetId(starTemplates.slice(0, 1))).toBeNull();
  });

  it("remaps weights when the template set changes", () => {
    const remapped = remapWeightsForTemplateSetChange({
      previousSetId: "rjtt-star-arrivals",
      previousCustomTemplates: [],
      previousWeights: [4, 1, 1, 1, 1],
      nextSetId: "rjtt-star-arrivals-and-vamos-departures",
    });
    expect(remapped).toEqual([4, 1, 1, 1, 1, 1]);
    expect(remapped).toHaveLength(mixedTemplates.length);
  });

  it("parses seed text for empty, zero, negative, non-integer, and int32 bounds", () => {
    expect(parseAutoSpawnSeedText("")).toEqual({ ok: true, seed: undefined });
    expect(parseAutoSpawnSeedText("   ")).toEqual({
      ok: true,
      seed: undefined,
    });
    expect(parseAutoSpawnSeedText("0")).toEqual({ ok: true, seed: 0 });
    expect(parseAutoSpawnSeedText("-1")).toEqual({ ok: true, seed: -1 });
    expect(parseAutoSpawnSeedText(String(INT32_MIN))).toEqual({
      ok: true,
      seed: INT32_MIN,
    });
    expect(parseAutoSpawnSeedText(String(INT32_MAX))).toEqual({
      ok: true,
      seed: INT32_MAX,
    });
    expect(parseAutoSpawnSeedText("1.5").ok).toBe(false);
    expect(parseAutoSpawnSeedText("abc").ok).toBe(false);
    expect(parseAutoSpawnSeedText(String(INT32_MIN - 1)).ok).toBe(false);
    expect(parseAutoSpawnSeedText(String(INT32_MAX + 1)).ok).toBe(false);
  });

  it("omits seed and all-1 templateWeights when building a fresh block", () => {
    const built = buildAutoSpawnBlock({
      previous: undefined,
      intervalSeconds: 30,
      maxAircraft: 20,
      templates: mixedTemplates,
      templateWeights: [1, 1, 1, 1, 1, 1],
      seedText: "",
    });
    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    expect(built.block.seed).toBeUndefined();
    expect(built.block.templateWeights).toBeUndefined();
    expect(built.block.intervalSeconds).toBe(30);
    expect(built.block.maxAircraft).toBe(20);
    expect(Object.prototype.hasOwnProperty.call(built.block, "seed")).toBe(
      false
    );
    expect(
      Object.prototype.hasOwnProperty.call(built.block, "templateWeights")
    ).toBe(false);
  });

  it("writes seed and non-default weights when set", () => {
    const built = buildAutoSpawnBlock({
      previous: undefined,
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: starTemplates,
      templateWeights: [3, 1, 1, 1, 1],
      seedText: "42",
    });
    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    expect(built.block.seed).toBe(42);
    expect(built.block.templateWeights).toEqual([3, 1, 1, 1, 1]);
  });

  it("rejects invalid seed text without building", () => {
    const built = buildAutoSpawnBlock({
      previous: undefined,
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: starTemplates,
      templateWeights: [1, 1, 1, 1, 1],
      seedText: "1.25",
    });
    expect(built).toEqual({
      ok: false,
      errorKey: "fps.autoSpawn.error.seed",
    });
  });

  it("preserves a custom imported block byte-for-byte when unchanged", () => {
    const customTemplate = {
      ...starTemplates[0]!,
      flightPlan: {
        ...starTemplates[0]!.flightPlan,
        callsign: "CUSTOM1",
      },
    };
    const imported: ScenarioAutoSpawnBlock = {
      intervalSeconds: 45,
      maxAircraft: 7,
      templates: [customTemplate],
      seed: 99,
      templateWeights: [2],
    };
    const values = valuesFromAutoSpawnBlock(imported);
    expect(values.enabled).toBe(true);
    expect(values.templateSetId).toBeNull();
    expect(values.difficultyId).toBe("CUSTOM");
    expect(values.intervalSeconds).toBe(45);
    expect(values.maxAircraft).toBe(7);
    expect(values.customTemplates).toHaveLength(1);

    const built = buildAutoSpawnBlock({
      previous: imported,
      intervalSeconds: values.intervalSeconds,
      maxAircraft: values.maxAircraft,
      templates: templatesForEditor(
        values.templateSetId,
        values.customTemplates
      ),
      templateWeights: values.templateWeights,
      seedText: values.seedText,
    });
    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    expect(built.block).toBe(imported);
  });

  it("rebuilds when interval changes and omits all-1 weights and empty seed", () => {
    const customTemplate = {
      ...starTemplates[0]!,
      flightPlan: {
        ...starTemplates[0]!.flightPlan,
        callsign: "CUSTOM1",
      },
    };
    const imported: ScenarioAutoSpawnBlock = {
      intervalSeconds: 45,
      maxAircraft: 7,
      templates: [customTemplate],
      seed: null,
      templateWeights: [1],
    };
    const built = buildAutoSpawnBlock({
      previous: imported,
      intervalSeconds: 60,
      maxAircraft: 7,
      templates: [customTemplate],
      templateWeights: [1],
      seedText: "",
    });
    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    expect(built.block).not.toBe(imported);
    expect(built.block.intervalSeconds).toBe(60);
    expect(built.block.maxAircraft).toBe(7);
    expect(built.block.templates).toEqual([customTemplate]);
    expect(
      Object.prototype.hasOwnProperty.call(built.block, "templateWeights")
    ).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(built.block, "seed")).toBe(
      false
    );
  });

  it("derives disabled defaults when autoSpawn is absent", () => {
    const values = valuesFromAutoSpawnBlock(undefined);
    expect(values.enabled).toBe(false);
    expect(values.difficultyId).toBe("NORMAL");
    expect(values.seedText).toBe("");
    expect(values.customTemplates).toEqual([]);
    expect(values.templateSetId).toBe("rjtt-star-arrivals");
    expect(seedTextFromAutoSpawn(undefined)).toBe("");
    expect(weightsFromAutoSpawn(undefined, 3)).toEqual([1, 1, 1]);
  });

  it("round-trips an authored autoSpawn block through parseScenarioJson", () => {
    const built = buildAutoSpawnBlock({
      previous: undefined,
      intervalSeconds: 30,
      maxAircraft: 20,
      templates: mixedTemplates,
      templateWeights: [2, 1, 1, 1, 1, 1],
      seedText: "7",
    });
    expect(built.ok).toBe(true);
    if (!built.ok) {
      return;
    }
    const scenario: ScenarioJson = {
      aircraft: [],
      autoSpawn: built.block,
    };
    const json = toScenarioJsonString(scenario);
    expect(parseScenarioJson(json).autoSpawn).toEqual(built.block);
  });

  it("reports editor match helper for equal and unequal blocks", () => {
    const block = defaultNormalAutoSpawnBlock();
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: undefined,
      })
    ).toBe(true);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: 15,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: undefined,
      })
    ).toBe(false);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: 5,
        templates: block.templates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: undefined,
      })
    ).toBe(false);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: mixedTemplates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: undefined,
      })
    ).toBe(false);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [2, 1, 1, 1, 1],
        seed: undefined,
      })
    ).toBe(false);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: 1,
      })
    ).toBe(false);
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [1, 1],
        seed: undefined,
      })
    ).toBe(false);
  });

  it("treats null seed as matching omitted seed and covers weight length mismatch", () => {
    const block: ScenarioAutoSpawnBlock = {
      ...defaultNormalAutoSpawnBlock(),
      seed: null,
      templateWeights: [1, 1],
    };
    expect(
      autoSpawnEditorMatchesBlock({
        block,
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: weightsFromAutoSpawn(block, block.templates.length),
        seed: undefined,
      })
    ).toBe(true);
    expect(
      autoSpawnEditorMatchesBlock({
        block: { ...block, seed: 12 },
        intervalSeconds: block.intervalSeconds,
        maxAircraft: block.maxAircraft,
        templates: block.templates,
        templateWeights: [1, 1, 1, 1, 1],
        seed: 12,
      })
    ).toBe(true);
    expect(seedTextFromAutoSpawn(block)).toBe("");
    expect(seedTextFromAutoSpawn({ ...block, seed: 12 })).toBe("12");
    expect(weightsFromAutoSpawn(block, block.templates.length)).toEqual([
      1, 1, 1, 1, 1,
    ]);
    expect(
      weightsFromAutoSpawn(
        { ...defaultNormalAutoSpawnBlock(), templateWeights: [2, 3, 4, 5, 6] },
        5
      )
    ).toEqual([2, 3, 4, 5, 6]);
    expect(templatesForEditor(null, starTemplates.slice(0, 2))).toEqual(
      starTemplates.slice(0, 2)
    );
    expect(templatesForEditor("rjtt-vamos-departures", starTemplates)).toEqual(
      templatesForAutoSpawnSet("rjtt-vamos-departures")
    );
    const known = valuesFromAutoSpawnBlock(defaultNormalAutoSpawnBlock());
    expect(known.templateSetId).toBe("rjtt-star-arrivals");
    expect(known.customTemplates).toEqual([]);
    const custom = valuesFromAutoSpawnBlock({
      intervalSeconds: 45,
      maxAircraft: 7,
      templates: starTemplates.slice(0, 1),
    });
    expect(custom.templateSetId).toBeNull();
    expect(custom.customTemplates).toEqual(starTemplates.slice(0, 1));
  });

  it("sorts inserted custom interval and cap options without duplicates for known values", () => {
    expect(intervalOptionsForValue(15)).toEqual([15, 30, 60, 120, 180, 300]);
    expect(intervalOptionsForValue(300)).toEqual([15, 30, 60, 120, 180, 300]);
    expect(intervalOptionsForValue(5)).toEqual([5, 15, 30, 60, 120, 180, 300]);
    expect(intervalOptionsForValue(3600)).toEqual([
      15, 30, 60, 120, 180, 300, 3600,
    ]);
    expect(maxAircraftOptionsForValue(5)).toEqual([5, 10, 15, 20, 30, 50]);
    expect(maxAircraftOptionsForValue(50)).toEqual([5, 10, 15, 20, 30, 50]);
    expect(maxAircraftOptionsForValue(1)).toEqual([1, 5, 10, 15, 20, 30, 50]);
    expect(maxAircraftOptionsForValue(100)).toEqual([
      5, 10, 15, 20, 30, 50, 100,
    ]);
  });
});
