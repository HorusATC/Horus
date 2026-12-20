import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";

type CapturedFillText = { text: string; fillStyle: string; y: number };

function createMockContext(): {
  ctx: CanvasRenderingContext2D;
  fillTextCalls: CapturedFillText[];
} {
  const fillTextCalls: CapturedFillText[] = [];
  const ctx = {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    fill: jest.fn(),
    fillText: jest.fn(function (
      this: { fillStyle: string },
      text: string,
      _x: number,
      y: number
    ) {
      fillTextCalls.push({
        text: String(text),
        fillStyle: this.fillStyle,
        y: Number(y),
      });
    }),
    fillRect: jest.fn(),
    arc: jest.fn(),
    setLineDash: jest.fn(),
    measureText: jest.fn((text: string) => ({
      width: String(text).length * 8,
    })),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    fillTextCalls,
  };
}

const center = { latitude: 35.55, longitude: 139.78 };
const displayRange = { range: 80 };
const dataBlock: DataBlockDisplaySetting = {
  squawk: false,
  aircraftType: false,
  eta: false,
  atcClearanceMemo: false,
  etaTimeZone: "UTC",
};

function baseAircraft(
  overrides: {
    sectorHandoff?: boolean;
    towerHandoff?: boolean;
    emergency?: "NONE" | "MAYDAY" | "PAN_PAN";
  } = {}
): Aircraft {
  return new Aircraft(
    "JAL505",
    { x: 500, y: 500, altitude: 15000 },
    { latitude: 35.6, longitude: 139.75 },
    { heading: 90, groundSpeed: 270, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 270, altitude: 15000 },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "NRT",
    "RJAA",
    null,
    "14:30",
    50,
    50,
    0,
    "HEADING",
    null,
    false,
    false,
    overrides.towerHandoff ?? false,
    null,
    null,
    null,
    null,
    false,
    null,
    overrides.emergency ?? "NONE",
    overrides.sectorHandoff ?? false
  );
}

describe("drawAircraft sector handoff data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("draws H/O in sky cyan when sectorHandoff is true", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ sectorHandoff: true }),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "H/O",
          fillStyle: "#38bdf8",
        }),
      ])
    );
  });

  it("omits H/O when sectorHandoff is false", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ sectorHandoff: false }),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls.map((call) => call.text)).not.toContain("H/O");
  });

  it("grows labelHitBottomOffsetPx with the H/O row", () => {
    const without = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ sectorHandoff: false }),
      dataBlock,
      false,
      []
    );
    const withHandoff = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ sectorHandoff: true }),
      dataBlock,
      false,
      []
    );
    expect(withHandoff - without).toBe(15);
  });

  it("draws H/O after TWR when both handoff flags are set", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ sectorHandoff: true, towerHandoff: true }),
      displayRange,
      center,
      dataBlock
    );

    const twr = fillTextCalls.find((call) => call.text === "TWR");
    const ho = fillTextCalls.find((call) => call.text === "H/O");
    expect(twr).toEqual(expect.objectContaining({ fillStyle: "#38bdf8" }));
    expect(ho).toEqual(expect.objectContaining({ fillStyle: "#38bdf8" }));
    expect(twr?.y).toBeLessThan(ho?.y ?? Number.NEGATIVE_INFINITY);
    expect((ho?.y ?? 0) - (twr?.y ?? 0)).toBe(15);
  });

  it("keeps H/O independent from MAYDAY color", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ sectorHandoff: true, emergency: "MAYDAY" }),
      displayRange,
      center,
      dataBlock
    );

    const ho = fillTextCalls.find((call) => call.text === "H/O");
    const mayday = fillTextCalls.find((call) => call.text === "MAYDAY");
    expect(ho).toEqual(expect.objectContaining({ fillStyle: "#38bdf8" }));
    expect(mayday).toEqual(expect.objectContaining({ fillStyle: "#ec4899" }));
    expect(ho?.y).toBeLessThan(mayday?.y ?? Number.NEGATIVE_INFINITY);
  });
});
