import { DrawAircraft } from "./drawAircraft";
import { Aircraft, type EmergencyStatus } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";
import type { MsawAlertDto } from "./msawAlert";

type CapturedFillText = { text: string; fillStyle: string };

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
    fillText: jest.fn(function (this: { fillStyle: string }, text: string) {
      fillTextCalls.push({ text: String(text), fillStyle: this.fillStyle });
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
};

function baseAircraft(
  overrides: {
    emergency?: EmergencyStatus;
    squawk?: string | null;
    msawAlert?: MsawAlertDto | null;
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
    overrides.squawk ?? null,
    "14:30",
    50,
    50,
    0,
    "HEADING",
    null,
    false,
    false,
    false,
    overrides.msawAlert ?? null,
    null,
    null,
    null,
    false,
    null,
    overrides.emergency ?? "NONE"
  );
}

describe("drawAircraft emergency flag data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("draws MAYDAY in magenta before other status rows", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ emergency: "MAYDAY" }),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toContainEqual({
      text: "MAYDAY",
      fillStyle: "#ec4899",
    });
  });

  it("draws PAN PAN in violet", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ emergency: "PAN_PAN" }),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toContainEqual({
      text: "PAN PAN",
      fillStyle: "#c084fc",
    });
  });

  it("omits emergency flag text when NONE", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ emergency: "NONE" }),
      displayRange,
      center,
      dataBlock
    );

    const texts = fillTextCalls.map((call) => call.text);
    expect(texts).not.toContain("MAYDAY");
    expect(texts).not.toContain("PAN PAN");
  });

  it("grows labelHitBottomOffsetPx with the emergency flag row", () => {
    const without = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ emergency: "NONE" }),
      dataBlock,
      false,
      []
    );
    const withMayday = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ emergency: "MAYDAY" }),
      dataBlock,
      false,
      []
    );
    expect(withMayday - without).toBe(15);
  });

  it("coexists with emergency squawk EMRG and MSAW MSA rows", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({
        emergency: "MAYDAY",
        squawk: "7700",
        msawAlert: { type: "MSA", msaFt: 2500, trigger: "CURRENT" },
      }),
      displayRange,
      center,
      dataBlock
    );

    const texts = fillTextCalls.map((call) => call.text);
    const maydayIndex = texts.indexOf("MAYDAY");
    const emrgIndex = texts.indexOf("EMRG");
    const msaIndex = texts.indexOf("MSA");
    expect(maydayIndex).toBeGreaterThanOrEqual(0);
    expect(emrgIndex).toBeGreaterThan(maydayIndex);
    expect(msaIndex).toBeGreaterThan(emrgIndex);
    expect(fillTextCalls[maydayIndex]?.fillStyle).toBe("#ec4899");
    expect(fillTextCalls[emrgIndex]?.fillStyle).toBe("#cf2222");
    expect(fillTextCalls[msaIndex]?.fillStyle).toBe("#f59e0b");

    const hit = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({
        emergency: "MAYDAY",
        squawk: "7700",
        msawAlert: { type: "MSA", msaFt: 2500, trigger: "CURRENT" },
      }),
      dataBlock,
      false,
      []
    );
    const baseHit = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ emergency: "NONE" }),
      dataBlock,
      false,
      []
    );
    expect(hit - baseHit).toBe(45);
  });
});
