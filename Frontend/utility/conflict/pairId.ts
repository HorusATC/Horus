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

/** Matches Number#toFixed(0) for finite values (ESLint bans calling toFixed(0)). */
const TO_FIXED0_ABS_USE_STRING = 1e21;
const TO_FIXED0_BIGINT_THRESHOLD = 2 ** 53;

/**
 * Integer string aligned with `Number.prototype.toFixed(0)` for the cases we
 * pin in tests (halves, values just below .5, ≥2^52 odds, |v|≥1e21).
 * Avoids `Math.floor(abs+0.5)` (wrong just below .5 / large odds) and bare
 * `String(rounded)` (short form above 2^53). Does not call toFixed (ESLint).
 */
export function formatIntegerMatchingToFixed0(value: number): string {
  const abs = Math.abs(value);
  if (abs >= TO_FIXED0_ABS_USE_STRING) {
    return String(value);
  }
  const roundedAbs = Math.round(abs);
  // At 2^53 String(r)===BigInt(r); always-BigInt also matches toFixed(0) for ints.
  const body =
    // Stryker disable next-line EqualityOperator,ConditionalExpression: String===BigInt at 2^53; always-BigInt equivalent for rounded ints
    roundedAbs >= TO_FIXED0_BIGINT_THRESHOLD
      ? BigInt(roundedAbs).toString()
      : String(roundedAbs);
  // v < 0 → leading '-'; (-0 < 0) is false so -0 stays "0"; -0.4 → "-0"
  return value < 0 ? `-${body}` : body;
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
