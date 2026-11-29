import { ATC_ALTITUDE_STEP_FT } from "./atcAltitudeStep";
import type { InstructionFieldKey } from "./instructionIntegerInput";
import { parseWholeNumberString } from "./parseWholeNumberString";

type StepDirection = "up" | "down";

type StepRule = {
  step: number;
  min: number;
  max?: number;
  emptyUpValue: number;
  emptyDownValue: number;
  /**
   * When true, ArrowUp/ArrowDown from an off-step integer snaps to the next
   * lattice value in that direction (HTML number input step/min behaviour).
   * On-step values still move by ±step.
   */
  snapToStep?: boolean;
};

const STEP_RULES: Record<InstructionFieldKey, StepRule> = {
  altitude: {
    step: ATC_ALTITUDE_STEP_FT,
    min: 0,
    max: undefined,
    emptyUpValue: ATC_ALTITUDE_STEP_FT,
    emptyDownValue: 0,
    snapToStep: true,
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

function stepValue(
  value: number,
  rule: StepRule,
  direction: StepDirection
): number {
  const delta = direction === "up" ? rule.step : -rule.step;
  if (rule.snapToStep && value % rule.step !== 0) {
    const snapped =
      direction === "up"
        ? Math.ceil(value / rule.step) * rule.step
        : Math.floor(value / rule.step) * rule.step;
    const lowerBounded = Math.max(rule.min, snapped);
    return rule.max === undefined
      ? lowerBounded
      : Math.min(rule.max, lowerBounded);
  }

  const lowerBoundedValue = Math.max(rule.min, value + delta);
  return rule.max === undefined
    ? lowerBoundedValue
    : Math.min(rule.max, lowerBoundedValue);
}

export function stepInstructionFieldDraft(
  field: InstructionFieldKey,
  raw: string,
  direction: StepDirection
): string | null {
  const rule = STEP_RULES[field];
  const trimmed = raw.trim();
  if (trimmed === "") {
    return String(direction === "up" ? rule.emptyUpValue : rule.emptyDownValue);
  }

  const parsed = parseWholeNumberString(raw);
  if (!parsed.ok) {
    return null;
  }

  return String(stepValue(parsed.value, rule, direction));
}

/** Shared ArrowUp/ArrowDown draft update; returns null for other keys or no-ops. */
export function nextInstructionDraftFromArrowKey(
  field: InstructionFieldKey,
  currentDraft: string,
  key: string
): string | null {
  if (key !== "ArrowUp" && key !== "ArrowDown") {
    return null;
  }
  const next = stepInstructionFieldDraft(
    field,
    currentDraft,
    key === "ArrowUp" ? "up" : "down"
  );
  if (next === null || next === currentDraft) {
    return null;
  }
  return next;
}
