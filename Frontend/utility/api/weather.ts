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

type WeatherResponse = {
  cellCount: number;
  cells: WeatherCell[];
};

type WeatherFailureKind =
  | "http-error"
  | "network"
  | "invalid-response"
  | "aborted";

type WeatherResult =
  | { ok: true; data: WeatherResponse }
  | { ok: false; kind: WeatherFailureKind; message: string };

const INTENSITY_SET = new Set<string>(WEATHER_INTENSITIES);

function isWeatherIntensity(value: unknown): value is WeatherIntensity {
  return typeof value === "string" && INTENSITY_SET.has(value);
}

function isOptionalAltitude(
  value: unknown
): value is number | null | undefined {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "number" && Number.isFinite(value))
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
  if (cellCount < 0 || root.cells.length !== cellCount) {
    return null;
  }

  const cells: WeatherCell[] = [];
  for (const entry of root.cells) {
    if (entry === null || typeof entry !== "object") {
      return null;
    }
    const item = entry as Record<string, unknown>;
    if (
      typeof item.latitude !== "number" ||
      !Number.isFinite(item.latitude) ||
      typeof item.longitude !== "number" ||
      !Number.isFinite(item.longitude) ||
      typeof item.radiusNm !== "number" ||
      !Number.isFinite(item.radiusNm) ||
      item.radiusNm <= 0 ||
      !isWeatherIntensity(item.intensity) ||
      !isOptionalAltitude(item.baseAltitudeFt) ||
      !isOptionalAltitude(item.topAltitudeFt)
    ) {
      return null;
    }
    const cell: WeatherCell = {
      latitude: item.latitude,
      longitude: item.longitude,
      radiusNm: item.radiusNm,
      intensity: item.intensity,
    };
    if (item.baseAltitudeFt !== undefined) {
      cell.baseAltitudeFt = item.baseAltitudeFt;
    }
    if (item.topAltitudeFt !== undefined) {
      cell.topAltitudeFt = item.topAltitudeFt;
    }
    cells.push(cell);
  }

  return { cellCount, cells };
}

export function emptyWeatherCells(): WeatherCell[] {
  return [];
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
