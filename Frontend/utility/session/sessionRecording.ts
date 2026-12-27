import type { components } from "@/types/api.generated";

type SessionSummarySchema = components["schemas"]["SessionSummary"];

export type SessionSummaryDto = Omit<
  SessionSummarySchema,
  "scenarioName" | "startedAtUtc" | "limits"
> & {
  scenarioName: string | null;
  startedAtUtc: string | null;
  limits: components["schemas"]["SessionLimits"];
};

export type ActiveSessionSummary = Omit<SessionSummaryDto, "startedAtUtc"> & {
  startedAtUtc: string;
};

export type ParsedSession =
  | { kind: "no-session" }
  | { kind: "active"; summary: ActiveSessionSummary };

export type SessionFetchFailure =
  | { reason: "unreachable" }
  | { reason: "http-error"; status: number }
  | { reason: "invalid-response" };

export type SessionDownloadFailure =
  | SessionFetchFailure
  | { reason: "no-session" };

export type SessionPanelState =
  | { kind: "loading" }
  | { kind: "unavailable"; failure: SessionFetchFailure }
  | { kind: "no-session" }
  | { kind: "recording"; summary: ActiveSessionSummary };

export const DOWNLOADABLE_SESSION_RESOURCES = [
  "tracks.csv",
  "events.jsonl",
] as const;

export type DownloadableSessionResource =
  (typeof DOWNLOADABLE_SESSION_RESOURCES)[number];

export const SESSION_DOWNLOAD_RESOURCE_META: Record<
  DownloadableSessionResource,
  {
    buttonLabel: string;
    fileSuffix: string;
    countKey: "trackSampleCount" | "eventCount";
  }
> = {
  "tracks.csv": {
    buttonLabel: "DOWNLOAD TRACKS (CSV)",
    fileSuffix: "tracks.csv",
    countKey: "trackSampleCount",
  },
  "events.jsonl": {
    buttonLabel: "DOWNLOAD EVENTS (JSONL)",
    fileSuffix: "events.jsonl",
    countKey: "eventCount",
  },
};

export const SESSION_SUMMARY_POLL_INTERVAL_MS = 3000;
export const SESSION_SUMMARY_TIMEOUT_MS = 5000;
export const SESSION_DOWNLOAD_TIMEOUT_MS = 60000;

const STARTED_AT_UTC_PREFIX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

function isNonNegativeSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function isSessionLimits(
  value: unknown
): value is components["schemas"]["SessionLimits"] {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isPositiveSafeInteger(value.maxTrackSamples) &&
    isPositiveSafeInteger(value.maxEvents) &&
    isPositiveSafeInteger(value.maxBodyBytes)
  );
}

export function parseSessionSummary(value: unknown): ParsedSession | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    scenarioName,
    startedAtUtc,
    simTimeSeconds,
    trackSampleCount,
    eventCount,
    droppedTrackSamples,
    droppedEvents,
    limits,
  } = value;

  if (
    !isNonNegativeSafeInteger(simTimeSeconds) ||
    !isNonNegativeSafeInteger(trackSampleCount) ||
    !isNonNegativeSafeInteger(eventCount) ||
    !isNonNegativeSafeInteger(droppedTrackSamples) ||
    !isNonNegativeSafeInteger(droppedEvents) ||
    !isSessionLimits(limits)
  ) {
    return null;
  }

  if (scenarioName !== null && typeof scenarioName !== "string") {
    return null;
  }

  if (startedAtUtc === null) {
    if (scenarioName !== null) {
      return null;
    }
    return { kind: "no-session" };
  }

  if (
    // Stryker disable next-line ConditionalExpression: non-strings still fail PREFIX via ToString; "soon" still rejected
    typeof startedAtUtc !== "string" ||
    !STARTED_AT_UTC_PREFIX.test(startedAtUtc)
  ) {
    return null;
  }

  return {
    kind: "active",
    summary: {
      scenarioName,
      startedAtUtc,
      simTimeSeconds,
      trackSampleCount,
      eventCount,
      droppedTrackSamples,
      droppedEvents,
      limits,
    },
  };
}

export function isRewriteUnreachable(status: number, body: string): boolean {
  return status === 500 && body.trim() === "Internal Server Error";
}

export function describeSessionFailure(
  failure: SessionDownloadFailure
): string {
  switch (failure.reason) {
    case "unreachable":
      return "BACKEND UNREACHABLE";
    case "http-error":
      return `BACKEND ERROR (HTTP ${failure.status})`;
    case "invalid-response":
      return "UNEXPECTED RESPONSE";
    case "no-session":
      return "NO SESSION";
  }
}

export function canDownload(
  state: SessionPanelState,
  resource: DownloadableSessionResource
): boolean {
  if (state.kind !== "recording") {
    return false;
  }
  const { countKey } = SESSION_DOWNLOAD_RESOURCE_META[resource];
  return state.summary[countKey] > 0;
}

export function formatSimTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatStartedAtUtc(iso: string): string {
  const match = iso.match(/T(\d{2}):(\d{2}):(\d{2})/);
  if (match === null) {
    return "—";
  }
  return `${match[1]}:${match[2]}:${match[3]}Z`;
}

function scenarioSlug(scenarioName: string | null): string {
  if (scenarioName === null) {
    return "scenario";
  }
  const collapsed = scenarioName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  // Stryker disable next-line Regex: equivalent after [^a-z0-9]+ collapse — edge runs are single "-"
  const trimmed = collapsed.replace(/^-+|-+$/g, "");
  const slug = trimmed.slice(0, 40);
  return slug.length === 0 ? "scenario" : slug;
}

function startedAtFilenameStamp(iso: string): string {
  // Stryker disable next-line Regex: ActiveSessionSummary stamps are PREFIX-valid; unanchored match is equivalent for callers
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/);
  if (match === null) {
    return "00000000T000000Z";
  }
  return `${match[1]}${match[2]}${match[3]}T${match[4]}${match[5]}${match[6]}Z`;
}

export function sessionDownloadFilename(
  summary: ActiveSessionSummary,
  resource: DownloadableSessionResource
): string {
  const { fileSuffix } = SESSION_DOWNLOAD_RESOURCE_META[resource];
  return `horus-session-${scenarioSlug(summary.scenarioName)}-${startedAtFilenameStamp(summary.startedAtUtc)}-${fileSuffix}`;
}

type SessionReportSchema = components["schemas"]["SessionReportDto"];
type OperatorInputsSchema = components["schemas"]["OperatorInputsDto"];
type PathPatternCountSchema = components["schemas"]["PathPatternCountDto"];
type StcaSchema = components["schemas"]["StcaDto"];
type StcaPairSchema = components["schemas"]["StcaPairDto"];
type MsawSchema = components["schemas"]["MsawDto"];
type MsawAircraftSchema = components["schemas"]["MsawAircraftDto"];
type WeatherSchema = components["schemas"]["WeatherDto"];
type WeatherAircraftSchema = components["schemas"]["WeatherAircraftDto"];
type ScoringSchema = components["schemas"]["ScoringDto"];
type ScoringDeductionSchema = components["schemas"]["ScoringDeductionDto"];

const SCORING_CATEGORIES: readonly ScoringDeductionSchema["category"][] = [
  "STCA_WHITE_ALERT",
  "STCA_RED_ALERT",
  "STCA_SEPARATION_VIOLATION",
  "MSAW_MSA",
  "MSAW_LOW",
] as const;

export type SessionReportDto = Omit<
  SessionReportSchema,
  "scenarioName" | "startedAtUtc"
> & {
  scenarioName: string | null;
  startedAtUtc: string | null;
};

export type ActiveSessionReport = Omit<SessionReportDto, "startedAtUtc"> & {
  startedAtUtc: string;
};

export type ParsedSessionReport =
  | { kind: "no-session" }
  | { kind: "active"; report: ActiveSessionReport };

export type SessionDownloadTarget = DownloadableSessionResource | "report.json";

export type SessionReportPanelState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "unavailable"; failure: SessionFetchFailure }
  | { kind: "no-session" }
  | { kind: "ready"; report: ActiveSessionReport };

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isNonEmptyString(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }
  return value.length > 0;
}

function isMaxAlertLevel(
  value: unknown
): value is StcaPairSchema["maxAlertLevel"] {
  return value === "WHITE_CONFLICT" || value === "RED_CONFLICT";
}

function parsePathPatternCount(value: unknown): PathPatternCountSchema | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const { pathPattern, count, succeeded, failed } = value as Record<
    string,
    unknown
  >;
  if (
    typeof pathPattern !== "string" ||
    !isNonNegativeSafeInteger(count) ||
    !isNonNegativeSafeInteger(succeeded) ||
    !isNonNegativeSafeInteger(failed)
  ) {
    return null;
  }
  return { pathPattern, count, succeeded, failed };
}

function parseOperatorInputs(value: unknown): OperatorInputsSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const { total, succeeded, failed, byPathPattern } = value;
  if (!isNonNegativeSafeInteger(total)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(succeeded)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(failed)) {
    return null;
  }
  if (!Array.isArray(byPathPattern)) {
    return null;
  }
  const rows: PathPatternCountSchema[] = [];
  for (const entry of byPathPattern) {
    const parsed = parsePathPatternCount(entry);
    if (parsed === null) {
      return null;
    }
    rows.push(parsed);
  }
  return { total, succeeded, failed, byPathPattern: rows };
}

function parseStcaPair(value: unknown): StcaPairSchema | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const {
    callsignA,
    callsignB,
    episodeCount,
    totalAlertSeconds,
    whiteAlertSeconds,
    redAlertSeconds,
    separationViolationSeconds,
    maxAlertLevel,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  } = value as Record<string, unknown>;
  if (
    !isNonEmptyString(callsignA) ||
    !isNonEmptyString(callsignB) ||
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(whiteAlertSeconds) ||
    !isNonNegativeSafeInteger(redAlertSeconds) ||
    !isNonNegativeSafeInteger(separationViolationSeconds) ||
    !isMaxAlertLevel(maxAlertLevel) ||
    !isNonNegativeSafeInteger(firstSimTimeSeconds) ||
    !isNonNegativeSafeInteger(lastSimTimeSeconds) ||
    !isBoolean(activeAtEnd)
  ) {
    return null;
  }
  return {
    callsignA,
    callsignB,
    episodeCount,
    totalAlertSeconds,
    whiteAlertSeconds,
    redAlertSeconds,
    separationViolationSeconds,
    maxAlertLevel,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  };
}

function parseStca(value: unknown): StcaSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    episodeCount,
    totalAlertSeconds,
    whiteAlertSeconds,
    redAlertSeconds,
    separationViolationSeconds,
    pairs,
  } = value;
  if (!isNonNegativeSafeInteger(episodeCount)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(totalAlertSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(whiteAlertSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(redAlertSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(separationViolationSeconds)) {
    return null;
  }
  if (!Array.isArray(pairs)) {
    return null;
  }
  const parsedPairs: StcaPairSchema[] = [];
  for (const entry of pairs) {
    const parsed = parseStcaPair(entry);
    if (parsed === null) {
      return null;
    }
    parsedPairs.push(parsed);
  }
  return {
    episodeCount,
    totalAlertSeconds,
    whiteAlertSeconds,
    redAlertSeconds,
    separationViolationSeconds,
    pairs: parsedPairs,
  };
}

function parseMsawAircraft(value: unknown): MsawAircraftSchema | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const {
    callsign,
    episodeCount,
    totalAlertSeconds,
    lowSeconds,
    msaSeconds,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  } = value as Record<string, unknown>;
  if (
    !isNonEmptyString(callsign) ||
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(lowSeconds) ||
    !isNonNegativeSafeInteger(msaSeconds) ||
    !isNonNegativeSafeInteger(firstSimTimeSeconds) ||
    !isNonNegativeSafeInteger(lastSimTimeSeconds) ||
    !isBoolean(activeAtEnd)
  ) {
    return null;
  }
  return {
    callsign,
    episodeCount,
    totalAlertSeconds,
    lowSeconds,
    msaSeconds,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  };
}

function parseMsaw(value: unknown): MsawSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const { episodeCount, totalAlertSeconds, lowSeconds, msaSeconds, aircraft } =
    value;
  if (!isNonNegativeSafeInteger(episodeCount)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(totalAlertSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(lowSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(msaSeconds)) {
    return null;
  }
  if (!Array.isArray(aircraft)) {
    return null;
  }
  const rows: MsawAircraftSchema[] = [];
  for (const entry of aircraft) {
    const parsed = parseMsawAircraft(entry);
    if (parsed === null) {
      return null;
    }
    rows.push(parsed);
  }
  return {
    episodeCount,
    totalAlertSeconds,
    lowSeconds,
    msaSeconds,
    aircraft: rows,
  };
}

function isWeatherPeakIntensity(
  value: unknown
): value is NonNullable<WeatherSchema["peakIntensity"]> {
  return value === "MODERATE" || value === "HEAVY" || value === "EXTREME";
}

function parseWeatherAircraft(value: unknown): WeatherAircraftSchema | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const {
    callsign,
    episodeCount,
    insideEpisodeCount,
    predictedOnlyEpisodeCount,
    totalAlertSeconds,
    insideSeconds,
    predictedSeconds,
    peakIntensity,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  } = value as Record<string, unknown>;
  if (
    !isNonEmptyString(callsign) ||
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(insideEpisodeCount) ||
    !isNonNegativeSafeInteger(predictedOnlyEpisodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(insideSeconds) ||
    !isNonNegativeSafeInteger(predictedSeconds) ||
    !isWeatherPeakIntensity(peakIntensity) ||
    !isNonNegativeSafeInteger(firstSimTimeSeconds) ||
    !isNonNegativeSafeInteger(lastSimTimeSeconds) ||
    !isBoolean(activeAtEnd)
  ) {
    return null;
  }
  return {
    callsign,
    episodeCount,
    insideEpisodeCount,
    predictedOnlyEpisodeCount,
    totalAlertSeconds,
    insideSeconds,
    predictedSeconds,
    peakIntensity,
    firstSimTimeSeconds,
    lastSimTimeSeconds,
    activeAtEnd,
  };
}

function parseWeather(value: unknown): WeatherSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    episodeCount,
    insideEpisodeCount,
    predictedOnlyEpisodeCount,
    totalAlertSeconds,
    insideSeconds,
    predictedSeconds,
    peakIntensity,
    aircraft,
  } = value;
  if (!isNonNegativeSafeInteger(episodeCount)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(insideEpisodeCount)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(predictedOnlyEpisodeCount)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(totalAlertSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(insideSeconds)) {
    return null;
  }
  if (!isNonNegativeSafeInteger(predictedSeconds)) {
    return null;
  }
  if (peakIntensity !== null && !isWeatherPeakIntensity(peakIntensity)) {
    return null;
  }
  if (!Array.isArray(aircraft)) {
    return null;
  }
  const rows: WeatherAircraftSchema[] = [];
  for (const entry of aircraft) {
    const parsed = parseWeatherAircraft(entry);
    if (parsed === null) {
      return null;
    }
    rows.push(parsed);
  }
  return {
    episodeCount,
    insideEpisodeCount,
    predictedOnlyEpisodeCount,
    totalAlertSeconds,
    insideSeconds,
    predictedSeconds,
    peakIntensity,
    aircraft: rows,
  };
}

function isScoringGrade(value: unknown): value is ScoringSchema["grade"] {
  return (
    value === "A" ||
    value === "B" ||
    value === "C" ||
    value === "D" ||
    value === "F"
  );
}

function parseScoringDeduction(value: unknown): ScoringDeductionSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    category,
    count,
    seconds,
    pointsPerOccurrence,
    pointsPerSecond,
    points,
  } = value;
  if (
    !isNonNegativeSafeInteger(count) ||
    !isNonNegativeSafeInteger(seconds) ||
    !isNonNegativeSafeInteger(pointsPerOccurrence) ||
    !isNonNegativeSafeInteger(pointsPerSecond) ||
    !isNonNegativeSafeInteger(points)
  ) {
    return null;
  }
  return {
    category: category as ScoringDeductionSchema["category"],
    count,
    seconds,
    pointsPerOccurrence,
    pointsPerSecond,
    points,
  };
}

function parseScoring(value: unknown): ScoringSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    rulesVersion,
    baseScore,
    score,
    grade,
    totalDeduction,
    truncated,
    deductions,
  } = value;
  if (
    typeof rulesVersion !== "string" ||
    !isNonNegativeSafeInteger(baseScore) ||
    !isNonNegativeSafeInteger(score) ||
    !isScoringGrade(grade) ||
    !isNonNegativeSafeInteger(totalDeduction) ||
    !isBoolean(truncated) ||
    !Array.isArray(deductions) ||
    deductions.length !== SCORING_CATEGORIES.length
  ) {
    return null;
  }
  const rows: ScoringDeductionSchema[] = [];
  for (let i = 0; i < SCORING_CATEGORIES.length; i++) {
    const parsed = parseScoringDeduction(deductions[i]);
    if (parsed === null || parsed.category !== SCORING_CATEGORIES[i]) {
      return null;
    }
    rows.push(parsed);
  }
  return {
    rulesVersion,
    baseScore,
    score,
    grade,
    totalDeduction,
    truncated,
    deductions: rows,
  };
}

export function parseSessionReport(value: unknown): ParsedSessionReport | null {
  if (!isRecord(value)) {
    return null;
  }
  const {
    scenarioName,
    startedAtUtc,
    simTimeSeconds,
    distinctAircraftCount,
    trackSampleCount,
    eventCount,
    truncated,
    droppedTrackSamples,
    droppedEvents,
    operatorInputs,
    stca,
    msaw,
    weather,
    scoring,
  } = value;

  if (
    !isNonNegativeSafeInteger(simTimeSeconds) ||
    !isNonNegativeSafeInteger(distinctAircraftCount) ||
    !isNonNegativeSafeInteger(trackSampleCount) ||
    !isNonNegativeSafeInteger(eventCount) ||
    !isBoolean(truncated) ||
    !isNonNegativeSafeInteger(droppedTrackSamples) ||
    !isNonNegativeSafeInteger(droppedEvents)
  ) {
    return null;
  }

  if (scenarioName !== null && typeof scenarioName !== "string") {
    return null;
  }

  const parsedOperatorInputs = parseOperatorInputs(operatorInputs);
  const parsedStca = parseStca(stca);
  const parsedMsaw = parseMsaw(msaw);
  const parsedScoring = parseScoring(scoring);
  if (
    parsedOperatorInputs === null ||
    parsedStca === null ||
    parsedMsaw === null ||
    parsedScoring === null
  ) {
    return null;
  }

  let parsedWeather: WeatherSchema | undefined;
  if (weather !== undefined) {
    const weatherResult = parseWeather(weather);
    if (weatherResult === null) {
      return null;
    }
    parsedWeather = weatherResult;
  }

  if (startedAtUtc === null) {
    if (scenarioName !== null) {
      return null;
    }
    return { kind: "no-session" };
  }

  if (
    typeof startedAtUtc !== "string" ||
    !STARTED_AT_UTC_PREFIX.test(startedAtUtc)
  ) {
    return null;
  }

  return {
    kind: "active",
    report: {
      scenarioName,
      startedAtUtc,
      simTimeSeconds,
      distinctAircraftCount,
      trackSampleCount,
      eventCount,
      truncated,
      droppedTrackSamples,
      droppedEvents,
      operatorInputs: parsedOperatorInputs,
      stca: parsedStca,
      msaw: parsedMsaw,
      ...(parsedWeather !== undefined ? { weather: parsedWeather } : {}),
      scoring: parsedScoring,
    },
  };
}

export function canDownloadReport(state: SessionPanelState): boolean {
  return state.kind === "recording";
}

export function sessionReportFilename(report: ActiveSessionReport): string {
  return `horus-session-${scenarioSlug(report.scenarioName)}-${startedAtFilenameStamp(report.startedAtUtc)}-report.json`;
}
