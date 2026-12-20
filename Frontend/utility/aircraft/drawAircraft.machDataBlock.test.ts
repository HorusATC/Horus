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
    measureText: jest.fn((text: string) => ({
      width: String(text).length * 8,
    })),
    strokeStyle: "",
    fillStyle: "",
    globalAlpha: 1,
    lineWidth: 1,
    font: "",
  } as unknown as CanvasRenderingContext2D & {
    fillText: jest.Mock;
    measureText: jest.Mock;
  };
}

const center = { latitude: 35.55, longitude: 139.78 };
const displayRange = { range: 80 };
const dataBlock: DataBlockDisplaySetting = {
  squawk: false,
  aircraftType: true,
  eta: true,
  atcClearanceMemo: false,
  etaTimeZone: "UTC",
};

function baseAircraft(
  overrides: {
    indicatedAirspeedKnots?: number | null;
    instructedMach?: number | null;
    groundSpeed?: number;
    destinationIcao?: string;
  } = {}
): Aircraft {
  const groundSpeed = overrides.groundSpeed ?? 270;
  return new Aircraft(
    "JAL505",
    { x: 500, y: 500, altitude: 15000 },
    { latitude: 35.6, longitude: 139.75 },
    { heading: 90, groundSpeed, verticalSpeed: 0 },
    { heading: 90, groundSpeed, altitude: 15000 },
    null,
    "Commercial",
    "B738",
    "HND",
    "RJTT",
    "NRT",
    overrides.destinationIcao ?? "RJTT",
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

function speedLineCalls(
  ctx: CanvasRenderingContext2D & { fillText: jest.Mock }
): Array<{ text: string; x: number }> {
  const calls = ctx.fillText.mock.calls as unknown as Array<
    [unknown, unknown, ...unknown[]]
  >;
  return calls
    .map((c) => ({ text: String(c[0]), x: Number(c[1]) }))
    .filter((c) => /^(G\d+|M\d+|I\d+|[A-Z]{3})$/.test(c.text));
}

describe("drawAircraft Mach data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("spaces G / M / dest with measureText gaps and no fixed +20/+40 overlap", () => {
    const ctx = createMockContext();
    const ac = baseAircraft({ instructedMach: 0.78, groundSpeed: 270 });
    const labelX = ac.position.x + ac.label.x;
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);

    const gsText = "G27";
    const machText = "M78";
    const destText = "JTT";
    const gap = 8;
    const speedX = labelX + gsText.length * 8 + gap;
    const destX = speedX + machText.length * 8 + gap;

    expect(ctx.fillText).toHaveBeenCalledWith(
      gsText,
      labelX,
      expect.any(Number)
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      machText,
      speedX,
      expect.any(Number)
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      destText,
      destX,
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      machText,
      labelX + 20,
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      destText,
      labelX + 40,
      expect.any(Number)
    );

    const line = speedLineCalls(ctx).filter((c) =>
      ["G27", "M78", "JTT"].includes(c.text)
    );
    expect(line.map((c) => c.text)).toEqual(["G27", "M78", "JTT"]);
    expect(line[0]!.x).toBeLessThan(line[1]!.x);
    expect(line[1]!.x).toBeLessThan(line[2]!.x);
    expect(line[1]!.x - line[0]!.x).toBeGreaterThanOrEqual(
      gsText.length * 8 + gap
    );
  });

  it("keeps destination at labelX + 40 when neither Mach nor IAS is set", () => {
    const ctx = createMockContext();
    const ac = baseAircraft();
    const labelX = ac.position.x + ac.label.x;
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "JTT",
      labelX + 40,
      expect.any(Number)
    );
    expect(ctx.fillText).not.toHaveBeenCalledWith(
      expect.stringMatching(/^[MI]\d+$/),
      expect.any(Number),
      expect.any(Number)
    );
  });

  it("spaces IAS the same way as Mach", () => {
    const ctx = createMockContext();
    const ac = baseAircraft({ indicatedAirspeedKnots: 280, groundSpeed: 270 });
    const labelX = ac.position.x + ac.label.x;
    DrawAircraft.drawAircraft(ctx, ac, displayRange, center, dataBlock);
    const gap = 8;
    const speedX = labelX + "G27".length * 8 + gap;
    const destX = speedX + "I28".length * 8 + gap;
    expect(ctx.fillText).toHaveBeenCalledWith(
      "I28",
      speedX,
      expect.any(Number)
    );
    expect(ctx.fillText).toHaveBeenCalledWith("JTT", destX, expect.any(Number));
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
});
