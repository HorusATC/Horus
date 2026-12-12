import CoordinateManager from "./CoordinateManager";
import { GLOBAL_SETTINGS } from "../globals/settings";

const centerCoordinate = { latitude: 35.0, longitude: 139.0 };
const displayRange = { range: 400 };

beforeEach(() => {
  GLOBAL_SETTINGS.canvasWidth = 1000;
  GLOBAL_SETTINGS.canvasHeight = 1000;
});

describe("CoordinateManager", () => {
  describe("calculateCanvasCoordinates", () => {
    it("returns center of canvas when point equals center", () => {
      const result = CoordinateManager.calculateCanvasCoordinates(
        centerCoordinate,
        centerCoordinate,
        displayRange
      );

      expect(result.x).toBeCloseTo(500, 0);
      expect(result.y).toBeCloseTo(500, 0);
    });

    it("returns different coordinates for different lat/lon", () => {
      const pointNorth = { latitude: 36.0, longitude: 139.0 };
      const result = CoordinateManager.calculateCanvasCoordinates(
        pointNorth,
        centerCoordinate,
        displayRange
      );

      expect(result.y).toBeLessThan(500);
      expect(result.x).toBeCloseTo(500, -1);
    });
  });

  describe("calculateGeoCoordinates", () => {
    it("returns center coordinate when canvas position is center", () => {
      const result = CoordinateManager.calculateGeoCoordinates(
        500,
        500,
        centerCoordinate,
        displayRange
      );

      expect(result.latitude).toBeCloseTo(centerCoordinate.latitude, 2);
      expect(result.longitude).toBeCloseTo(centerCoordinate.longitude, 2);
    });

    it("round-trips with calculateCanvasCoordinates", () => {
      const point = { latitude: 35.5, longitude: 139.5 };
      const canvas = CoordinateManager.calculateCanvasCoordinates(
        point,
        centerCoordinate,
        displayRange
      );
      const geo = CoordinateManager.calculateGeoCoordinates(
        canvas.x,
        canvas.y,
        centerCoordinate,
        displayRange
      );

      expect(geo.latitude).toBeCloseTo(point.latitude, 1);
      expect(geo.longitude).toBeCloseTo(point.longitude, 1);
    });
  });

  describe("calculateFuturePositionOnCanvas", () => {
    const futurePosBase = {
      speed: 600,
      heading: 90,
      canvasWidth: 1000,
      canvasHeight: 1000,
      current: { x: 500, y: 500 },
    } as const;

    const callFuturePosition = (durationMinutes?: number) =>
      durationMinutes === undefined
        ? CoordinateManager.calculateFuturePositionOnCanvas(
            futurePosBase.speed,
            futurePosBase.heading,
            futurePosBase.canvasWidth,
            futurePosBase.canvasHeight,
            displayRange,
            futurePosBase.current
          )
        : CoordinateManager.calculateFuturePositionOnCanvas(
            futurePosBase.speed,
            futurePosBase.heading,
            futurePosBase.canvasWidth,
            futurePosBase.canvasHeight,
            displayRange,
            futurePosBase.current,
            durationMinutes
          );

    it.each([
      { minutesA: 1, minutesB: 2, ratio: 2 },
      { minutesA: 1, minutesB: 3, ratio: 3 },
      { minutesA: 0.5, minutesB: 2.5, ratio: 5 },
    ])(
      "scales displacement by durationMinutes ($minutesA vs $minutesB min → ratio $ratio)",
      ({ minutesA, minutesB, ratio }) => {
        const posA = callFuturePosition(minutesA);
        const posB = callFuturePosition(minutesB);
        const dxA = posA.futureX - futurePosBase.current.x;
        const dxB = posB.futureX - futurePosBase.current.x;
        expect(dxB).toBeCloseTo(dxA * ratio, 5);
      }
    );

    it("moves speed×1.852/60 km per minute along the heading (screen up = north)", () => {
      const pxPerKm = futurePosBase.canvasWidth / displayRange.range;
      const east = CoordinateManager.calculateFuturePositionOnCanvas(
        60,
        90,
        futurePosBase.canvasWidth,
        futurePosBase.canvasHeight,
        displayRange,
        futurePosBase.current
      );
      expect(east.futureX - 500).toBeCloseTo((1.852 / 60) * pxPerKm * 60, 9);
      expect(east.futureY).toBeCloseTo(500, 9);
      const north = CoordinateManager.calculateFuturePositionOnCanvas(
        60,
        0,
        futurePosBase.canvasWidth,
        futurePosBase.canvasHeight,
        displayRange,
        futurePosBase.current
      );
      expect(north.futureX).toBeCloseTo(500, 9);
      expect(500 - north.futureY).toBeCloseTo(1.852 * pxPerKm, 9);
    });

    it("defaults duration to 1 minute", () => {
      const implicit = callFuturePosition();
      const explicit = callFuturePosition(1);
      expect(implicit.futureX).toBeCloseTo(explicit.futureX, 6);
      expect(implicit.futureY).toBeCloseTo(explicit.futureY, 6);
    });
  });
});
