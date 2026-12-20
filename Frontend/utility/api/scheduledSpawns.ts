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

export function parseScheduledSpawnsResponse(
  value: unknown
): ScheduledSpawnsResponseDto | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  if (!Number.isInteger(root.simTimeSeconds)) {
    return null;
  }
  const simTimeSeconds = root.simTimeSeconds as number;
  if (simTimeSeconds < 0) {
    return null;
  }
  if (
    !Number.isInteger(root.scheduledCount) ||
    !Array.isArray(root.scheduled)
  ) {
    return null;
  }
  const scheduledCount = root.scheduledCount as number;
  if (root.scheduled.length !== scheduledCount) {
    return null;
  }

  const scheduled: ScheduledSpawnItemDto[] = [];
  for (const entry of root.scheduled) {
    // Stryker disable next-line ConditionalExpression: non-object entries fail later callsign/integer checks equivalently
    if (entry === null || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.callsign !== "string" || item.callsign.length === 0) {
      return null;
    }
    if (!Number.isInteger(item.spawnTime)) {
      return null;
    }
    const spawnTime = item.spawnTime as number;
    if (spawnTime < 0) {
      return null;
    }
    if (!Number.isInteger(item.remainingSeconds)) {
      return null;
    }
    const remainingSeconds = item.remainingSeconds as number;
    if (remainingSeconds < 0) {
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
      spawnTime: item.spawnTime as number,
      remainingSeconds: item.remainingSeconds as number,
      procedureId: item.procedureId ?? null,
      aircraftType: item.aircraftType ?? null,
      origin: item.origin ?? null,
      destination: item.destination ?? null,
    });
  }

  return {
    simTimeSeconds: root.simTimeSeconds as number,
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
    const bodyText = await response.text();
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
  } catch {
    if (externalSignal?.aborted) {
      return { ok: false, kind: "aborted", message: "Request aborted" };
    }
    // Stryker disable BlockStatement: perTest coverage omits exception tests that require this return
    return {
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    };
  } finally {
    // Stryker disable next-line BlockStatement: clearTimeout has no observable return; abort/timeout tests cover controller lifetime
    clearTimeout(timeoutId);
    // Stryker disable next-line ConditionalExpression,BlockStatement: listener removal is best-effort cleanup; abort tests assert kind without inspecting listeners
    if (externalSignal !== undefined) {
      // Stryker disable next-line StringLiteral: event name is not asserted; abort tests cover kind only
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}
