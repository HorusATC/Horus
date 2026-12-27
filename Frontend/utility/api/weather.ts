import {
  formatWindProfileLevelLine,
  parseWindProfileLevels,
  type WindProfileLevel,
} from "@/utility/api/windProfile";

export const WEATHER_TIMEOUT_MS = 5000;

export const WEATHER_INTENSITIES = [
  "LIGHT",
  "MODERATE",
  "HEAVY",
  "EXTREME",
] as const;

export type WeatherIntensity = (typeof WEATHER_INTENSITIES)[number];

export type WeatherCell = {
  latitude: number;
  longitude: number;
  radiusNm: number;
  intensity: WeatherIntensity;
  baseAltitudeFt?: number | null;
  topAltitudeFt?: number | null;
};

export type { WindProfileLevel };
export { formatWindProfileLevelLine };

type WeatherResponse = {
  cellCount: number;
  cells: WeatherCell[];
  windProfile?: WindProfileLevel[];
};

type WeatherFailureKind =
  | "http-error"
  | "network"
  | "invalid-response"
  | "aborted";

export type WeatherResult =
  | { ok: true; data: WeatherResponse }
  | { ok: false; kind: WeatherFailureKind; message: string };

const INTENSITY_SET: ReadonlySet<string> = new Set(WEATHER_INTENSITIES);

function weatherCellRequestBody(cell: WeatherCell): Record<string, unknown> {
  const body: Record<string, unknown> = {
    latitude: cell.latitude,
    longitude: cell.longitude,
    radiusNm: cell.radiusNm,
    intensity: cell.intensity,
  };
  if (cell.baseAltitudeFt !== undefined && cell.baseAltitudeFt !== null) {
    body.baseAltitudeFt = cell.baseAltitudeFt;
  }
  if (cell.topAltitudeFt !== undefined && cell.topAltitudeFt !== null) {
    body.topAltitudeFt = cell.topAltitudeFt;
  }
  return body;
}

function readWeatherHttpErrorMessage(text: string, status: number): string {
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

function isOptionalAltitude(value: unknown): boolean {
  return (
    value === undefined || value === null || Number.isFinite(value as number)
  );
}

export function parseWeatherResponse(value: unknown): WeatherResponse | null {
  if (value === null || typeof value !== "object") {
    return null;
  }
  const root = value as Record<string, unknown>;
  if (!Number.isInteger(root.cellCount) || !Array.isArray(root.cells)) {
    return null;
  }
  const cellCount = root.cellCount as number;
  if (root.cells.length !== cellCount) {
    return null;
  }

  const cells: WeatherCell[] = [];
  for (const entry of root.cells) {
    if (entry === null || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    const latitude = item.latitude as number;
    const longitude = item.longitude as number;
    const radiusNm = item.radiusNm as number;
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      !Number.isFinite(radiusNm) ||
      radiusNm <= 0 ||
      !INTENSITY_SET.has(item.intensity as string) ||
      !isOptionalAltitude(item.baseAltitudeFt) ||
      !isOptionalAltitude(item.topAltitudeFt)
    ) {
      return null;
    }
    cells.push({
      latitude,
      longitude,
      radiusNm,
      intensity: item.intensity as WeatherIntensity,
      baseAltitudeFt:
        item.baseAltitudeFt === undefined
          ? null
          : (item.baseAltitudeFt as number | null),
      topAltitudeFt:
        item.topAltitudeFt === undefined
          ? null
          : (item.topAltitudeFt as number | null),
    });
  }

  const windProfile = parseWindProfileLevels(root.windProfile);
  if (windProfile === null) {
    return { cellCount, cells };
  }
  return { cellCount, cells, windProfile };
}

export async function fetchWeather(
  externalSignal?: AbortSignal
): Promise<WeatherResult> {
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
    const response = await fetch("/api/scenario/weather", {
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
    const data = parseWeatherResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid weather schema",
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

export async function updateWeather(
  cells: WeatherCell[],
  externalSignal?: AbortSignal
): Promise<WeatherResult> {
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
    const response = await fetch("/api/scenario/weather", {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
      body: JSON.stringify({
        cells: cells.map(weatherCellRequestBody),
      }),
    });
    if (!response.ok) {
      const text = await response.text();
      return {
        ok: false,
        kind: "http-error",
        message: readWeatherHttpErrorMessage(text, response.status),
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
    const data = parseWeatherResponse(parsed);
    if (data === null) {
      return {
        ok: false,
        kind: "invalid-response",
        message: "Invalid weather schema",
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
