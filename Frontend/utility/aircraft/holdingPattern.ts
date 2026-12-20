import type { components } from "@/types/api.generated";

/**
 * Instructed holding racetrack from Backend location DTO.
 * Vertices are authoritative; the radar must not recompute the geometry.
 * AIM entry sector (`entryProcedure`) is predicted before the fix and frozen after.
 */
export type HoldingPatternDto = components["schemas"]["HoldingDto"];

/** Closed ownership kinds for every HoldingPatternDto field. */
type HoldingPatternDtoFieldKind = "required" | "optional";

/**
 * Exhaustive partition of every {@link HoldingPatternDto} key.
 * Adding a field without an entry (or an entry without a field) is a tsc error.
 */
export const HOLDING_PATTERN_DTO_FIELD_PARTITION = {
  fixName: "required",
  fixLatitude: "required",
  fixLongitude: "required",
  inboundCourseDeg: "required",
  turnDirection: "required",
  legMinutes: "optional",
  legNm: "optional",
  outboundLegNm: "required",
  turnRateDegPerSec: "required",
  turnRadiusNm: "required",
  pattern: "required",
  entryProcedure: "optional",
  efcTime: "optional",
  eatTime: "optional",
} as const satisfies Record<
  keyof HoldingPatternDto,
  HoldingPatternDtoFieldKind
>;

type HoldingPartitionKey = keyof typeof HOLDING_PATTERN_DTO_FIELD_PARTITION;
type _HoldingPartitionCovers =
  keyof HoldingPatternDto extends HoldingPartitionKey ? true : never;
type _HoldingPartitionNoExtras =
  HoldingPartitionKey extends keyof HoldingPatternDto ? true : never;
const _holdingPartitionCovers: _HoldingPartitionCovers = true;
const _holdingPartitionNoExtras: _HoldingPartitionNoExtras = true;
void _holdingPartitionCovers;
void _holdingPartitionNoExtras;

export function holdEntryProcedureLabel(
  entryProcedure: string | null | undefined
): string | null {
  switch (entryProcedure) {
    case "DIRECT":
      return "DIR";
    case "TEARDROP":
      return "TDP";
    case "PARALLEL":
      return "PAR";
    default:
      return null;
  }
}

const HOLD_HHMM = /^([01][0-9]|2[0-3])[0-5][0-9]$/;

export function parseHoldEfcTimeDraft(
  raw: string
): { ok: true; value?: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: undefined };
  }
  if (HOLD_HHMM.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return { ok: false, error: "EFC must be HHMM (0000–2359)" };
}

export function parseHoldEatTimeDraft(
  raw: string
): { ok: true; value?: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { ok: true, value: undefined };
  }
  if (HOLD_HHMM.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  return { ok: false, error: "EAT must be HHMM (0000–2359)" };
}

export function formatHoldDataBlockLine(
  entryProcedure?: string | null,
  efcTime?: string | null,
  eatTime?: string | null
): string {
  const entryLabel = holdEntryProcedureLabel(entryProcedure);
  let line = entryLabel != null ? `HLD ${entryLabel}` : "HLD";
  const trimmedEfc = (efcTime ?? "").trim();
  if (trimmedEfc !== "") {
    line = `${line} EFC ${trimmedEfc}`;
  }
  const trimmedEat = (eatTime ?? "").trim();
  if (trimmedEat !== "") {
    line = `${line} EAT ${trimmedEat}`;
  }
  return line;
}
