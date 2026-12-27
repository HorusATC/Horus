import {
  planWeatherCellAdd,
  planWeatherCellRemove,
  shouldApplyWeatherPollResult,
} from "@/utility/weather/weatherCellMutation";
import { MAX_WEATHER_CELLS } from "@/utility/weather/weatherCellDraft";
import type { WeatherCell } from "@/utility/api/weather";

const sampleCell = (latitude: number): WeatherCell => ({
  latitude,
  longitude: 139.78,
  radiusNm: 10,
  intensity: "MODERATE",
  baseAltitudeFt: null,
  topAltitudeFt: null,
});

describe("planWeatherCellAdd", () => {
  it("appends the new cell when under the cap", () => {
    const fresh = [sampleCell(35.55)];
    const added = sampleCell(34.1);
    expect(planWeatherCellAdd(fresh, added)).toEqual({
      kind: "put",
      cells: [fresh[0], added],
    });
  });

  it("returns at-cap with the fresh list when already full", () => {
    const fresh = Array.from({ length: MAX_WEATHER_CELLS }, (_, index) =>
      sampleCell(35 + index * 0.01)
    );
    expect(planWeatherCellAdd(fresh, sampleCell(0))).toEqual({
      kind: "at-cap",
      cells: fresh,
    });
  });
});

describe("planWeatherCellRemove", () => {
  it("filters the selected index from the fresh list", () => {
    const fresh = [sampleCell(35.55), sampleCell(35.6)];
    expect(planWeatherCellRemove(fresh, 0)).toEqual({
      kind: "put",
      cells: [fresh[1]],
    });
  });

  it("returns index-out-of-range with the fresh list when the index is past the end", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellRemove(fresh, 1)).toEqual({
      kind: "index-out-of-range",
      cells: fresh,
    });
  });

  it("returns index-out-of-range for a negative index", () => {
    const fresh = [sampleCell(35.55)];
    expect(planWeatherCellRemove(fresh, -1)).toEqual({
      kind: "index-out-of-range",
      cells: fresh,
    });
  });
});

describe("shouldApplyWeatherPollResult", () => {
  it("applies only when alive, not aborted, unlocked, and generation matches", () => {
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(true);
    expect(
      shouldApplyWeatherPollResult({
        alive: false,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: true,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: true,
        startedGeneration: 3,
        currentGeneration: 3,
      })
    ).toBe(false);
    expect(
      shouldApplyWeatherPollResult({
        alive: true,
        aborted: false,
        locked: false,
        startedGeneration: 3,
        currentGeneration: 4,
      })
    ).toBe(false);
  });
});
