import { DrawAircraft, AIRCRAFT_SYMBOL_RADIUS_PX } from "./drawAircraft";
import { Aircraft } from "./aircraftClass";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import { GLOBAL_SETTINGS } from "../globals/settings";
import type { MsawAlertDto } from "./msawAlert";
import type { WeatherAlertDto } from "./weatherAlert";
import { WEATHER_ALERT_COLORS } from "./weatherAlert";

type CapturedFillText = { text: string; fillStyle: string; y: number };
type CapturedStrokeArc = {
  radius: number;
  endAngle: number;
  strokeStyle: string;
  lineWidth: number;
};

function createMockContext(): {
  ctx: CanvasRenderingContext2D;
  fillTextCalls: CapturedFillText[];
  strokeArcs: CapturedStrokeArc[];
} {
  const fillTextCalls: CapturedFillText[] = [];
  const strokeArcs: CapturedStrokeArc[] = [];
  let pendingArc: { radius: number; endAngle: number } | null = null;
  const ctx = {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(() => {
      pendingArc = null;
    }),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    stroke: jest.fn(function (this: {
      strokeStyle: string;
      lineWidth: number;
    }) {
      if (pendingArc != null) {
        strokeArcs.push({
          radius: pendingArc.radius,
          endAngle: pendingArc.endAngle,
          strokeStyle: String(this.strokeStyle),
          lineWidth: Number(this.lineWidth),
        });
      }
    }),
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
    arc: jest.fn(
      (
        _x: number,
        _y: number,
        radius: number,
        _startAngle: number,
        endAngle: number
      ) => {
        pendingArc = {
          radius: Number(radius),
          endAngle: Number(endAngle),
        };
      }
    ),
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
    strokeArcs,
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
    weatherAlert?: WeatherAlertDto | null;
    msawAlert?: MsawAlertDto | null;
    squawk?: string | null;
    riskLevel?: number;
    unreachableAltitudeConstraints?: string[] | null;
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
    overrides.riskLevel ?? 0,
    "HEADING",
    null,
    false,
    false,
    false,
    overrides.msawAlert ?? null,
    null,
    null,
    overrides.unreachableAltitudeConstraints ?? null,
    false,
    null,
    "NONE",
    false,
    overrides.weatherAlert ?? null
  );
}

describe("drawAircraft weather alert data block", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  it.each([
    ["MODERATE", "INSIDE", "WX", WEATHER_ALERT_COLORS.MODERATE],
    ["HEAVY", "INSIDE", "WX", WEATHER_ALERT_COLORS.HEAVY],
    ["EXTREME", "INSIDE", "WX", WEATHER_ALERT_COLORS.EXTREME],
    ["MODERATE", "PREDICTED", "WX?", WEATHER_ALERT_COLORS.MODERATE],
    ["HEAVY", "PREDICTED", "WX?", WEATHER_ALERT_COLORS.HEAVY],
    ["EXTREME", "PREDICTED", "WX?", WEATHER_ALERT_COLORS.EXTREME],
  ] as const)(
    "draws %s %s as %s in intensity colour",
    (intensity, trigger, label, color) => {
      const { ctx, fillTextCalls } = createMockContext();
      DrawAircraft.drawAircraft(
        ctx,
        baseAircraft({ weatherAlert: { intensity, trigger } }),
        displayRange,
        center,
        dataBlock
      );

      expect(fillTextCalls).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            text: label,
            fillStyle: color,
          }),
        ])
      );
    }
  );

  it("omits WX rows when weatherAlert is null", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({ weatherAlert: null }),
      displayRange,
      center,
      dataBlock
    );

    const texts = fillTextCalls.map((call) => call.text);
    expect(texts).not.toContain("WX");
    expect(texts).not.toContain("WX?");
  });

  it("places WX after MSA and before UNABLE ALT", () => {
    const { ctx, fillTextCalls } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        msawAlert: { type: "MSA", msaFt: 2500, trigger: "CURRENT" },
        unreachableAltitudeConstraints: ["SPENS"],
      }),
      displayRange,
      center,
      dataBlock
    );

    const msa = fillTextCalls.find((call) => call.text === "MSA");
    const wx = fillTextCalls.find((call) => call.text === "WX");
    const unable = fillTextCalls.find((call) => call.text === "UNABLE ALT");
    expect(msa).toBeDefined();
    expect(wx).toBeDefined();
    expect(unable).toBeDefined();
    expect(msa?.y).toBeLessThan(wx?.y ?? Number.NEGATIVE_INFINITY);
    expect(wx?.y).toBeLessThan(unable?.y ?? Number.NEGATIVE_INFINITY);
    expect((wx?.y ?? 0) - (msa?.y ?? 0)).toBe(15);
    expect((unable?.y ?? 0) - (wx?.y ?? 0)).toBe(15);
  });

  it("grows labelHitBottomOffsetPx with the weather alert row", () => {
    const without = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({ weatherAlert: null }),
      dataBlock,
      false,
      []
    );
    const withWx = DrawAircraft.labelHitBottomOffsetPx(
      baseAircraft({
        weatherAlert: { intensity: "MODERATE", trigger: "INSIDE" },
      }),
      dataBlock,
      false,
      []
    );
    expect(withWx - without).toBe(15);
  });
});

describe("drawAircraft weather alert ring priority", () => {
  beforeEach(() => {
    GLOBAL_SETTINGS.canvasWidth = 1000;
    GLOBAL_SETTINGS.canvasHeight = 1000;
  });

  const weatherRing = {
    radius: AIRCRAFT_SYMBOL_RADIUS_PX + 5,
    endAngle: 2 * Math.PI,
    strokeStyle: WEATHER_ALERT_COLORS.HEAVY,
    lineWidth: 2,
  };

  function ringStrokeArcs(
    aircraft: Aircraft,
    options: { nowMs?: number; squawkHighlight?: string | null } = {}
  ): CapturedStrokeArc[] {
    const { ctx, strokeArcs } = createMockContext();
    DrawAircraft.drawAircraft(
      ctx,
      aircraft,
      displayRange,
      center,
      dataBlock,
      false,
      1,
      options.nowMs ?? 0,
      options.squawkHighlight ?? null
    );
    return strokeArcs.filter((arc) => arc.radius > AIRCRAFT_SYMBOL_RADIUS_PX);
  }

  it("draws the weather ring when no higher-priority ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
      })
    );
    expect(arcs).toEqual([weatherRing]);
  });

  it("suppresses the weather ring when risk >= 70 flash ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        riskLevel: 80,
      }),
      { nowMs: 0 }
    );
    expect(arcs).toEqual([
      {
        radius: AIRCRAFT_SYMBOL_RADIUS_PX + 6,
        endAngle: 2 * Math.PI,
        strokeStyle: "rgba(207, 34, 34, 0.9)",
        lineWidth: 3,
      },
    ]);
    expect(arcs).not.toContainEqual(weatherRing);
  });

  it("suppresses the weather ring when emergency squawk ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        squawk: "7700",
      })
    );
    expect(arcs).toHaveLength(1);
    expect(arcs[0]?.radius).toBe(AIRCRAFT_SYMBOL_RADIUS_PX + 5);
    expect(arcs[0]?.endAngle).toBe(2 * Math.PI);
    expect(arcs[0]?.lineWidth).toBe(3);
    expect(arcs[0]?.strokeStyle).toBe("#cf2222f2");
    expect(arcs).not.toContainEqual(weatherRing);
  });

  it("suppresses the weather ring when MSAW ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        msawAlert: { type: "MSA", msaFt: 2500, trigger: "CURRENT" },
      })
    );
    expect(arcs).toEqual([
      {
        radius: AIRCRAFT_SYMBOL_RADIUS_PX + 5,
        endAngle: 2 * Math.PI,
        strokeStyle: "#f59e0bf2",
        lineWidth: 2,
      },
    ]);
    expect(arcs).not.toContainEqual(weatherRing);
  });

  it("suppresses the weather ring when risk >= 30 ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        riskLevel: 40,
      })
    );
    expect(arcs).toEqual([
      {
        radius: AIRCRAFT_SYMBOL_RADIUS_PX + 4,
        endAngle: 2 * Math.PI,
        strokeStyle: "rgba(158, 106, 3, 0.95)",
        lineWidth: 2,
      },
    ]);
    expect(arcs).not.toContainEqual(weatherRing);
  });

  it("suppresses the weather ring when squawk highlight ring applies", () => {
    const arcs = ringStrokeArcs(
      baseAircraft({
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
        squawk: "1234",
      }),
      { squawkHighlight: "1234" }
    );
    expect(arcs).toEqual([
      {
        radius: AIRCRAFT_SYMBOL_RADIUS_PX + 4,
        endAngle: 2 * Math.PI,
        strokeStyle: "rgba(56, 189, 248, 0.95)",
        lineWidth: 2,
      },
    ]);
    expect(arcs).not.toContainEqual(weatherRing);
  });
});
