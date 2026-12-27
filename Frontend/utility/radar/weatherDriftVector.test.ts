import { toRadians } from "@/utility/measure/rangeBearing";
import {
  WEATHER_DRIFT_ARROW_MIN_LENGTH_PX,
  WEATHER_DRIFT_ARROW_WING_OFFSET_DEG,
  WEATHER_DRIFT_ARROW_WING_PX,
  WEATHER_DRIFT_FORECAST_MINUTES,
  formatWeatherDriftTag,
  isWeatherCellDrifting,
  weatherDriftArrowWingTips,
  weatherDriftDisplacementNm,
  weatherDriftForecastEndPoint,
} from "./weatherDriftVector";

describe("isWeatherCellDrifting", () => {
  it("is true when speed is finite and greater than zero and heading is finite", () => {
    expect(
      isWeatherCellDrifting({ driftSpeedKt: 25, driftHeadingDeg: 90 })
    ).toBe(true);
  });

  it.each([
    [{}, false],
    [{ driftSpeedKt: null, driftHeadingDeg: null }, false],
    [{ driftSpeedKt: undefined, driftHeadingDeg: 90 }, false],
    [{ driftSpeedKt: 25, driftHeadingDeg: undefined }, false],
    [{ driftSpeedKt: 0, driftHeadingDeg: 90 }, false],
    [{ driftSpeedKt: -1, driftHeadingDeg: 90 }, false],
    [{ driftSpeedKt: Number.NaN, driftHeadingDeg: 90 }, false],
    [{ driftSpeedKt: 25, driftHeadingDeg: Number.NaN }, false],
    [{ driftSpeedKt: Number.POSITIVE_INFINITY, driftHeadingDeg: 90 }, false],
    [{ driftSpeedKt: 25, driftHeadingDeg: Number.POSITIVE_INFINITY }, false],
  ])("returns %s → %s", (fields, expected) => {
    expect(isWeatherCellDrifting(fields)).toBe(expected);
  });
});

describe("weatherDriftDisplacementNm", () => {
  it("scales speed by the fixed five-minute forecast", () => {
    expect(weatherDriftDisplacementNm(60)).toBe(
      (60 * WEATHER_DRIFT_FORECAST_MINUTES) / 60
    );
    expect(weatherDriftDisplacementNm(30)).toBe(2.5);
    expect(weatherDriftDisplacementNm(0)).toBe(0);
  });
});

describe("weatherDriftForecastEndPoint", () => {
  it("uses true-heading sine east and cosine north on canvas", () => {
    expect(weatherDriftForecastEndPoint(100, 200, 10, 0)).toEqual({
      endX: 100,
      endY: 190,
    });
    expect(weatherDriftForecastEndPoint(100, 200, 10, 90)).toEqual({
      endX: 110,
      endY: 200,
    });
    expect(weatherDriftForecastEndPoint(100, 200, 10, 180)).toEqual({
      endX: 100,
      endY: 210,
    });
    expect(weatherDriftForecastEndPoint(100, 200, 10, 270)).toEqual({
      endX: 90,
      endY: 200,
    });
  });
});

describe("weatherDriftArrowWingTips", () => {
  it("returns null when the shaft is shorter than the arrow threshold", () => {
    expect(
      weatherDriftArrowWingTips(
        0,
        0,
        90,
        WEATHER_DRIFT_ARROW_MIN_LENGTH_PX - 0.001
      )
    ).toBeNull();
  });

  it("places wings at plus and minus the wing offset from the heading", () => {
    const tips = weatherDriftArrowWingTips(
      0,
      0,
      0,
      WEATHER_DRIFT_ARROW_MIN_LENGTH_PX
    );
    expect(tips).not.toBeNull();
    const leftRad = toRadians(0 + WEATHER_DRIFT_ARROW_WING_OFFSET_DEG);
    const rightRad = toRadians(0 - WEATHER_DRIFT_ARROW_WING_OFFSET_DEG);
    expect(tips![0]).toEqual({
      x: WEATHER_DRIFT_ARROW_WING_PX * Math.sin(leftRad),
      y: -WEATHER_DRIFT_ARROW_WING_PX * Math.cos(leftRad),
    });
    expect(tips![1]).toEqual({
      x: WEATHER_DRIFT_ARROW_WING_PX * Math.sin(rightRad),
      y: -WEATHER_DRIFT_ARROW_WING_PX * Math.cos(rightRad),
    });
  });
});

describe("formatWeatherDriftTag", () => {
  it("formats heading zero-padded to three digits and integer knots", () => {
    expect(formatWeatherDriftTag(90, 25)).toBe("090/25");
    expect(formatWeatherDriftTag(9.4, 12.4)).toBe("009/12");
    expect(formatWeatherDriftTag(9.5, 12.5)).toBe("010/13");
  });

  it("wraps a rounded heading of 360 to 000", () => {
    expect(formatWeatherDriftTag(359.6, 10)).toBe("000/10");
    expect(formatWeatherDriftTag(360, 1)).toBe("000/1");
    expect(formatWeatherDriftTag(-0.4, 5)).toBe("000/5");
  });

  it("normalises negative headings into 000..359", () => {
    expect(formatWeatherDriftTag(-90, 20)).toBe("270/20");
  });
});
