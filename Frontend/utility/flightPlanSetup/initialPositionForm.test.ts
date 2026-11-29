import { positionToFormStrings } from "./initialPositionForm";

describe("positionToFormStrings", () => {
  it("stringifies all fields", () => {
    const s = positionToFormStrings({
      latitude: 35.5,
      longitude: 139.1,
      altitude: 320,
      heading: 270,
      groundSpeed: 250,
      verticalSpeed: -500,
    });
    expect(s.lat).toBe("35.5");
    expect(s.lon).toBe("139.1");
    expect(s.altitude).toBe("320");
    expect(s.verticalSpeed).toBe("-500");
  });

  it("shows start altitude as whole feet, not float noise", () => {
    const s = positionToFormStrings({
      latitude: 35.5,
      longitude: 139.1,
      altitude: 11653.999999999904,
      heading: 270,
      groundSpeed: 250,
      verticalSpeed: 0,
    });
    expect(s.altitude).toBe("11654");
    expect(s.altitude).not.toContain(".");
  });
});
