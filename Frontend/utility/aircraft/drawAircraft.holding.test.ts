import { DrawAircraft } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import type { HoldingPatternDto } from "./holdingPattern";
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

function sampleHolding(
  overrides: Partial<HoldingPatternDto> = {}
): HoldingPatternDto {
  return {
    fixName: "ABENO",
    fixLatitude: 35.6,
    fixLongitude: 139.75,
    inboundCourseDeg: 90,
    turnDirection: "RIGHT",
    outboundLegNm: 4,
    turnRateDegPerSec: 3,
    turnRadiusNm: 1.5,
    pattern: [
      { latitude: 35.6, longitude: 139.75 },
      { latitude: 35.61, longitude: 139.75 },
      { latitude: 35.61, longitude: 139.76 },
      { latitude: 35.6, longitude: 139.76 },
      { latitude: 35.6, longitude: 139.75 },
    ],
    entryProcedure: "DIRECT",
    ...overrides,
  };
}

function holdingAircraft(
  holding: HoldingPatternDto | null,
  navigationMode: string = "HOLDING"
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
    navigationMode,
    null,
    false,
    false,
    false,
    null,
    holding,
    null,
    null,
    false,
    null,
    "NONE",
    false
  );
}

describe("drawAircraft holding data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it("draws HLD DIR EFC 1430 in amber when holding with DIRECT and efcTime", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(
        sampleHolding({ entryProcedure: "DIRECT", efcTime: "1430" })
      ),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD DIR EFC 1430",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });

  it("draws HLD EFC 1430 when entryProcedure is absent", () => {
    const { ctx, fillTextCalls } = createMockContext();
    const holding = sampleHolding({ efcTime: "1430" });
    delete holding.entryProcedure;
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(holding),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD EFC 1430",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });

  it("draws HLD DIR EFC 1430 EAT 1445 when both times are present", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(
        sampleHolding({
          entryProcedure: "DIRECT",
          efcTime: "1430",
          eatTime: "1445",
        })
      ),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD DIR EFC 1430 EAT 1445",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });

  it("draws HLD DIR EAT 1445 when only eatTime is present", () => {
    const { ctx, fillTextCalls } = createMockContext();
    const holding = sampleHolding({
      entryProcedure: "DIRECT",
      eatTime: "1445",
    });
    delete holding.efcTime;
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(holding),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD DIR EAT 1445",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });

  it("draws HLD EAT 1445 when entryProcedure and efcTime are absent", () => {
    const { ctx, fillTextCalls } = createMockContext();
    const holding = sampleHolding({ eatTime: "1445" });
    delete holding.entryProcedure;
    delete holding.efcTime;
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(holding),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD EAT 1445",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });

  it("draws HLD DIR when efcTime and eatTime are absent", () => {
    const { ctx, fillTextCalls } = createMockContext();
    const holding = sampleHolding({ entryProcedure: "DIRECT" });
    delete holding.efcTime;
    delete holding.eatTime;
    DrawAircraft.drawAircraft(
      ctx,
      holdingAircraft(holding),
      displayRange,
      center,
      dataBlock
    );

    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD DIR",
          fillStyle: "#f59e0b",
        }),
      ])
    );
    const joined = fillTextCalls.map((call) => call.text).join(" ");
    expect(joined).not.toContain("EFC");
    expect(joined).not.toContain("EAT");
  });

  it("keeps labelHitBottomOffsetPx unchanged when efcTime and eatTime are present", () => {
    const withoutTimes = DrawAircraft.labelHitBottomOffsetPx(
      holdingAircraft(sampleHolding({ entryProcedure: "DIRECT" })),
      dataBlock,
      false,
      []
    );
    const withEfc = DrawAircraft.labelHitBottomOffsetPx(
      holdingAircraft(
        sampleHolding({ entryProcedure: "DIRECT", efcTime: "1430" })
      ),
      dataBlock,
      false,
      []
    );
    const withBoth = DrawAircraft.labelHitBottomOffsetPx(
      holdingAircraft(
        sampleHolding({
          entryProcedure: "DIRECT",
          efcTime: "1430",
          eatTime: "1445",
        })
      ),
      dataBlock,
      false,
      []
    );
    expect(withEfc).toBe(withoutTimes);
    expect(withBoth).toBe(withoutTimes);
  });

  it("draws HLD when HOLDING with null holding without throwing", () => {
    const { ctx, fillTextCalls } = createMockContext();
    expect(() =>
      DrawAircraft.drawAircraft(
        ctx,
        holdingAircraft(null),
        displayRange,
        center,
        dataBlock
      )
    ).not.toThrow();
    expect(fillTextCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          text: "HLD",
          fillStyle: "#f59e0b",
        }),
      ])
    );
  });
});
