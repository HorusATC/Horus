import { nmToCanvasRadiusPx } from "@/utility/rangeRings/rangeRingsUtils";
import {
  previewCanvasToGeo,
  toCanvas,
} from "@/utility/flightPlanSetup/routePreviewGeometry";
import {
  WEATHER_CELL_COORD_DECIMALS,
  canvasPointToWeatherCellCenter,
  isPointerInsideWeatherCellCircle,
  roundWeatherCellCoordinate,
} from "./weatherCellPlacement";

jest.mock("@/utility/flightPlanSetup/routePreviewGeometry", () => ({
  previewCanvasToGeo: jest.fn(),
  toCanvas: jest.fn(),
}));

jest.mock("@/utility/rangeRings/rangeRingsUtils", () => ({
  nmToCanvasRadiusPx: jest.fn(),
}));

const center = { latitude: 35.5, longitude: 139.7 };
const range = 200;
const dispW = 640;
const dispH = 480;

describe("roundWeatherCellCoordinate", () => {
  it("rounds to four decimal places at midpoints", () => {
    expect(roundWeatherCellCoordinate(35.12345)).toBe(35.1235);
    expect(roundWeatherCellCoordinate(35.12344)).toBe(35.1234);
    expect(roundWeatherCellCoordinate(-139.12345)).toBe(-139.1234);
    expect(roundWeatherCellCoordinate(-1.00006)).toBe(-1.0001);
  });

  it("keeps values that already have four or fewer decimals", () => {
    expect(roundWeatherCellCoordinate(35.5)).toBe(35.5);
    expect(roundWeatherCellCoordinate(0)).toBe(0);
    expect(roundWeatherCellCoordinate(1)).toBe(1);
    expect(roundWeatherCellCoordinate(35.1234)).toBe(35.1234);
  });

  it("exposes four as the coordinate decimal count", () => {
    expect(WEATHER_CELL_COORD_DECIMALS).toBe(4);
  });
});

describe("canvasPointToWeatherCellCenter", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("projects canvas to geo then rounds both axes", () => {
    (previewCanvasToGeo as jest.Mock).mockReturnValue({
      latitude: 35.123456,
      longitude: 139.7654321,
    });
    expect(
      canvasPointToWeatherCellCenter(10, 20, center, range, dispW, dispH)
    ).toEqual({ latitude: 35.1235, longitude: 139.7654 });
    expect(previewCanvasToGeo).toHaveBeenCalledWith(
      10,
      20,
      center,
      range,
      dispW,
      dispH
    );
  });

  it("rounds single-digit and negative projections", () => {
    (previewCanvasToGeo as jest.Mock).mockReturnValue({
      latitude: 1.00006,
      longitude: -1.00006,
    });
    expect(
      canvasPointToWeatherCellCenter(0, 0, center, range, dispW, dispH)
    ).toEqual({ latitude: 1.0001, longitude: -1.0001 });
  });
});

describe("isPointerInsideWeatherCellCircle", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (toCanvas as jest.Mock).mockReturnValue({ x: 100, y: 200 });
    (nmToCanvasRadiusPx as jest.Mock).mockReturnValue(50);
  });

  it("returns true on the circle boundary and inside", () => {
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        200,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(true);
    expect(
      isPointerInsideWeatherCellCircle(
        150,
        200,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(true);
  });

  it("returns false just outside the circle", () => {
    expect(
      isPointerInsideWeatherCellCircle(
        150.1,
        200,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
  });

  it("treats a vertical boundary point as inside and just outside as miss", () => {
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        150,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(true);
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        250,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(true);
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        149.9,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        250.1,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
  });

  it("uses both axes for a diagonal point inside and outside", () => {
    expect(
      isPointerInsideWeatherCellCircle(
        130,
        230,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(true);
    expect(
      isPointerInsideWeatherCellCircle(
        140,
        240,
        { latitude: 35.5, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
  });

  it("returns false for non-finite cell geometry", () => {
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        200,
        { latitude: Number.NaN, longitude: 139.8, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        200,
        { latitude: 35.5, longitude: Number.POSITIVE_INFINITY, radiusNm: 10 },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
    expect(
      isPointerInsideWeatherCellCircle(
        100,
        200,
        { latitude: 35.5, longitude: 139.8, radiusNm: Number.NaN },
        center,
        range,
        dispW,
        dispH
      )
    ).toBe(false);
    expect(toCanvas).not.toHaveBeenCalled();
  });

  it("uses preview projection and nm radius scaling", () => {
    isPointerInsideWeatherCellCircle(
      100,
      200,
      { latitude: 36, longitude: 140, radiusNm: 12 },
      center,
      range,
      dispW,
      dispH
    );
    expect(toCanvas).toHaveBeenCalledWith(36, 140, center, range, dispW, dispH);
    expect(nmToCanvasRadiusPx).toHaveBeenCalledWith(12, dispW, range);
  });
});
