import type {
  HorizontalMinimumKind,
  WakeCategoryCode,
} from "@/utility/api/conflict";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";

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
  const tcpaWhole = formatDisplayWholeNumber(alert.timeToClosest);
  const tcpa = tcpaWhole === "—" ? "—" : `${tcpaWhole}s`;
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
