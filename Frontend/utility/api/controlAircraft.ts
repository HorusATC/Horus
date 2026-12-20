import type { components } from "@/types/api.generated";
import type { InstructedVector } from "@/types/instructedVector";
import type { SpeedInstructionMode } from "@/utility/display/machInstructionInput";

export type ControlAircraftDto = Omit<
  components["schemas"]["ControlAircraftDto"],
  "instructedIndicatedAirspeed" | "instructedMach"
> & {
  instructedIndicatedAirspeed?: number | null;
  instructedMach?: number | null;
};

function toDto(
  vector: InstructedVector,
  speedMode: SpeedInstructionMode,
  instructedMach: number | null
): ControlAircraftDto {
  return {
    instructedAltitude: vector.altitude,
    instructedGroundSpeed: vector.groundSpeed,
    instructedHeading: vector.heading,
    instructedIndicatedAirspeed:
      speedMode === "IAS" ? vector.groundSpeed : null,
    instructedMach: speedMode === "MACH" ? instructedMach : null,
  };
}

export async function controlAircraft(
  callsign: string,
  instructedVector: InstructedVector,
  speedMode: SpeedInstructionMode = "GS",
  instructedMach: number | null = null
): Promise<boolean> {
  if (!callsign || callsign.length < 2) {
    console.error("No aircraft selected");
    return false;
  }
  if (speedMode !== "GS" && speedMode !== "IAS" && speedMode !== "MACH") {
    console.error("Invalid speed mode");
    return false;
  }

  const dto = toDto(instructedVector, speedMode, instructedMach);

  try {
    const response = await fetch(`/api/aircraft/control/${callsign}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dto),
    });

    if (response.ok) {
      console.log(`Aircraft ${callsign} controlled successfully.`);
      return true;
    }
    console.error(
      `Failed to control aircraft ${callsign}. Status:`,
      response.status
    );
    return false;
  } catch (error) {
    console.error("Error occurred while controlling aircraft:", error);
    return false;
  }
}
