import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";

function createMockContext() {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(),
    fill: jest.fn(),
    fillText: jest.fn(),
    fillRect: jest.fn(),
    arc: jest.fn(),
    setLineDash: jest.fn(),
    measureText: jest.fn(() => ({ width: 40 })),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
  } as unknown as CanvasRenderingContext2D & {
    fillText: jest.Mock;
  };
}

const center = { latitude: 35.55, longitude: 139.78 };
const displayRange = { range: 80 };
const dataBlock: DataBlockDisplaySetting = {
  squawk: false,
  aircraftType: true,
  eta: true,
  atcClearanceMemo: false,
};

function baseAircraft(
  overrides: {
    indicatedAirspeedKnots?: number | null;
    instructedMach?: number | null;
  } = {}
): Aircraft {
  return new Aircraft(
    "JAL123",
    { x: 500, y: 500, altitude: 35000 },
    { latitude: 35.6, longitude: 139.75 },
    { heading: 90, groundSpeed: 450, verticalSpeed: 0 },
    { heading: 90, groundSpeed: 450, altitude: 35000 },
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
    overrides.indicatedAirspeedKnots ?? null,
    false,
    false,
    false,
    null,
    null,
    null,
    null,
    false,
    overrides.instructedMach ?? null
  );
}

describe("drawAircraft Mach data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("draws M78 at the shared speed slot when instructedMach is 0.78", () => {
    const ctx = createMockContext();
    const ac = baseAircraft({ instructedMach: 0.78 });
    const labelX = ac.position.x + ac.label.x;
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "M78",
      labelX + 20,
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      "78",
      labelX + 20,
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      "M78",
      labelX - 20,
      expect.any(Number)
    );
  });

  it("draws IAS when instructedMach is null and IAS is set", () => {
    const ctx = createMockContext();
    const ac = baseAircraft({ indicatedAirspeedKnots: 280 });
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "I28",
      expect.any(Number),
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      expect.stringMatching(/^M\d+$/),
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("prefers Mach over IAS in the shared slot", () => {
    const ctx = createMockContext();
    const ac = baseAircraft({
      indicatedAirspeedKnots: 280,
      instructedMach: 0.78,
    });
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "M78",
      expect.any(Number),
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      "I28",
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("draws neither Mach nor IAS when both are null", () => {
    const ctx = createMockContext();
    const ac = baseAircraft();
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      expect.stringMatching(/^[MI]\d+$/),
      expect.any(Number),
      expect.any(Number)
    );
  });
});
