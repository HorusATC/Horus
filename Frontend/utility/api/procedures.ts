import type { components } from "@/types/api.generated";

export type ProcedureSummary = components["schemas"]["ProcedureSummaryDto"];

type ProcedureListResponse = components["schemas"]["ProcedureListResponseDto"];

type AssignProcedureRequest =
  components["schemas"]["AssignProcedureRequestDto"];

type AssignProcedureResponse =
  components["schemas"]["AssignProcedureResponseDto"];

export async function fetchProcedures(
  airportIcao: string = "RJTT"
): Promise<ProcedureListResponse | null> {
  try {
    const response = await fetch(
      `/api/procedures?airport=${encodeURIComponent(airportIcao)}`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      }
    );
    if (!response.ok) return null;
    return (await response.json()) as ProcedureListResponse;
  } catch (error) {
    console.error("Error fetching procedures:", error);
    return null;
  }
}

export async function assignProcedure(
  callsign: string,
  request: AssignProcedureRequest
): Promise<AssignProcedureResponse | null> {
  try {
    const response = await fetch(
      `/api/aircraft/${encodeURIComponent(callsign)}/assign-procedure`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request),
      }
    );
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as AssignProcedureResponse;
  } catch (error) {
    console.error("Error assigning procedure:", error);
    return null;
  }
}
