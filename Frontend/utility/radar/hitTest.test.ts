import { isWithinLabelBounds, isWithinRadius } from "./hitTest";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import { DrawAircraft } from "@/utility/aircraft/drawAircraft";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { DATA_BLOCK_HIT_LEFT_PAD_PX } from "@/utility/aircraft/drawAircraft";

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
  const position = { x: 100, y: 200 };
  const radius = 30;

  it("includes the inclusive square edges", () => {
    expect(isWithinRadius(70, 200, position, radius)).toBe(true);
    expect(isWithinRadius(130, 200, position, radius)).toBe(true);
    expect(isWithinRadius(100, 170, position, radius)).toBe(true);
    expect(isWithinRadius(100, 230, position, radius)).toBe(true);
  });

  it("rejects just outside each edge", () => {
    expect(isWithinRadius(69, 200, position, radius)).toBe(false);
    expect(isWithinRadius(131, 200, position, radius)).toBe(false);
    expect(isWithinRadius(100, 169, position, radius)).toBe(false);
    expect(isWithinRadius(100, 231, position, radius)).toBe(false);
  });
});

describe("isWithinLabelBounds", () => {
  const labelX = 10;
  const labelY = 20;

  it("includes the inclusive hit rectangle edges", () => {
    const ac = aircraft();
    const left = labelX - DATA_BLOCK_HIT_LEFT_PAD_PX;
    const right = labelX + 80;
    const top = labelY - 5;
    const bottom = labelY + 40;
    expect(
      isWithinLabelBounds(left, labelY, labelX, labelY, ac, setting, true, [])
    ).toBe(true);
    expect(
      isWithinLabelBounds(right, labelY, labelX, labelY, ac, setting, true, [])
    ).toBe(true);
    expect(
      isWithinLabelBounds(labelX, top, labelX, labelY, ac, setting, true, [])
    ).toBe(true);
    expect(
      isWithinLabelBounds(labelX, bottom, labelX, labelY, ac, setting, true, [])
    ).toBe(true);
    expect(DrawAircraft.labelHitBottomOffsetPx).toHaveBeenCalledWith(
      ac,
      setting,
      true,
      []
    );
  });

  it("rejects just outside each edge", () => {
    const ac = aircraft();
    const left = labelX - DATA_BLOCK_HIT_LEFT_PAD_PX;
    const right = labelX + 80;
    const top = labelY - 5;
    const bottom = labelY + 40;
    expect(
      isWithinLabelBounds(
        left - 1,
        labelY,
        labelX,
        labelY,
        ac,
        setting,
        false,
        []
      )
    ).toBe(false);
    expect(
      isWithinLabelBounds(
        right + 1,
        labelY,
        labelX,
        labelY,
        ac,
        setting,
        false,
        []
      )
    ).toBe(false);
    expect(
      isWithinLabelBounds(
        labelX,
        top - 1,
        labelX,
        labelY,
        ac,
        setting,
        false,
        []
      )
    ).toBe(false);
    expect(
      isWithinLabelBounds(
        labelX,
        bottom + 1,
        labelX,
        labelY,
        ac,
        setting,
        false,
        []
      )
    ).toBe(false);
  });
});
