export type SpeedInstructionMode = "GS" | "IAS" | "MACH";

export const MIN_INSTRUCTED_MACH = 0.4;
export const MAX_INSTRUCTED_MACH = 0.99;
export const DEFAULT_MACH_DRAFT = "0.78";

export const MACH_INSTRUCTION_ERROR_MESSAGE =
  "Enter a Mach number from 0.40 to 0.99 (max 2 decimals)";

const MACH_DRAFT_PATTERN = /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/;

export type ParseMachDraftResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export function parseMachInstructionDraft(raw: string): ParseMachDraftResult {
  const trimmed = raw.trim();
  if (!MACH_DRAFT_PATTERN.test(trimmed)) {
    return { ok: false, error: MACH_INSTRUCTION_ERROR_MESSAGE };
  }
  const value = Number(trimmed);
  if (value < MIN_INSTRUCTED_MACH || value > MAX_INSTRUCTED_MACH) {
    return { ok: false, error: MACH_INSTRUCTION_ERROR_MESSAGE };
  }
  return { ok: true, value };
}

export function formatMachDraft(mach: number): string {
  return mach.toFixed(2);
}

export function formatMachDataBlockLabel(mach: number): string {
  return "M" + String(Math.round(mach * 100)).padStart(2, "0");
}

export function stepMachDraft(raw: string, deltaSteps: number): string | null {
  const parsed = parseMachInstructionDraft(raw);
  if (!parsed.ok) {
    return null;
  }
  const hundredths = Math.round(parsed.value * 100);
  const minHundredths = Math.round(MIN_INSTRUCTED_MACH * 100);
  const maxHundredths = Math.round(MAX_INSTRUCTED_MACH * 100);
  const next = Math.min(
    maxHundredths,
    Math.max(minHundredths, hundredths + deltaSteps)
  );
  return formatMachDraft(next / 100);
}
