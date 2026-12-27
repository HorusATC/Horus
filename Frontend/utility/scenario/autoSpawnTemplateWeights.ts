export const AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
] as const;

export type AutoSpawnTemplateWeight =
  (typeof AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS)[number];

export const DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT: AutoSpawnTemplateWeight = 1;

export function defaultTemplateWeights(templateCount: number): number[] {
  return Array.from(
    { length: templateCount },
    () => DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT
  );
}

export function remappedTemplateWeights(
  previousCallsigns: readonly string[],
  previousWeights: readonly number[],
  nextCallsigns: readonly string[]
): number[] {
  const weightByCallsign = new Map<string, number>();
  for (let index = 0; index < previousCallsigns.length; index += 1) {
    weightByCallsign.set(
      previousCallsigns[index]!,
      previousWeights[index] ?? DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT
    );
  }
  return nextCallsigns.map(
    (callsign) =>
      weightByCallsign.get(callsign) ?? DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT
  );
}

export function templateWeightsForStartRequest(
  weights: readonly number[]
): number[] | undefined {
  if (
    weights.every((weight) => weight === DEFAULT_AUTO_SPAWN_TEMPLATE_WEIGHT)
  ) {
    return undefined;
  }
  return [...weights];
}

export function formatTemplateWeightsStatus(
  weights: readonly number[] | null | undefined
): string | null {
  if (weights == null || weights.length === 0) {
    return null;
  }
  return weights
    .map((weight, index) => `${String.fromCharCode(65 + index)}×${weight}`)
    .join(" ");
}
