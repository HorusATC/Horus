import type {
  HorizontalMinimumKind,
  WakeCategoryCode,
} from "@/utility/api/conflict";

export function getOtherCallsignFromPair(
  pair: { callsignA: string; callsignB: string },
  ownCallsign: string
): string {
  return pair.callsignA === ownCallsign ? pair.callsignB : pair.callsignA;
}

function formatWakeSuffix(
  kind: HorizontalMinimumKind,
  leader?: WakeCategoryCode | null,
  follower?: WakeCategoryCode | null
): string {
  if (kind === "WAKE" && leader && follower) {
    return ` ${leader}-${follower}`;
  }
  return "";
}

/**
 * Integer string matching `Number.prototype.toFixed(0)` bit-for-bit
 * (half away from zero; negative zero stays "-0"), without calling toFixed
 * (banned by ESLint for display paths that should use formatDisplayWholeNumber).
 * TCPA labels must not change when migrating off the banned call.
 */
export function formatIntegerMatchingToFixed0(value: number): string {
  // (-0).toFixed(0) === "0" because (-0 < 0) is false, so -0 takes the
  // non-negative path. (-0.4).toFixed(0) === "-0" via the negative+zero branch.
  const negative = value < 0;
  const absRounded = Math.floor(Math.abs(value) + 0.5);
  if (negative && absRounded === 0) {
    return "-0";
  }
  if (negative) {
    return String(-absRounded);
  }
  return String(absRounded);
}

/** Backend TCPA seconds → label; non-finite → em dash (same as pre-migration). */
export function formatTcpaSecondsLabel(timeToClosest: number): string {
  if (!Number.isFinite(timeToClosest)) {
    return "—";
  }
  return `${formatIntegerMatchingToFixed0(timeToClosest)}s`;
}

export type ConflictPairLineAlert = {
  closestHorizontalDistance: number;
  closestVerticalDistance: number;
  riskLevel: number;
  timeToClosest: number;
  requiredHorizontalSeparationNm: number;
  horizontalMinimumKind: HorizontalMinimumKind;
  wakeLeaderCategory?: WakeCategoryCode | null;
  wakeFollowerCategory?: WakeCategoryCode | null;
  currentSeparationViolation?: boolean;
  currentHorizontalDistance?: number;
  currentVerticalDistance?: number;
};

/** Backend units: horizontal NM, vertical ft, TCPA seconds (RiskAssessment). */
export function formatConflictPairLine(alert: ConflictPairLineAlert): string {
  const req = alert.requiredHorizontalSeparationNm;
  const kind = alert.horizontalMinimumKind;
  const wake = formatWakeSuffix(
    kind,
    alert.wakeLeaderCategory,
    alert.wakeFollowerCategory
  );
  const tcpa = formatTcpaSecondsLabel(alert.timeToClosest);
  const risk = `R${Math.round(alert.riskLevel)}`;
  const reqPart = `req ${req.toFixed(1)} NM ${kind}${wake}`;
  const cpaH = alert.closestHorizontalDistance;
  const cpaV = alert.closestVerticalDistance;

  if (alert.currentSeparationViolation) {
    const nowH = alert.currentHorizontalDistance ?? cpaH;
    const nowV = alert.currentVerticalDistance ?? cpaV;
    return `CURRENT · now H ${nowH.toFixed(1)} NM V ${Math.round(nowV)} ft / ${reqPart} · CPA H ${cpaH.toFixed(1)} NM V ${Math.round(cpaV)} ft · ${risk} · TCPA ${tcpa}`;
  }

  return `CPA H ${cpaH.toFixed(1)} NM V ${Math.round(cpaV)} ft / ${reqPart} · ${risk} · TCPA ${tcpa}`;
}

/** Sep / banner: current geodetic loss or CPA prediction. */
export function isSeparationViolationAlert(alert: {
  conflictPredicted: boolean;
  currentSeparationViolation?: boolean;
}): boolean {
  return Boolean(alert.currentSeparationViolation) || alert.conflictPredicted;
}
