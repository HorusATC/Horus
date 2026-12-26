import { startWeatherPoll } from "./weatherPollLoop";
import * as weatherApi from "@/utility/api/weather";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { WeatherCell } from "@/utility/api/weather";

jest.mock("@/utility/api/weather", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/weather")>(
    "@/utility/api/weather"
  );
  return { ...actual, fetchWeather: jest.fn() };
});

const sampleCells: WeatherCell[] = [
  {
    latitude: 35.5,
    longitude: 139.8,
    radiusNm: 10,
    intensity: "MODERATE",
  },
];

const otherCells: WeatherCell[] = [
  {
    latitude: 35.4,
    longitude: 139.7,
    radiusNm: 8,
    intensity: "HEAVY",
  },
];

describe("startWeatherPoll", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (weatherApi.fetchWeather as jest.Mock).mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("applies a changed response after one LOCATION_UPDATE_INTERVAL", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: otherCells.length, cells: otherCells },
    });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({ onCellsUpdated });

    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    await Promise.resolve();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    expect(onCellsUpdated).toHaveBeenCalledWith(otherCells);
    stop();
  });

  it("clears cells on a successful empty response", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: 0, cells: [] },
    });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({ onCellsUpdated, intervalMs: 5 });

    await jest.advanceTimersByTimeAsync(5);
    await Promise.resolve();

    expect(onCellsUpdated).toHaveBeenCalledWith([]);
    stop();
  });

  it("keeps previous cells when a poll fails", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "HTTP 500",
    });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({ onCellsUpdated, intervalMs: 5 });

    await jest.advanceTimersByTimeAsync(5);
    await Promise.resolve();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    expect(onCellsUpdated).not.toHaveBeenCalled();
    stop();
  });

  it("skips a tick while the previous request is in flight", async () => {
    let resolveWeather: (value: unknown) => void = () => undefined;
    (weatherApi.fetchWeather as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveWeather = resolve;
        })
    );
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      intervalMs: 10,
    });

    await jest.advanceTimersByTimeAsync(10);
    await jest.advanceTimersByTimeAsync(10);
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    resolveWeather({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    await Promise.resolve();
    stop();
  });

  it("stop clears the interval so further ticks do not fetch", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: 0, cells: [] },
    });
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      intervalMs: 5,
    });
    stop();
    await jest.advanceTimersByTimeAsync(50);
    expect(weatherApi.fetchWeather).not.toHaveBeenCalled();
  });

  it("aborts the in-flight request on stop", async () => {
    let seenSignal: AbortSignal | undefined;
    (weatherApi.fetchWeather as jest.Mock).mockImplementation(
      (signal?: AbortSignal) => {
        seenSignal = signal;
        return new Promise(() => undefined);
      }
    );
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      intervalMs: 5,
    });
    await jest.advanceTimersByTimeAsync(5);
    expect(seenSignal?.aborted).toBe(false);
    stop();
    expect(seenSignal?.aborted).toBe(true);
  });
});
