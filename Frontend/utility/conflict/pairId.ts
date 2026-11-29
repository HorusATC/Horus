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

/** Backend units: horizontal NM, vertical ft, TCPA seconds (RiskAssessment). */
export function formatConflictPairLine(alert: {
  closestHorizontalDistance: number;
  closestVerticalDistance: number;
  riskLevel: number;
  timeToClosest: number;
  requiredHorizontalSeparationNm: number;
  horizontalMinimumKind: HorizontalMinimumKind;
  wakeLeaderCategory?: WakeCategoryCode | null;
  wakeFollowerCategory?: WakeCategoryCode | null;
  currentSeparationViolation?: boolean;
}): string {
  const h = alert.closestHorizontalDistance;
  const v = alert.closestVerticalDistance;
  const req = alert.requiredHorizontalSeparationNm;
  const kind = alert.horizontalMinimumKind;
  const wake = formatWakeSuffix(
    kind,
    alert.wakeLeaderCategory,
    alert.wakeFollowerCategory
  );
  const tcpa = Number.isFinite(alert.timeToClosest)
    ? `${alert.timeToClosest.toFixed(0)}s`
    : "—";
  const currentPrefix = alert.currentSeparationViolation ? "CURRENT · " : "";
  return `${currentPrefix}H ${h.toFixed(1)} NM / req ${req.toFixed(1)} NM ${kind}${wake} · V ${Math.round(v)} ft · R${Math.round(alert.riskLevel)} · TCPA ${tcpa}`;
}

/** Sep / banner: current geodetic loss or CPA prediction. */
export function isSeparationViolationAlert(alert: {
  conflictPredicted: boolean;
  currentSeparationViolation?: boolean;
}): boolean {
  return Boolean(alert.currentSeparationViolation) || alert.conflictPredicted;
}
