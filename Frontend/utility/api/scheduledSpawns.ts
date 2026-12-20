import type { components } from "@/types/api.generated";

type ScheduledSpawnItemDto = components["schemas"]["ScheduledSpawnItemDto"];
export type ScheduledSpawnsResponseDto =
  components["schemas"]["ScheduledSpawnsResponseDto"];

export const SCHEDULED_SPAWNS_TIMEOUT_MS = 5000;
export const SCHEDULED_SPAWNS_POLL_INTERVAL_MS = 1000;

type ScheduledSpawnsFailureKind =
  | "http-error"
  | "network"
  | "invalid-response"
  | "aborted";

type ScheduledSpawnsResult =
  | { ok: true; data: ScheduledSpawnsResponseDto }
  | { ok: false; kind: ScheduledSpawnsFailureKind; message: string };

function isNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === "string";
}

function isFiniteInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

export function parseScheduledSpawnsResponse(
  value: unknown
): ScheduledSpawnsResponseDto | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  if (
    !isFiniteInteger(root.simTimeSeconds) ||
    root.simTimeSeconds < 0 ||
    !isFiniteInteger(root.scheduledCount) ||
    root.scheduledCount < 0 ||
    !Array.isArray(root.scheduled)
  ) {
    return null;
  }
  if (root.scheduled.length !== root.scheduledCount) {
    return null;
  }

  const scheduled: ScheduledSpawnItemDto[] = [];
  for (const entry of root.scheduled) {
    if (entry === null || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.callsign !== "string" || item.callsign.length === 0) {
      return null;
    }
    if (!isFiniteInteger(item.spawnTime) || item.spawnTime < 0) {
      return null;
    }
    if (!isFiniteInteger(item.remainingSeconds) || item.remainingSeconds < 0) {
      return null;
    }
    if (
      !isNullableString(item.procedureId) ||
      !isNullableString(item.aircraftType) ||
      !isNullableString(item.origin) ||
      !isNullableString(item.destination)
    ) {
      return null;
    }
    scheduled.push({
      callsign: item.callsign,
      spawnTime: item.spawnTime,
      remainingSeconds: item.remainingSeconds,
      procedureId: item.procedureId ?? null,
      aircraftType: item.aircraftType ?? null,
      origin: item.origin ?? null,
      destination: item.destination ?? null,
    });
  }

  return {
    simTimeSeconds: root.simTimeSeconds,
    scheduledCount: root.scheduledCount,
    scheduled,
  };
}

export async function fetchScheduledSpawns(
  externalSignal?: AbortSignal
): Promise<ScheduledSpawnsResult> {
  if (externalSignal?.aborted) {
    return { ok: false, kind: "aborted", message: "Request aborted" };
  }

  const controller = new AbortController();
  const onExternalAbort = () => {
    controller.abort();
  };
  if (externalSignal !== undefined) {
    externalSignal.addEventListener("abort", onExternalAbort);
  }
  const timeoutId = setTimeout(
    () => controller.abort(),
    SCHEDULED_SPAWNS_TIMEOUT_MS
  );

  try {
    const response = await fetch("/api/scenario/scheduled", {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        kind: "http-error",
        message: `HTTP ${response.status}`,
      };
    }
    let bodyText: string;
    try {
      bodyText = await response.text();
    } catch {
      return {
        ok: false,
        kind: "network",
        message: "Failed to read response",
      };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyText) as unknown;
    } catch {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid JSON",
      };
    }
    const data = parseScheduledSpawnsResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid scheduled spawns schema",
      };
    }
    return { ok: true, data };
  } catch (error) {
    if (
      controller.signal.aborted ||
      (error instanceof DOMException && error.name === "AbortError") ||
      (error instanceof Error && error.name === "AbortError")
    ) {
      if (externalSignal?.aborted) {
        return { ok: false, kind: "aborted", message: "Request aborted" };
      }
      return {
        ok: false,
        kind: "network",
        message: "Request timed out or failed",
      };
    }
    return {
      ok: false,
      kind: "network",
      message: "Network error",
    };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
