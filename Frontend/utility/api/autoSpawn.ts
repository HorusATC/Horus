import type { components } from "@/types/api.generated";
import type { ScenarioAircraft } from "@/types/scenario";

export type AutoSpawnStatusDto = components["schemas"]["AutoSpawnStatusDto"];

type AutoSpawnStartBody = {
  intervalSeconds: number;
  maxAircraft: number;
  templates: ScenarioAircraft[];
};

export const AUTO_SPAWN_TIMEOUT_MS = 5000;
export const AUTO_SPAWN_POLL_INTERVAL_MS = 1000;

type AutoSpawnFailureKind =
  | "http-error"
  | "network"
  | "timeout"
  | "invalid-response"
  | "aborted";

type AutoSpawnResult =
  | { ok: true; data: AutoSpawnStatusDto }
  | { ok: false; kind: AutoSpawnFailureKind; message: string; status?: number };

function isNullableInteger(value: unknown): value is number | null | undefined {
  return value === undefined || value === null || Number.isInteger(value);
}

export function parseAutoSpawnStatusResponse(
  value: unknown
): AutoSpawnStatusDto | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  if (typeof root.enabled !== "boolean") {
    return null;
  }
  if (!Number.isInteger(root.simTimeSeconds)) {
    return null;
  }
  const simTimeSeconds = root.simTimeSeconds as number;
  if (simTimeSeconds < 0) {
    return null;
  }
  if (!Number.isInteger(root.skippedCount)) {
    return null;
  }
  const skippedCount = root.skippedCount as number;
  if (skippedCount < 0) {
    return null;
  }
  if (!Number.isInteger(root.spawnedCount)) {
    return null;
  }
  const spawnedCount = root.spawnedCount as number;
  if (spawnedCount < 0) {
    return null;
  }
  if (!Number.isInteger(root.templateCount)) {
    return null;
  }
  const templateCount = root.templateCount as number;
  if (templateCount < 0) {
    return null;
  }
  if (!isNullableInteger(root.intervalSeconds)) {
    return null;
  }
  if (root.intervalSeconds !== undefined && root.intervalSeconds !== null) {
    const intervalSeconds = root.intervalSeconds;
    if (intervalSeconds < 0) {
      return null;
    }
  }
  if (!isNullableInteger(root.maxAircraft)) {
    return null;
  }
  if (root.maxAircraft !== undefined && root.maxAircraft !== null) {
    const maxAircraft = root.maxAircraft;
    if (maxAircraft < 0) {
      return null;
    }
  }
  if (!isNullableInteger(root.nextSpawnSimTimeSeconds)) {
    return null;
  }
  if (
    root.nextSpawnSimTimeSeconds !== undefined &&
    root.nextSpawnSimTimeSeconds !== null
  ) {
    const nextSpawnSimTimeSeconds = root.nextSpawnSimTimeSeconds;
    if (nextSpawnSimTimeSeconds < 0) {
      return null;
    }
  }
  if (!isNullableInteger(root.seed)) {
    return null;
  }

  return {
    enabled: root.enabled,
    simTimeSeconds,
    skippedCount,
    spawnedCount,
    templateCount,
    intervalSeconds: root.intervalSeconds ?? null,
    maxAircraft: root.maxAircraft ?? null,
    nextSpawnSimTimeSeconds: root.nextSpawnSimTimeSeconds ?? null,
    seed: root.seed ?? null,
  };
}

function readErrorMessage(text: string, fallback: string): string {
  try {
    const parsed = JSON.parse(text) as {
      message?: string;
      detail?: string;
    };
    return parsed.message ?? parsed.detail ?? fallback;
  } catch {
    return fallback;
  }
}

async function runAutoSpawnRequest(
  url: string,
  init: RequestInit,
  externalSignal: AbortSignal | undefined,
  invalidSchemaMessage: string
): Promise<AutoSpawnResult> {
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
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, AUTO_SPAWN_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const text = await response.text();
      return {
        ok: false,
        kind: "http-error",
        status: response.status,
        message: readErrorMessage(text, `HTTP ${response.status}`),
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
    const data = parseAutoSpawnStatusResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: invalidSchemaMessage,
      };
    }
    return { ok: true, data };
  } catch {
    if (externalSignal?.aborted) {
      return { ok: false, kind: "aborted", message: "Request aborted" };
    }
    if (timedOut) {
      return { ok: false, kind: "timeout", message: "Request timed out" };
    }
    return {
      ok: false,
      kind: "network",
      message: "Request failed",
    };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchAutoSpawnStatus(
  externalSignal?: AbortSignal
): Promise<AutoSpawnResult> {
  return runAutoSpawnRequest(
    "/api/scenario/auto-spawn",
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
    externalSignal,
    "Invalid auto-spawn status schema"
  );
}

export async function startAutoSpawn(
  body: AutoSpawnStartBody,
  externalSignal?: AbortSignal
): Promise<AutoSpawnResult> {
  return runAutoSpawnRequest(
    "/api/scenario/auto-spawn/start",
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        intervalSeconds: body.intervalSeconds,
        maxAircraft: body.maxAircraft,
        templates: body.templates,
      }),
    },
    externalSignal,
    "Invalid auto-spawn start response schema"
  );
}

export async function stopAutoSpawn(
  externalSignal?: AbortSignal
): Promise<AutoSpawnResult> {
  return runAutoSpawnRequest(
    "/api/scenario/auto-spawn/stop",
    {
      method: "POST",
      headers: { Accept: "application/json" },
    },
    externalSignal,
    "Invalid auto-spawn stop response schema"
  );
}
