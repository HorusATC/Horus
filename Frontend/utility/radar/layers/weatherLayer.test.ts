import {
  WEATHER_CELL_FILL_ALPHA,
  WEATHER_INTENSITY_COLORS,
  drawWeatherCells,
  drawWeatherLayer,
  weatherCellFillStyle,
} from "./weatherLayer";
import CoordinateManager from "@/utility/coordinateManager/CoordinateManager";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import type { WeatherCell } from "@/utility/api/weather";
import type { RadarDrawContext } from "../drawContext";
import {
  WEATHER_DRIFT_FORECAST_ALPHA,
  WEATHER_DRIFT_FORECAST_DASH,
  WEATHER_DRIFT_SHAFT_LINE_WIDTH,
  WEATHER_DRIFT_TAG_FONT,
  WEATHER_DRIFT_TAG_OFFSET_X,
  WEATHER_DRIFT_VECTOR_ALPHA,
  formatWeatherDriftTag,
  isWeatherCellDrifting,
  weatherDriftArrowWingTips,
  weatherDriftDisplacementNm,
  weatherDriftForecastEndPoint,
} from "@/utility/radar/weatherDriftVector";

jest.mock("@/utility/coordinateManager/CoordinateManager", () => ({
  __esModule: true,
  default: {
    calculateCanvasCoordinates: jest.fn(
      (geo: { latitude: number; longitude: number }) => ({
        x: geo.longitude * 10,
        y: geo.latitude * 10,
      })
    ),
  },
}));

jest.mock("@/utility/rangeRings/rangeRingsUtils", () => ({
  nmToCanvasRadiusPx: jest.fn((nm: number) => nm * 2),
}));

jest.mock("@/utility/radar/weatherDriftVector", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/radar/weatherDriftVector")
  >("@/utility/radar/weatherDriftVector");
  return {
    ...actual,
    isWeatherCellDrifting: jest.fn(actual.isWeatherCellDrifting),
    weatherDriftDisplacementNm: jest.fn(actual.weatherDriftDisplacementNm),
    weatherDriftForecastEndPoint: jest.fn(actual.weatherDriftForecastEndPoint),
    weatherDriftArrowWingTips: jest.fn(actual.weatherDriftArrowWingTips),
    formatWeatherDriftTag: jest.fn(actual.formatWeatherDriftTag),
  };
});

function mockCtx() {
  return {
    save: jest.fn(),
    restore: jest.fn(),
    beginPath: jest.fn(),
    arc: jest.fn(),
    fill: jest.fn(),
    stroke: jest.fn(),
    moveTo: jest.fn(),
    lineTo: jest.fn(),
    setLineDash: jest.fn(),
    fillText: jest.fn(),
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    font: "",
  } as unknown as CanvasRenderingContext2D;
}

const center = { latitude: 35.5, longitude: 139.7 };
const displayRange = { range: 400 };

function cell(
  intensity: WeatherCell["intensity"],
  overrides: Partial<WeatherCell> = {}
): WeatherCell {
  return {
    latitude: 35.5,
    longitude: 139.8,
    radiusNm: 10,
    intensity,
    ...overrides,
  };
}

describe("weatherCellFillStyle", () => {
  it.each([
    ["LIGHT", "#2ea043"],
    ["MODERATE", "#d29922"],
    ["HEAVY", "#f85149"],
    ["EXTREME", "#bc8cff"],
  ] as const)("maps %s to %s", (intensity, color) => {
    expect(weatherCellFillStyle(intensity)).toBe(color);
    expect(WEATHER_INTENSITY_COLORS[intensity]).toBe(color);
  });
});

describe("drawWeatherCells", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (
      CoordinateManager.calculateCanvasCoordinates as jest.Mock
    ).mockImplementation((geo: { latitude: number; longitude: number }) => ({
      x: geo.longitude * 10,
      y: geo.latitude * 10,
    }));
    (nmToCanvasRadiusPx as jest.Mock).mockImplementation(
      (nm: number) => nm * 2
    );
  });

  it("draws nothing when disabled", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("LIGHT")],
      center,
      displayRange,
      false
    );
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.beginPath).not.toHaveBeenCalled();
  });

  it("draws nothing when the cell list is empty", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [],
      center,
      displayRange,
      true
    );
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.beginPath).not.toHaveBeenCalled();
  });

  it("projects radius with canvas width and display range", () => {
    const ctx = mockCtx();
    const canvas = { width: 1200 } as HTMLCanvasElement;
    drawWeatherCells(
      ctx,
      canvas,
      [cell("HEAVY", { radiusNm: 15 })],
      center,
      displayRange,
      true
    );
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(15, 1200, 400);
    expect(ctx.arc).toHaveBeenCalledWith(1398, 355, 30, 0, 2 * Math.PI);
  });

  it("uses intensity colour for fill and stroke at fill alpha", () => {
    const alphasAtFill: number[] = [];
    const alphasAtStroke: number[] = [];
    const ctx = mockCtx();
    (ctx.fill as jest.Mock).mockImplementation(() => {
      alphasAtFill.push(ctx.globalAlpha);
    });
    (ctx.stroke as jest.Mock).mockImplementation(() => {
      alphasAtStroke.push(ctx.globalAlpha);
    });
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("EXTREME")],
      center,
      displayRange,
      true
    );
    expect(alphasAtFill).toEqual([WEATHER_CELL_FILL_ALPHA]);
    expect(alphasAtStroke).toEqual([1]);
    expect(ctx.fillStyle).toBe("#bc8cff");
    expect(ctx.strokeStyle).toBe("#bc8cff");
  });

  it("colours each intensity distinctly", () => {
    const fillStyles: string[] = [];
    const ctx = mockCtx();
    (ctx.fill as jest.Mock).mockImplementation(() => {
      fillStyles.push(String(ctx.fillStyle));
    });
    const cells = [
      cell("LIGHT", { longitude: 139.1 }),
      cell("MODERATE", { longitude: 139.2 }),
      cell("HEAVY", { longitude: 139.3 }),
      cell("EXTREME", { longitude: 139.4 }),
    ];
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      cells,
      center,
      displayRange,
      true
    );
    expect(fillStyles).toEqual(["#2ea043", "#d29922", "#f85149", "#bc8cff"]);
  });

  it("wraps drawing in save and restore", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("LIGHT")],
      center,
      displayRange,
      true
    );
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
    const saveOrder = (ctx.save as jest.Mock).mock.invocationCallOrder[0];
    const restoreOrder = (ctx.restore as jest.Mock).mock.invocationCallOrder[0];
    expect(saveOrder).toBeLessThan(restoreOrder!);
  });

  it("projects each cell through CoordinateManager", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("MODERATE", { latitude: 36, longitude: 140 })],
      center,
      displayRange,
      true
    );
    expect(CoordinateManager.calculateCanvasCoordinates).toHaveBeenCalledWith(
      { latitude: 36, longitude: 140 },
      center,
      displayRange
    );
  });

  it("does not call drift helpers for stationary cells", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [
        cell("LIGHT"),
        cell("MODERATE", { driftSpeedKt: 0, driftHeadingDeg: 90 }),
        cell("HEAVY", { driftSpeedKt: null, driftHeadingDeg: null }),
      ],
      center,
      displayRange,
      true
    );
    expect(isWeatherCellDrifting).toHaveBeenCalled();
    expect(weatherDriftDisplacementNm).not.toHaveBeenCalled();
    expect(weatherDriftForecastEndPoint).not.toHaveBeenCalled();
    expect(ctx.setLineDash).not.toHaveBeenCalled();
    expect(ctx.moveTo).not.toHaveBeenCalled();
    expect(ctx.fillText).not.toHaveBeenCalled();
    expect(ctx.arc).toHaveBeenCalledTimes(3);
  });
});

describe("drawWeatherCells drifting path", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (
      CoordinateManager.calculateCanvasCoordinates as jest.Mock
    ).mockImplementation((geo: { latitude: number; longitude: number }) => ({
      x: geo.longitude * 10,
      y: geo.latitude * 10,
    }));
    (nmToCanvasRadiusPx as jest.Mock).mockImplementation(
      (nm: number) => nm * 2
    );
  });

  it("draws forecast circle shaft arrowhead and tag for a drifting cell", () => {
    const actual = jest.requireActual<
      typeof import("@/utility/radar/weatherDriftVector")
    >("@/utility/radar/weatherDriftVector");
    const ctx = mockCtx();
    const canvas = { width: 800 } as HTMLCanvasElement;
    const drifting = cell("HEAVY", {
      driftSpeedKt: 60,
      driftHeadingDeg: 90,
      radiusNm: 10,
    });
    const x = 1398;
    const y = 355;
    const radiusPx = 20;
    const displacementNm = actual.weatherDriftDisplacementNm(60);
    const lengthPx = displacementNm * 2;
    const { endX, endY } = actual.weatherDriftForecastEndPoint(
      x,
      y,
      lengthPx,
      90
    );
    const wings = actual.weatherDriftArrowWingTips(endX, endY, 90, lengthPx);

    const alphasAtStroke: number[] = [];
    (ctx.stroke as jest.Mock).mockImplementation(() => {
      alphasAtStroke.push(ctx.globalAlpha);
    });

    drawWeatherCells(ctx, canvas, [drifting], center, displayRange, true);

    expect(isWeatherCellDrifting).toHaveBeenCalledWith(drifting);
    expect(weatherDriftDisplacementNm).toHaveBeenCalledWith(60);
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(displacementNm, 800, 400);
    expect(weatherDriftForecastEndPoint).toHaveBeenCalledWith(
      x,
      y,
      lengthPx,
      90
    );

    expect(ctx.setLineDash).toHaveBeenNthCalledWith(1, [
      ...WEATHER_DRIFT_FORECAST_DASH,
    ]);
    expect(ctx.arc).toHaveBeenCalledWith(endX, endY, radiusPx, 0, 2 * Math.PI);
    expect(alphasAtStroke).toContain(WEATHER_DRIFT_FORECAST_ALPHA);
    expect(ctx.setLineDash).toHaveBeenNthCalledWith(2, []);

    expect(ctx.moveTo).toHaveBeenCalledWith(x, y);
    expect(ctx.lineTo).toHaveBeenCalledWith(endX, endY);
    expect(alphasAtStroke).toContain(WEATHER_DRIFT_VECTOR_ALPHA);
    expect(ctx.lineWidth).toBe(1);

    expect(weatherDriftArrowWingTips).toHaveBeenCalledWith(
      endX,
      endY,
      90,
      lengthPx
    );
    expect(wings).not.toBeNull();
    expect(ctx.moveTo).toHaveBeenCalledWith(endX, endY);
    expect(ctx.lineTo).toHaveBeenCalledWith(wings![0].x, wings![0].y);
    expect(ctx.lineTo).toHaveBeenCalledWith(wings![1].x, wings![1].y);

    expect(formatWeatherDriftTag).toHaveBeenCalledWith(90, 60);
    expect(ctx.font).toBe(WEATHER_DRIFT_TAG_FONT);
    expect(ctx.fillText).toHaveBeenCalledWith(
      "090/60",
      endX + WEATHER_DRIFT_TAG_OFFSET_X,
      endY
    );
    expect(ctx.fillStyle).toBe("#f85149");
    expect(ctx.strokeStyle).toBe("#f85149");
  });

  it("skips the arrowhead when the forecast length is below the threshold", () => {
    const ctx = mockCtx();
    (nmToCanvasRadiusPx as jest.Mock).mockImplementation((nm: number) =>
      nm === 10 ? 20 : 2
    );
    const drifting = cell("LIGHT", {
      driftSpeedKt: 12,
      driftHeadingDeg: 45,
    });
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [drifting],
      center,
      displayRange,
      true
    );
    expect(weatherDriftArrowWingTips).toHaveBeenCalled();
    expect(weatherDriftArrowWingTips).toHaveReturnedWith(null);
    expect(ctx.moveTo).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalled();
  });

  it("still respects the altitude band for drifting cells", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [
        cell("HEAVY", {
          driftSpeedKt: 40,
          driftHeadingDeg: 180,
          baseAltitudeFt: 20000,
          topAltitudeFt: 40000,
        }),
      ],
      center,
      displayRange,
      true,
      "SFC_10000"
    );
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(weatherDriftDisplacementNm).not.toHaveBeenCalled();
  });

  it("draws a stationary cell without vectors beside a drifting cell", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [
        cell("LIGHT", { longitude: 139.1 }),
        cell("MODERATE", {
          longitude: 139.2,
          driftSpeedKt: 30,
          driftHeadingDeg: 270,
        }),
      ],
      center,
      displayRange,
      true
    );
    expect(ctx.arc).toHaveBeenCalledTimes(3);
    expect(ctx.fillText).toHaveBeenCalledTimes(1);
    expect(formatWeatherDriftTag).toHaveBeenCalledWith(270, 30);
  });

  it("uses the shaft line width while stroking the vector", () => {
    const ctx = mockCtx();
    const widthsAtStroke: number[] = [];
    (ctx.stroke as jest.Mock).mockImplementation(() => {
      widthsAtStroke.push(ctx.lineWidth);
    });
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("EXTREME", { driftSpeedKt: 60, driftHeadingDeg: 0 })],
      center,
      displayRange,
      true
    );
    expect(widthsAtStroke).toContain(WEATHER_DRIFT_SHAFT_LINE_WIDTH);
    expect(ctx.lineWidth).toBe(1);
  });
});

describe("drawWeatherLayer", () => {
  it("forwards snapshot fields into drawWeatherCells", () => {
    const ctx = mockCtx();
    const canvas = { width: 900 } as HTMLCanvasElement;
    const cells = [cell("LIGHT")];
    drawWeatherLayer({
      ctx,
      canvas,
      snapshot: {
        weatherCells: cells,
        weatherDisplayEnabled: true,
        weatherAltitudeBand: "ALL",
        centerCoordinate: center,
        displayRange,
      },
    } as unknown as RadarDrawContext);
    expect(ctx.save).toHaveBeenCalled();
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(10, 900, 400);
  });

  it("draws nothing when the snapshot toggle is off", () => {
    const ctx = mockCtx();
    drawWeatherLayer({
      ctx,
      canvas: { width: 900 } as HTMLCanvasElement,
      snapshot: {
        weatherCells: [cell("HEAVY")],
        weatherDisplayEnabled: false,
        weatherAltitudeBand: "ALL",
        centerCoordinate: center,
        displayRange,
      },
    } as unknown as RadarDrawContext);
    expect(ctx.save).not.toHaveBeenCalled();
  });

  it("forwards the snapshot altitude band into drawWeatherCells", () => {
    const ctx = mockCtx();
    drawWeatherLayer({
      ctx,
      canvas: { width: 900 } as HTMLCanvasElement,
      snapshot: {
        weatherCells: [
          cell("HEAVY", { baseAltitudeFt: 20000, topAltitudeFt: 40000 }),
          cell("LIGHT"),
        ],
        weatherDisplayEnabled: true,
        weatherAltitudeBand: "SFC_10000",
        centerCoordinate: center,
        displayRange,
      },
    } as unknown as RadarDrawContext);
    expect(ctx.arc).toHaveBeenCalledTimes(1);
  });
});

describe("drawWeatherCells altitude band filter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (
      CoordinateManager.calculateCanvasCoordinates as jest.Mock
    ).mockImplementation((geo: { latitude: number; longitude: number }) => ({
      x: geo.longitude * 10,
      y: geo.latitude * 10,
    }));
    (nmToCanvasRadiusPx as jest.Mock).mockImplementation(
      (nm: number) => nm * 2
    );
  });

  it("draws every cell when the band is ALL", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [
        cell("HEAVY", { baseAltitudeFt: 20000, topAltitudeFt: 40000 }),
        cell("LIGHT"),
      ],
      center,
      displayRange,
      true,
      "ALL"
    );
    expect(ctx.arc).toHaveBeenCalledTimes(2);
  });

  it("skips cells outside the selected band", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [
        cell("HEAVY", {
          longitude: 139.1,
          baseAltitudeFt: 20000,
          topAltitudeFt: 40000,
        }),
        cell("MODERATE", {
          longitude: 139.2,
          baseAltitudeFt: 28000,
          topAltitudeFt: 45000,
        }),
        cell("LIGHT", { longitude: 139.3 }),
      ],
      center,
      displayRange,
      true,
      "SFC_10000"
    );
    expect(ctx.arc).toHaveBeenCalledTimes(1);
    expect(CoordinateManager.calculateCanvasCoordinates).toHaveBeenCalledWith(
      { latitude: 35.5, longitude: 139.3 },
      center,
      displayRange
    );
  });

  it("still hides everything when the toggle is off", () => {
    const ctx = mockCtx();
    drawWeatherCells(
      ctx,
      { width: 800 } as HTMLCanvasElement,
      [cell("LIGHT")],
      center,
      displayRange,
      false,
      "SFC_10000"
    );
    expect(ctx.save).not.toHaveBeenCalled();
  });
});
