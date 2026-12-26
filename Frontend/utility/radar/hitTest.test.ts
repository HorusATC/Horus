import { isWithinLabelBounds, isWithinRadius } from "./hitTest";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import { DrawAircraft } from "@/utility/aircraft/drawAircraft";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";

jest.mock("@/utility/aircraft/drawAircraft", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/aircraft/drawAircraft")
  >("@/utility/aircraft/drawAircraft");
  return {
    ...actual,
    DrawAircraft: {
      ...actual.DrawAircraft,
      labelHitBottomOffsetPx: jest.fn(() => 40),
      labelHitTopPadPx: jest.fn(() => 5),
      labelHitWidthPx: jest.fn(() => 80),
    },
  };
});

function aircraft(): Aircraft {
  return new Aircraft(
    "JAL1",
    { x: 100, y: 200, altitude: 5000 },
    { latitude: 35, longitude: 139 },
    { heading: 90, groundSpeed: 250, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 250, altitude: 5000 },
    null,
    "Commercial",
    "A320",
    "HND",
    "RJTT",
    "NRT",
    "RJAA",
    null,
    "14:30",
    50,
    50,
    0
  );
}

const setting: DataBlockDisplaySetting = {
  squawk: true,
  aircraftType: true,
  eta: true,
  atcClearanceMemo: false,
  etaTimeZone: "UTC",
};

describe("isWithinRadius", () => {
  it("accepts points inside the square hit box", () => {
    expect(isWithinRadius(100, 200, { x: 100, y: 200 }, 30)).toBe(true);
    expect(isWithinRadius(130, 230, { x: 100, y: 200 }, 30)).toBe(true);
  });

  it("rejects points outside the square hit box", () => {
    expect(isWithinRadius(131, 200, { x: 100, y: 200 }, 30)).toBe(false);
    expect(isWithinRadius(100, 231, { x: 100, y: 200 }, 30)).toBe(false);
  });
});

describe("isWithinLabelBounds", () => {
  it("uses the data-block hit padding helpers", () => {
    const ac = aircraft();
    expect(isWithinLabelBounds(10, 20, 10, 20, ac, setting, true, [])).toBe(
      true
    );
    expect(DrawAircraft.labelHitBottomOffsetPx).toHaveBeenCalled();
    expect(isWithinLabelBounds(200, 20, 10, 20, ac, setting, false, [])).toBe(
      false
    );
  });
});
