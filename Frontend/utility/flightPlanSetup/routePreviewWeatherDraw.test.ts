import {
  WEATHER_CELL_FILL_ALPHA,
  WEATHER_INTENSITY_COLORS,
  drawWeatherCellDriftVector,
} from "@/utility/radar/layers/weatherLayer";
import { isWeatherCellDrifting } from "@/utility/radar/weatherDriftVector";
import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import { toCanvas } from "@/utility/flightPlanSetup/routePreviewGeometry";
import {
  SELECTED_WEATHER_CELL_LINE_WIDTH,
  SELECTED_WEATHER_CELL_OUTLINE,
  drawRoutePreviewWeatherCells,
} from "./routePreviewWeatherDraw";
import type { WeatherCell } from "@/utility/api/weather";

jest.mock("@/utility/flightPlanSetup/routePreviewGeometry", () => ({
  toCanvas: jest.fn((lat: number, lon: number) => ({
    x: lon * 10,
    y: lat * 10,
  })),
}));

jest.mock("@/utility/rangeRings/rangeRingsUtils", () => ({
  nmToCanvasRadiusPx: jest.fn((nm: number) => nm * 3),
}));

jest.mock("@/utility/radar/layers/weatherLayer", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/radar/layers/weatherLayer")
  >("@/utility/radar/layers/weatherLayer");
  return {
    ...actual,
    drawWeatherCellDriftVector: jest.fn(),
  };
});

jest.mock("@/utility/radar/weatherDriftVector", () => {
  const actual = jest.requireActual<
    typeof import("@/utility/radar/weatherDriftVector")
  >("@/utility/radar/weatherDriftVector");
  return {
    ...actual,
    isWeatherCellDrifting: jest.fn(actual.isWeatherCellDrifting),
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
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
  } as unknown as CanvasRenderingContext2D;
}

const center = { latitude: 35.5, longitude: 139.7 };
const range = 200;
const width = 640;
const height = 480;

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

describe("drawRoutePreviewWeatherCells", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (toCanvas as jest.Mock).mockImplementation((lat: number, lon: number) => ({
      x: lon * 10,
      y: lat * 10,
    }));
    (nmToCanvasRadiusPx as jest.Mock).mockImplementation(
      (nm: number) => nm * 3
    );
    (isWeatherCellDrifting as jest.Mock).mockImplementation(
      jest.requireActual<typeof import("@/utility/radar/weatherDriftVector")>(
        "@/utility/radar/weatherDriftVector"
      ).isWeatherCellDrifting
    );
  });

  it("draws nothing when cells are absent or empty", () => {
    const ctx = mockCtx();
    drawRoutePreviewWeatherCells(ctx, undefined, center, range, width, height);
    drawRoutePreviewWeatherCells(ctx, [], center, range, width, height);
    expect(ctx.save).not.toHaveBeenCalled();
    expect(ctx.arc).not.toHaveBeenCalled();
    expect(toCanvas).not.toHaveBeenCalled();
  });

  it("draws one arc per cell with intensity colour and scaled radius", () => {
    const ctx = mockCtx();
    const cells = [
      cell("LIGHT", { longitude: 139.1, radiusNm: 8 }),
      cell("MODERATE", { longitude: 139.2, radiusNm: 12 }),
      cell("HEAVY", { longitude: 139.3, radiusNm: 15 }),
    ];
    const fillStyles: string[] = [];
    (ctx.fill as jest.Mock).mockImplementation(() => {
      fillStyles.push(String(ctx.fillStyle));
    });

    drawRoutePreviewWeatherCells(ctx, cells, center, range, width, height);

    expect(ctx.arc).toHaveBeenCalledTimes(3);
    expect(ctx.arc).toHaveBeenNthCalledWith(1, 1391, 355, 24, 0, 2 * Math.PI);
    expect(ctx.arc).toHaveBeenNthCalledWith(2, 1392, 355, 36, 0, 2 * Math.PI);
    expect(ctx.arc).toHaveBeenNthCalledWith(3, 1393, 355, 45, 0, 2 * Math.PI);
    expect(fillStyles).toEqual([
      WEATHER_INTENSITY_COLORS.LIGHT,
      WEATHER_INTENSITY_COLORS.MODERATE,
      WEATHER_INTENSITY_COLORS.HEAVY,
    ]);
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(8, width, range);
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(12, width, range);
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(15, width, range);
  });

  it("fills at weather alpha then strokes at full opacity", () => {
    const alphasAtFill: number[] = [];
    const alphasAtStroke: number[] = [];
    const ctx = mockCtx();
    (ctx.fill as jest.Mock).mockImplementation(() => {
      alphasAtFill.push(ctx.globalAlpha);
    });
    (ctx.stroke as jest.Mock).mockImplementation(() => {
      alphasAtStroke.push(ctx.globalAlpha);
    });
    drawRoutePreviewWeatherCells(
      ctx,
      [cell("EXTREME")],
      center,
      range,
      width,
      height
    );
    expect(alphasAtFill).toEqual([WEATHER_CELL_FILL_ALPHA]);
    expect(alphasAtStroke).toEqual([1]);
  });

  it("draws a drift vector only for drifting cells", () => {
    const ctx = mockCtx();
    const drifting = cell("HEAVY", {
      driftSpeedKt: 30,
      driftHeadingDeg: 90,
      radiusNm: 10,
    });
    const stationary = cell("LIGHT", {
      longitude: 139.9,
      driftSpeedKt: 0,
      driftHeadingDeg: 90,
    });
    drawRoutePreviewWeatherCells(
      ctx,
      [drifting, stationary],
      center,
      range,
      width,
      height
    );
    expect(drawWeatherCellDriftVector).toHaveBeenCalledTimes(1);
    expect(drawWeatherCellDriftVector).toHaveBeenCalledWith(
      ctx,
      { width },
      drifting,
      1398,
      355,
      30,
      WEATHER_INTENSITY_COLORS.HEAVY,
      { range }
    );
  });

  it("skips cells with non-finite coordinates or radius", () => {
    const ctx = mockCtx();
    drawRoutePreviewWeatherCells(
      ctx,
      [
        cell("LIGHT", { latitude: Number.NaN }),
        cell("MODERATE", { longitude: Number.POSITIVE_INFINITY }),
        cell("HEAVY", { radiusNm: Number.NaN }),
        cell("EXTREME", { longitude: 140 }),
      ],
      center,
      range,
      width,
      height
    );
    expect(ctx.arc).toHaveBeenCalledTimes(1);
    expect(ctx.arc).toHaveBeenCalledWith(1400, 355, 30, 0, 2 * Math.PI);
  });

  it("projects through toCanvas with preview center and range", () => {
    const ctx = mockCtx();
    drawRoutePreviewWeatherCells(
      ctx,
      [cell("MODERATE", { latitude: 36, longitude: 140 })],
      center,
      range,
      width,
      height
    );
    expect(toCanvas).toHaveBeenCalledWith(
      36,
      140,
      center,
      range,
      width,
      height
    );
  });

  it("strokes the selected cell with a thicker white outline", () => {
    const ctx = mockCtx();
    const strokeStyles: string[] = [];
    const lineWidths: number[] = [];
    (ctx.stroke as jest.Mock).mockImplementation(() => {
      strokeStyles.push(String(ctx.strokeStyle));
      lineWidths.push(Number(ctx.lineWidth));
    });
    drawRoutePreviewWeatherCells(
      ctx,
      [
        cell("LIGHT", { longitude: 139.1 }),
        cell("HEAVY", { longitude: 139.2 }),
      ],
      center,
      range,
      width,
      height,
      1
    );
    expect(strokeStyles).toEqual([
      WEATHER_INTENSITY_COLORS.LIGHT,
      SELECTED_WEATHER_CELL_OUTLINE,
    ]);
    expect(lineWidths).toEqual([1, SELECTED_WEATHER_CELL_LINE_WIDTH]);
  });
});
