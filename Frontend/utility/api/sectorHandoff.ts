import type { components } from "@/types/api.generated";

type SectorHandoffRequestDto = components["schemas"]["SectorHandoffRequestDto"];
type SectorHandoffResponseDto =
  components["schemas"]["SectorHandoffResponseDto"];

export type SectorHandoffResult = {
  ok: boolean;
  status: number;
  message?: string;
  sectorHandoff?: boolean;
};

const FALLBACK_MESSAGE = "Failed to update sector handoff";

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

export async function postSectorHandoff(
  callsign: string,
  handedOff: boolean,
  signal?: AbortSignal
): Promise<SectorHandoffResult> {
  try {
    const body: SectorHandoffRequestDto = { handedOff };
    const response = await fetch(
      `/api/aircraft/${encodeURIComponent(callsign)}/sector-handoff`,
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
        const data = (await response.json()) as SectorHandoffResponseDto;
        return {
          ok: true,
          status: response.status,
          sectorHandoff: data.sectorHandoff,
        };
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
    return { ok: false, status: 0, message: FALLBACK_MESSAGE };
  }
}
