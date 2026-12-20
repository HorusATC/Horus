import { emergencyFlagDisplay, parseEmergencyStatus } from "./emergencyFlag";

describe("emergencyFlagDisplay", () => {
  it("maps MAYDAY to magenta label", () => {
    expect(emergencyFlagDisplay("MAYDAY")).toEqual({
      label: "MAYDAY",
      color: "#ec4899",
    });
  });

  it("maps PAN_PAN to violet PAN PAN label", () => {
    expect(emergencyFlagDisplay("PAN_PAN")).toEqual({
      label: "PAN PAN",
      color: "#c084fc",
    });
  });

  it("returns null for NONE", () => {
    expect(emergencyFlagDisplay("NONE")).toBeNull();
  });
});

describe("parseEmergencyStatus", () => {
  it("accepts MAYDAY and PAN_PAN", () => {
    expect(parseEmergencyStatus("MAYDAY")).toBe("MAYDAY");
    expect(parseEmergencyStatus("PAN_PAN")).toBe("PAN_PAN");
  });

  it("maps explicit NONE and unknown values to NONE", () => {
    expect(parseEmergencyStatus("NONE")).toBe("NONE");
    expect(parseEmergencyStatus(undefined)).toBe("NONE");
    expect(parseEmergencyStatus(null)).toBe("NONE");
    expect(parseEmergencyStatus("mayday")).toBe("NONE");
    expect(parseEmergencyStatus("EMRG")).toBe("NONE");
    expect(parseEmergencyStatus(7700)).toBe("NONE");
  });
});
