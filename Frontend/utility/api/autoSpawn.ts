import type { components } from "@/types/api.generated";
import type { ScenarioAircraft } from "@/types/scenario";

export type AutoSpawnStatusDto = components["schemas"]["AutoSpawnStatusDto"];

type AutoSpawnStartBody = {
  intervalSeconds: number;
  maxAircraft: number;
  templates: ScenarioAircraft[];
  templateWeights?: number[];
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

function readRequiredNonNegativeInteger(value: unknown): number | null {
  if (!Number.isInteger(value)) {
    return null;
  }
  const n = value as number;
  if (n < 0) {
    return null;
  }
  return n;
}

function readOptionalNonNegativeInteger(value: unknown): number | null | false {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Number.isInteger(value)) {
    return false;
  }
  const n = value as number;
  if (n < 0) {
    return false;
  }
  return n;
}

function readOptionalInteger(value: unknown): number | null | false {
  if (value === undefined || value === null) {
    return null;
  }
  if (!Number.isInteger(value)) {
    return false;
  }
  return value as number;
}

function readOptionalTemplateWeights(
  value: unknown
): number[] | null | false | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return null;
  }
  if (!Array.isArray(value)) {
    return false;
  }
  const weights: number[] = [];
  for (const entry of value) {
    if (!Number.isInteger(entry)) {
      return false;
    }
    weights.push(entry as number);
  }
  return weights;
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
  const simTimeSeconds = readRequiredNonNegativeInteger(root.simTimeSeconds);
  if (simTimeSeconds === null) {
    return null;
  }
  const skippedCount = readRequiredNonNegativeInteger(root.skippedCount);
  if (skippedCount === null) {
    return null;
  }
  const spawnedCount = readRequiredNonNegativeInteger(root.spawnedCount);
  if (spawnedCount === null) {
    return null;
  }
  const templateCount = readRequiredNonNegativeInteger(root.templateCount);
  if (templateCount === null) {
    return null;
  }
  const intervalSeconds = readOptionalNonNegativeInteger(root.intervalSeconds);
  if (intervalSeconds === false) {
    return null;
  }
  const maxAircraft = readOptionalNonNegativeInteger(root.maxAircraft);
  if (maxAircraft === false) {
    return null;
  }
  const nextSpawnSimTimeSeconds = readOptionalNonNegativeInteger(
    root.nextSpawnSimTimeSeconds
  );
  if (nextSpawnSimTimeSeconds === false) {
    return null;
  }
  const seed = readOptionalInteger(root.seed);
  if (seed === false) {
    return null;
  }
  const templateWeights = readOptionalTemplateWeights(root.templateWeights);
  if (templateWeights === false) {
    return null;
  }

  const parsed: AutoSpawnStatusDto = {
    enabled: root.enabled,
    simTimeSeconds,
    skippedCount,
    spawnedCount,
    templateCount,
    intervalSeconds,
    maxAircraft,
    nextSpawnSimTimeSeconds,
    seed,
  };
  if (templateWeights !== undefined) {
    parsed.templateWeights = templateWeights;
  }
  return parsed;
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
        templateWeights: body.templateWeights,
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
