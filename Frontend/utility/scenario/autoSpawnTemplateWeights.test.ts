import {
  AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS,
  DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT,
  defaultTemplateWeights,
  formatTemplateWeightsStatus,
  remappedTemplateWeights,
  templateWeightsForStartRequest,
} from "./autoSpawnTemplateWeights";

describe("autoSpawnTemplateWeights", () => {
  it("exposes weights 1..10 with default 1", () => {
    expect([...AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT).toBe(1);
  });

  it("builds an all-ones weight list for the template count", () => {
    expect(defaultTemplateWeights(0)).toEqual([]);
    expect(defaultTemplateWeights(3)).toEqual([1, 1, 1]);
  });

  it("omits templateWeights from the start request when every weight is 1", () => {
    expect(templateWeightsForStartRequest([1, 1, 1])).toBeUndefined();
    expect(templateWeightsForStartRequest([])).toBeUndefined();
  });

  it("returns a copy of non-default weights for the start request", () => {
    const weights = [3, 1, 2];
    const result = templateWeightsForStartRequest(weights);
    expect(result).toEqual([3, 1, 2]);
    expect(result).not.toBe(weights);
  });

  it("keeps weights for still-selected callsigns and defaults new ones to 1", () => {
    expect(
      remappedTemplateWeights(
        ["ANA101", "JAL202", "SKY303"],
        [3, 5, 2],
        ["ANA101", "JAL202", "SKY303", "JAL900"]
      )
    ).toEqual([3, 5, 2, 1]);
    expect(
      remappedTemplateWeights(
        ["ANA101", "JAL202", "SKY303"],
        [3, 5, 2],
        ["JAL900"]
      )
    ).toEqual([1]);
    expect(
      remappedTemplateWeights(
        ["ANA101", "JAL202"],
        [4, 7],
        ["JAL202", "ANA101"]
      )
    ).toEqual([7, 4]);
  });

  it("formats running status weights as letter×weight tokens", () => {
    expect(formatTemplateWeightsStatus([3, 1])).toBe("A×3 B×1");
    expect(formatTemplateWeightsStatus([2, 1, 4])).toBe("A×2 B×1 C×4");
  });

  it("hides the status mix when weights are absent or empty", () => {
    expect(formatTemplateWeightsStatus(undefined)).toBeNull();
    expect(formatTemplateWeightsStatus(null)).toBeNull();
    expect(formatTemplateWeightsStatus([])).toBeNull();
  });
});
