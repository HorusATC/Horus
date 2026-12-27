import {
  type WindProfileLevel,
  windProfileLevelsEqual,
} from "@/utility/api/windProfile";
import { WEATHER_TIMEOUT_MS } from "@/utility/api/weather";

export type ScenarioWindProfileResponse = {
  levels: WindProfileLevel[];
};

type WindProfileFailureKind =
  | "http-error"
  | "network"
  | "invalid-response"
  | "aborted";

export type WindProfileResult =
  | { ok: true; data: ScenarioWindProfileResponse }
  | { ok: false; kind: WindProfileFailureKind; message: string };

export type { WindProfileLevel };

function isPlainLevelRecord(entry: unknown): entry is Record<string, unknown> {
  return entry !== null && typeof entry === "object" && !Array.isArray(entry);
}

function isIntegerNumber(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  return Number.isInteger(Number(value));
}

function parseLevelsArray(value: unknown): WindProfileLevel[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const levels: WindProfileLevel[] = [];
  for (const entry of value) {
    if (!isPlainLevelRecord(entry)) {
      return null;
    }
    const altitudeFt = entry.altitudeFt;
    const directionDeg = entry.directionDeg;
    const speedKt = entry.speedKt;
    if (
      !isIntegerNumber(altitudeFt) ||
      !isIntegerNumber(directionDeg) ||
      !isIntegerNumber(speedKt)
    ) {
      return null;
    }
    levels.push({
      altitudeFt,
      directionDeg,
      speedKt,
    });
  }
  levels.sort((left, right) => left.altitudeFt - right.altitudeFt);
  return levels;
}

export function parseWindProfileResponse(
  value: unknown
): ScenarioWindProfileResponse | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  const levels = parseLevelsArray(root.levels);
  if (levels === null) {
    return null;
  }
  return { levels };
}

function isAsciiWindProfileText(value: string): boolean {
  return value.length > 0 && !/[^\x00-\x7F]/.test(value);
}

export function englishWindProfileActionMessage(
  message: string,
  status: number
): string {
  if (isAsciiWindProfileText(message)) {
    return message;
  }
  return `Wind profile update rejected (HTTP ${status})`;
}

export function windProfileLoadErrorMessage(message: string): string {
  if (isAsciiWindProfileText(message)) {
    return message;
  }
  return "Failed to load wind profile";
}

function readWindProfileHttpErrorMessage(text: string, status: number): string {
  const fallback = `HTTP ${status}`;
  try {
    const parsed = JSON.parse(text) as {
      message?: unknown;
      detail?: unknown;
    };
    if (typeof parsed.message === "string") {
      return parsed.message;
    }
    if (typeof parsed.detail === "string") {
      return parsed.detail;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function windProfileRequestBody(
  levels: WindProfileLevel[]
): Record<string, unknown> {
  return {
    levels: levels.map((level) => ({
      altitudeFt: level.altitudeFt,
      directionDeg: level.directionDeg,
      speedKt: level.speedKt,
    })),
  };
}

async function requestWindProfile(
  init: RequestInit,
  externalSignal: AbortSignal | undefined,
  mapHttpError: (response: Response) => Promise<string> | string
): Promise<WindProfileResult> {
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
  const timeoutId = setTimeout(() => controller.abort(), WEATHER_TIMEOUT_MS);

  try {
    const response = await fetch("/api/scenario/wind-profile", {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        kind: "http-error",
        message: await mapHttpError(response),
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
    const data = parseWindProfileResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid wind profile schema",
      };
    }
    return { ok: true, data };
  } catch {
    if (externalSignal?.aborted) {
      return { ok: false, kind: "aborted", message: "Request aborted" };
    }
    return {
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    };
  } finally {
    clearTimeout(timeoutId);
    if (externalSignal !== undefined) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export async function fetchWindProfile(
  externalSignal?: AbortSignal
): Promise<WindProfileResult> {
  return requestWindProfile(
    {
      method: "GET",
      headers: { Accept: "application/json" },
    },
    externalSignal,
    (response) => `HTTP ${response.status}`
  );
}

export async function updateWindProfile(
  levels: WindProfileLevel[],
  externalSignal?: AbortSignal
): Promise<WindProfileResult> {
  const sorted = [...levels].sort(
    (left, right) => left.altitudeFt - right.altitudeFt
  );
  return requestWindProfile(
    {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(windProfileRequestBody(sorted)),
    },
    externalSignal,
    async (response) => {
      const text = await response.text();
      return englishWindProfileActionMessage(
        readWindProfileHttpErrorMessage(text, response.status),
        response.status
      );
    }
  );
}

export function scenarioWindProfileResponseEqual(
  left: ScenarioWindProfileResponse,
  right: ScenarioWindProfileResponse
): boolean {
  return windProfileLevelsEqual(left.levels, right.levels);
}
