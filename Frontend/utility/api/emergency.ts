import type { components } from "@/types/api.generated";
import type { EmergencyStatus } from "@/utility/aircraft/aircraftClass";

export type EmergencyAssignmentDto =
  components["schemas"]["EmergencyAssignmentDto"];
export type EmergencyResponseDto =
  components["schemas"]["EmergencyResponseDto"];

export type EmergencyResult =
  | { ok: true; data: EmergencyResponseDto }
  | { ok: false; status?: number; message: string };

const FALLBACK_MESSAGE = "Failed to update emergency flag";

function readErrorMessage(text: string): string {
  try {
    const parsed = JSON.parse(text) as {
      message?: string;
      detail?: string;
    };
    return parsed.message ?? parsed.detail ?? FALLBACK_MESSAGE;
  } catch {
    return FALLBACK_MESSAGE;
  }
}

export async function postEmergency(
  callsign: string,
  emergency: EmergencyStatus,
  signal?: AbortSignal
): Promise<EmergencyResult> {
  try {
    const body: EmergencyAssignmentDto = { emergency };
    const response = await fetch(
      `/api/aircraft/${encodeURIComponent(callsign)}/emergency`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(body),
        signal,
      }
    );

    if (response.ok) {
      try {
        const data = (await response.json()) as EmergencyResponseDto;
        return { ok: true, data };
      } catch {
        return {
          ok: false,
          status: response.status,
          message: FALLBACK_MESSAGE,
        };
      }
    }

    const text = await response.text();
    return {
      ok: false,
      status: response.status,
      message: readErrorMessage(text),
    };
  } catch {
    return { ok: false, message: FALLBACK_MESSAGE };
  }
}
