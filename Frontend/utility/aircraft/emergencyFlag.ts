import type { EmergencyStatus } from "./aircraftClass";

export type EmergencyFlagDisplay = {
  label: string;
  color: string;
};

const EMERGENCY_FLAG_DISPLAY: Record<
  Exclude<EmergencyStatus, "NONE">,
  EmergencyFlagDisplay
> = {
  MAYDAY: { label: "MAYDAY", color: "#ec4899" },
  PAN_PAN: { label: "PAN PAN", color: "#c084fc" },
};

export function emergencyFlagDisplay(
  status: EmergencyStatus
): EmergencyFlagDisplay | null {
  if (status === "NONE") {
    return null;
  }
  return EMERGENCY_FLAG_DISPLAY[status];
}

export function parseEmergencyStatus(value: unknown): EmergencyStatus {
  if (value === "MAYDAY" || value === "PAN_PAN" || value === "NONE") {
    return value;
  }
  return "NONE";
}
