import { startWeatherPoll } from "./weatherPollLoop";
import * as weatherApi from "@/utility/api/weather";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import type { WeatherCell, WindProfileLevel } from "@/utility/api/weather";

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

async function advanceOneInterval() {
  await jest.advanceTimersByTimeAsync(
    GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
  );
  await Promise.resolve();
  await Promise.resolve();
}

describe("startWeatherPoll", () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown) => {
    unhandled.push(reason);
  };

  beforeAll(() => {
    process.on("unhandledRejection", onUnhandled);
  });

  beforeEach(() => {
    unhandled.length = 0;
    jest.useFakeTimers();
    (weatherApi.fetchWeather as jest.Mock).mockReset();
  });

  afterEach(async () => {
    await Promise.resolve();
    await Promise.resolve();
    expect(unhandled).toEqual([]);
    jest.useRealTimers();
  });

  afterAll(() => {
    process.off("unhandledRejection", onUnhandled);
  });

  it("fetches immediately on start as the mount pull", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    expect(onCellsUpdated).toHaveBeenCalledWith(sampleCells);
    stop();
  });

  it("applies a changed response after one LOCATION_UPDATE_INTERVAL", async () => {
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: sampleCells.length, cells: sampleCells },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: otherCells.length, cells: otherCells },
      });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(onCellsUpdated).toHaveBeenLastCalledWith(sampleCells);

    await advanceOneInterval();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(2);
    expect(onCellsUpdated).toHaveBeenLastCalledWith(otherCells);
    stop();
  });

  it("clears cells on a successful empty response", async () => {
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: sampleCells.length, cells: sampleCells },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 0, cells: [] },
      });
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();
    await advanceOneInterval();

    expect(onCellsUpdated).toHaveBeenLastCalledWith([]);
    stop();
  });

  it("keeps previous cells when a poll fails with http-error", async () => {
    let held: WeatherCell[] = [];
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: sampleCells.length, cells: sampleCells },
      })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      });
    const stop = startWeatherPoll({
      onCellsUpdated: (cells) => {
        held = cells;
      },
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(held).toEqual(sampleCells);

    await advanceOneInterval();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(2);
    expect(held).toEqual(sampleCells);
    stop();
  });

  it("keeps previous cells when a poll fails with network error", async () => {
    let held: WeatherCell[] = [];
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: sampleCells.length, cells: sampleCells },
      })
      .mockResolvedValueOnce({
        ok: false,
        kind: "network",
        message: "Request timed out or failed",
      });
    const stop = startWeatherPoll({
      onCellsUpdated: (cells) => {
        held = cells;
      },
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();
    await advanceOneInterval();

    expect(held).toEqual(sampleCells);
    stop();
  });

  it("keeps previous cells when a poll fails with invalid body", async () => {
    let held: WeatherCell[] = [];
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: sampleCells.length, cells: sampleCells },
      })
      .mockResolvedValueOnce({
        ok: false,
        kind: "invalid-response",
        message: "Invalid weather schema",
      });
    const stop = startWeatherPoll({
      onCellsUpdated: (cells) => {
        held = cells;
      },
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    await Promise.resolve();
    await advanceOneInterval();

    expect(held).toEqual(sampleCells);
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
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    resolveWeather({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    await Promise.resolve();
    await Promise.resolve();
    stop();
  });

  it("resumes polling after an in-flight request resolves", async () => {
    let resolveWeather: (value: unknown) => void = () => undefined;
    (weatherApi.fetchWeather as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveWeather = resolve;
        })
    );
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    resolveWeather({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(onCellsUpdated).toHaveBeenCalledWith(sampleCells);

    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: otherCells.length, cells: otherCells },
    });
    await advanceOneInterval();

    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(2);
    expect(onCellsUpdated).toHaveBeenLastCalledWith(otherCells);
    stop();
  });

  it("stop clears the interval so further ticks do not fetch", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: 0, cells: [] },
    });
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      onWindProfileUpdated: jest.fn(),
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    stop();
    (weatherApi.fetchWeather as jest.Mock).mockClear();
    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL * 3
    );
    expect(weatherApi.fetchWeather).not.toHaveBeenCalled();
  });

  it("aborts the in-flight request on stop and ignores a late success", async () => {
    let resolveWeather: (value: unknown) => void = () => undefined;
    let seenSignal: AbortSignal | undefined;
    (weatherApi.fetchWeather as jest.Mock).mockImplementation(
      (signal?: AbortSignal) => {
        seenSignal = signal;
        return new Promise((resolve) => {
          resolveWeather = resolve;
        });
      }
    );
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });
    await Promise.resolve();
    expect(seenSignal?.aborted).toBe(false);
    stop();
    expect(seenSignal?.aborted).toBe(true);

    resolveWeather({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(onCellsUpdated).not.toHaveBeenCalled();
  });

  it("notifies wind profile levels on a successful response and clears on absence", async () => {
    const sampleProfile: WindProfileLevel[] = [
      { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
    ];
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: sampleCells.length,
          cells: sampleCells,
          windProfile: sampleProfile,
        },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: 0, cells: [] },
      });
    const onWindProfileUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      onWindProfileUpdated,
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(onWindProfileUpdated).toHaveBeenLastCalledWith(sampleProfile);

    await advanceOneInterval();
    expect(onWindProfileUpdated).toHaveBeenLastCalledWith([]);
    stop();
  });

  it("keeps the previous wind profile when a poll fails", async () => {
    const sampleProfile: WindProfileLevel[] = [
      { altitudeFt: 5000, directionDeg: 180, speedKt: 20 },
    ];
    let held: WindProfileLevel[] = [];
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: {
          cellCount: 0,
          cells: [],
          windProfile: sampleProfile,
        },
      })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 500",
      });
    const stop = startWeatherPoll({
      onCellsUpdated: jest.fn(),
      onWindProfileUpdated: (levels) => {
        held = levels;
      },
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(held).toEqual(sampleProfile);

    await advanceOneInterval();
    expect(held).toEqual(sampleProfile);
    stop();
  });

  it("does not throw when onWindProfileUpdated is omitted", async () => {
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: {
        cellCount: sampleCells.length,
        cells: sampleCells,
        windProfile: [{ altitudeFt: 3000, directionDeg: 240, speedKt: 15 }],
      },
    });
    const onCellsUpdated = jest.fn();
    jest.useRealTimers();
    const stop = startWeatherPoll({ onCellsUpdated });

    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });

    expect(unhandled).toEqual([]);
    expect(onCellsUpdated).toHaveBeenCalledWith(sampleCells);
    stop();
  });

  it("does not let a slow first pull overwrite a later poll result", async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    (weatherApi.fetchWeather as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        })
    );
    const onCellsUpdated = jest.fn();
    const stop = startWeatherPoll({
      onCellsUpdated,
      onWindProfileUpdated: jest.fn(),
    });

    await Promise.resolve();
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);

    resolvers[0]!({
      ok: true,
      data: { cellCount: sampleCells.length, cells: sampleCells },
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(onCellsUpdated).toHaveBeenLastCalledWith(sampleCells);

    await advanceOneInterval();
    expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(2);

    resolvers[1]!({
      ok: true,
      data: { cellCount: otherCells.length, cells: otherCells },
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(onCellsUpdated).toHaveBeenLastCalledWith(otherCells);
    expect(onCellsUpdated).toHaveBeenCalledTimes(2);
    stop();
  });
});
