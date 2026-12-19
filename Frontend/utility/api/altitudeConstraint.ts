import type { components } from "@/types/api.generated";

export type AltitudeConstraintRequestDto =
  components["schemas"]["AltitudeConstraintRequestDto"];
export type AltitudeConstraintResponseDto =
  components["schemas"]["AltitudeConstraintResponseDto"];

export type AltitudeConstraintResult =
  | { ok: true; data: AltitudeConstraintResponseDto }
  | { ok: false; status?: number; message: string };

const FALLBACK_MESSAGE = "Failed to update altitude constraint";

export async function postAltitudeConstraint(
  callsign: string,
  body: AltitudeConstraintRequestDto,
  signal?: AbortSignal
): Promise<AltitudeConstraintResult> {
  try {
    const response = await fetch(
      `/api/aircraft/${encodeURIComponent(callsign)}/altitude-constraint`,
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
        const data = (await response.json()) as AltitudeConstraintResponseDto;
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
    let parsed: { message?: string; detail?: string } | null = null;
    try {
      parsed = JSON.parse(text) as { message?: string; detail?: string };
    } catch {
      parsed = null;
    }

    return {
      ok: false,
      status: response.status,
      message: parsed?.message ?? parsed?.detail ?? FALLBACK_MESSAGE,
    };
  } catch {
    return { ok: false, message: FALLBACK_MESSAGE };
  }
}
