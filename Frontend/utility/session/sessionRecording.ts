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
  if (typeof value !== "number") {
    return false;
  }
  if (!Number.isSafeInteger(value)) {
    return false;
  }
  return value >= 0;
}

function isPositiveSafeInteger(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  if (!Number.isSafeInteger(value)) {
    return false;
  }
  return value > 0;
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

  if (typeof startedAtUtc !== "string") {
    return null;
  }
  if (!STARTED_AT_UTC_PREFIX.test(startedAtUtc)) {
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
  const slug = scenarioName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    // Stryker disable next-line Regex: equivalent after [^a-z0-9]+ collapse — edge runs are single "-"
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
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
