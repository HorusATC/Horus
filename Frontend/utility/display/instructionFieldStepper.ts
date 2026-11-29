import type { InstructionFieldKey } from "./instructionIntegerInput";
import { parseWholeNumberString } from "./parseWholeNumberString";

type StepDirection = "up" | "down";

type StepRule = {
  step: number;
  min: number;
  max?: number;
  emptyUpValue: number;
  emptyDownValue: number;
};

const STEP_RULES: Record<InstructionFieldKey, StepRule> = {
  altitude: {
    step: 100,
    min: 0,
    max: undefined,
    emptyUpValue: 100,
    emptyDownValue: 0,
  },
  groundSpeed: {
    step: 1,
    min: 0,
    max: undefined,
    emptyUpValue: 1,
    emptyDownValue: 0,
  },
  heading: {
    step: 1,
    min: 0,
    max: 360,
    emptyUpValue: 1,
    emptyDownValue: 0,
  },
};

function clamp(value: number, min: number, max?: number): number {
  if (value < min) {
    return min;
  }
  if (max !== undefined && value > max) {
    return max;
  }
  return value;
}

export function stepInstructionFieldDraft(
  field: InstructionFieldKey,
  raw: string,
  direction: StepDirection
): string | null {
  const rule = STEP_RULES[field];
  const trimmed = raw.trim();
  if (trimmed === "") {
    return String(
      direction === "up" ? rule.emptyUpValue : rule.emptyDownValue
    );
  }

  const parsed = parseWholeNumberString(raw);
  if (!parsed.ok) {
    return null;
  }

  const delta = direction === "up" ? rule.step : -rule.step;
  const nextValue = clamp(parsed.value + delta, rule.min, rule.max);
  return String(nextValue);
}
