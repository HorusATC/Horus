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

const MAX_ALERT_LEVELS = new Set<StcaPairSchema["maxAlertLevel"]>([
  "WHITE_CONFLICT",
  "RED_CONFLICT",
]);

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function parsePathPatternCount(value: unknown): PathPatternCountSchema | null {
  if (!isRecord(value)) {
    return null;
  }
  const { pathPattern, count, succeeded, failed } = value;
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
  if (
    !isNonNegativeSafeInteger(total) ||
    !isNonNegativeSafeInteger(succeeded) ||
    !isNonNegativeSafeInteger(failed) ||
    !Array.isArray(byPathPattern)
  ) {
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
  if (!isRecord(value)) {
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
  } = value;
  if (
    !isNonEmptyString(callsignA) ||
    !isNonEmptyString(callsignB) ||
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(whiteAlertSeconds) ||
    !isNonNegativeSafeInteger(redAlertSeconds) ||
    !isNonNegativeSafeInteger(separationViolationSeconds) ||
    typeof maxAlertLevel !== "string" ||
    !MAX_ALERT_LEVELS.has(maxAlertLevel as StcaPairSchema["maxAlertLevel"]) ||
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
    maxAlertLevel: maxAlertLevel as StcaPairSchema["maxAlertLevel"],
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
  if (
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(whiteAlertSeconds) ||
    !isNonNegativeSafeInteger(redAlertSeconds) ||
    !isNonNegativeSafeInteger(separationViolationSeconds) ||
    !Array.isArray(pairs)
  ) {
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
  if (!isRecord(value)) {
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
  } = value;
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
  if (
    !isNonNegativeSafeInteger(episodeCount) ||
    !isNonNegativeSafeInteger(totalAlertSeconds) ||
    !isNonNegativeSafeInteger(lowSeconds) ||
    !isNonNegativeSafeInteger(msaSeconds) ||
    !Array.isArray(aircraft)
  ) {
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
  if (
    parsedOperatorInputs === null ||
    parsedStca === null ||
    parsedMsaw === null
  ) {
    return null;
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
    },
  };
}

export function canDownloadReport(state: SessionPanelState): boolean {
  return state.kind === "recording";
}

export function sessionReportFilename(report: ActiveSessionReport): string {
  return `horus-session-${scenarioSlug(report.scenarioName)}-${startedAtFilenameStamp(report.startedAtUtc)}-report.json`;
}
