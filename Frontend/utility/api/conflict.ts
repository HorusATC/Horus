import type { components } from "@/types/api.generated";

/** Distances match backend `RiskAssessment`: horizontal NM, vertical ft, TCPA seconds. */
export type HorizontalMinimumKind = ConflictAlertDto["horizontalMinimumKind"];

export type WakeCategoryCode = NonNullable<
  ConflictAlertDto["wakeLeaderCategory"]
>;

export type ConflictAlertDto = components["schemas"]["ConflictAlertDto"];

export type ConflictStatisticsDto =
  components["schemas"]["ConflictStatisticsDto"];

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(path, {
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function fetchConflictStatistics(): Promise<ConflictStatisticsDto | null> {
  return fetchJson<ConflictStatisticsDto>("/api/conflict/statistics");
}

export async function fetchConflictAll(): Promise<ConflictAlertDto[] | null> {
  return fetchJson<ConflictAlertDto[]>("/api/conflict/all");
}

export async function fetchAircraftConflicts(
  callsign: string
): Promise<ConflictAlertDto[] | null> {
  const encoded = encodeURIComponent(callsign);
  return fetchJson<ConflictAlertDto[]>(`/api/conflict/aircraft/${encoded}`);
}
