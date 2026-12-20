import { controlAircraft } from "./controlAircraft";
import type { InstructedVector } from "@/types/instructedVector";

const originalFetch = global.fetch;

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe("controlAircraft", () => {
  const instructedVector: InstructedVector = {
    altitude: 35000,
    groundSpeed: 250,
    heading: 90,
  };

  it.each([
    ["empty string", ""],
    ["too short", "A"],
  ])("returns false when callsign is %s", async (_, callsign) => {
    const result = await controlAircraft(callsign, instructedVector);
    expect(result).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("sends GS payload by default", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

    const result = await controlAircraft("JAL123", instructedVector);

    expect(result).toBe(true);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/aircraft/control/JAL123"),
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          instructedAltitude: 35000,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
          instructedIndicatedAirspeed: null,
          instructedMach: null,
        }),
      })
    );
  });

  it("sends IAS payload with instructedIndicatedAirspeed", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

    await controlAircraft("JAL123", instructedVector, "IAS");

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/aircraft/control/JAL123"),
      expect.objectContaining({
        body: JSON.stringify({
          instructedAltitude: 35000,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
          instructedIndicatedAirspeed: 250,
          instructedMach: null,
        }),
      })
    );
  });

  it("sends MACH payload with instructedMach", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

    await controlAircraft("JAL123", instructedVector, "MACH", 0.78);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/aircraft/control/JAL123"),
      expect.objectContaining({
        body: JSON.stringify({
          instructedAltitude: 35000,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
          instructedIndicatedAirspeed: null,
          instructedMach: 0.78,
        }),
      })
    );
  });

  it("GS mode ignores a non-null instructedMach argument", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true });

    await controlAircraft("JAL123", instructedVector, "GS", 0.78);

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/aircraft/control/JAL123"),
      expect.objectContaining({
        body: JSON.stringify({
          instructedAltitude: 35000,
          instructedGroundSpeed: 250,
          instructedHeading: 90,
          instructedIndicatedAirspeed: null,
          instructedMach: null,
        }),
      })
    );
  });

  it("rejects an invalid speed mode string", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => {});
    const result = await controlAircraft(
      "JAL123",
      instructedVector,
      "" as "GS"
    );
    expect(result).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith("Invalid speed mode");
    errorSpy.mockRestore();
  });

  it.each([
    [
      "returns not ok",
      () => (global.fetch as jest.Mock).mockResolvedValue({ ok: false }),
    ],
    [
      "throws",
      () =>
        (global.fetch as jest.Mock).mockRejectedValue(
          new Error("Network error")
        ),
    ],
  ])("returns false when fetch %s", async (_, setupFetch) => {
    setupFetch();

    const result = await controlAircraft("JAL123", instructedVector);

    expect(result).toBe(false);
  });
});
