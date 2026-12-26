"use client";

import React from "react";
import { act, render, waitFor } from "@testing-library/react";
import RadarCanvas from "./radarCanvas";
import * as locationApi from "@/utility/api/location";
import * as simulationApi from "@/utility/api/simulation";
import * as weatherApi from "@/utility/api/weather";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import { CenterCoordinateProvider } from "@/context/centerCoordinateContext";
import { DisplayRangeProvider } from "@/context/displayRangeContext";
import { VelocityVectorLookaheadProvider } from "@/context/velocityVectorLookaheadContext";
import { RangeRingsSettingProvider } from "@/context/rangeRingsSettingContext";
import { CompassRoseSettingProvider } from "@/context/compassRoseSettingContext";
import { WeatherDisplaySettingProvider } from "@/context/weatherDisplaySettingContext";
import { TrackHistoryDisplaySettingProvider } from "@/context/trackHistoryDisplaySettingContext";
import { RblToolProvider } from "@/context/rblToolContext";
import { DataBlockDisplaySettingProvider } from "@/context/dataBlockDisplaySettingContext";
import { SelectFixModeProvider } from "@/context/selectFixModeContext";
import { SelectedAircraftProvider } from "@/context/selectedAircraftContext";
import { RouteInfoDisplaySettingProvider } from "@/context/routeInfoDisplaySettingContext";
import type { WeatherCell } from "@/utility/api/weather";

jest.mock("next/navigation", () => ({
  usePathname: () => "/controller",
}));

jest.mock("@/utility/AtsRouteManager/atsRoutesLoader", () => ({
  __esModule: true,
  default: jest.fn(() =>
    Promise.resolve({
      waypoints: [],
      radioNavigationAids: [],
      atsLowerRoutes: [],
      rnavRoutes: [],
      japanOutline: [],
    })
  ),
}));

jest.mock("@/utility/api/location", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/location")>(
    "@/utility/api/location"
  );
  return {
    ...actual,
    fetchAircraftLocation: jest.fn(),
  };
});

jest.mock("@/utility/api/simulation", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/simulation")>(
    "@/utility/api/simulation"
  );
  return {
    ...actual,
    fetchSimulationSpeed: jest.fn(),
  };
});

jest.mock("@/utility/api/weather", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/weather")>(
    "@/utility/api/weather"
  );
  return {
    ...actual,
    fetchWeather: jest.fn(),
  };
});

const mountCells: WeatherCell[] = [
  {
    latitude: 35.5,
    longitude: 139.8,
    radiusNm: 10,
    intensity: "MODERATE",
  },
];

const polledCells: WeatherCell[] = [
  {
    latitude: 35.4,
    longitude: 139.7,
    radiusNm: 12,
    intensity: "HEAVY",
  },
];

function stubCanvasContext(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {};
  return new Proxy(store, {
    get(target, prop) {
      if (prop in target) {
        return target[prop];
      }
      if (prop === "canvas") {
        return document.createElement("canvas");
      }
      const fn = jest.fn();
      target[prop] = fn;
      return fn;
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

function renderRadarCanvas() {
  return render(
    <RouteInfoDisplaySettingProvider>
      <CenterCoordinateProvider>
        <DisplayRangeProvider>
          <VelocityVectorLookaheadProvider>
            <RangeRingsSettingProvider>
              <CompassRoseSettingProvider>
                <WeatherDisplaySettingProvider>
                  <TrackHistoryDisplaySettingProvider>
                    <RblToolProvider>
                      <DataBlockDisplaySettingProvider>
                        <SelectFixModeProvider>
                          <SelectedAircraftProvider>
                            <RadarCanvas />
                          </SelectedAircraftProvider>
                        </SelectFixModeProvider>
                      </DataBlockDisplaySettingProvider>
                    </RblToolProvider>
                  </TrackHistoryDisplaySettingProvider>
                </WeatherDisplaySettingProvider>
              </CompassRoseSettingProvider>
            </RangeRingsSettingProvider>
          </VelocityVectorLookaheadProvider>
        </DisplayRangeProvider>
      </CenterCoordinateProvider>
    </RouteInfoDisplaySettingProvider>
  );
}

async function flushMicrotasks() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("RadarCanvas weather poll", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    HTMLCanvasElement.prototype.getContext = jest.fn(() =>
      stubCanvasContext()
    ) as unknown as typeof HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 800,
    });
    Object.defineProperty(HTMLElement.prototype, "clientHeight", {
      configurable: true,
      get: () => 600,
    });
    jest
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 1 as unknown as number);
    jest.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});

    (locationApi.fetchAircraftLocation as jest.Mock).mockReset();
    (locationApi.fetchAircraftLocation as jest.Mock).mockResolvedValue({
      kind: "ok",
      data: [],
    });
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockReset();
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue({
      speedMultiplier: 1,
      tickIntervalWallMs: 1000,
    });
    (weatherApi.fetchWeather as jest.Mock).mockReset();
    (weatherApi.fetchWeather as jest.Mock).mockResolvedValue({
      ok: true,
      data: { cellCount: mountCells.length, cells: mountCells },
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("fetches weather on mount and again after LOCATION_UPDATE_INTERVAL", async () => {
    (weatherApi.fetchWeather as jest.Mock)
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: mountCells.length, cells: mountCells },
      })
      .mockResolvedValueOnce({
        ok: true,
        data: { cellCount: polledCells.length, cells: polledCells },
      });

    renderRadarCanvas();

    await waitFor(() => {
      expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    });

    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await flushMicrotasks();

    await waitFor(() => {
      expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(2);
    });
  });

  it("clears the weather poll interval on unmount", async () => {
    const { unmount } = renderRadarCanvas();
    await waitFor(() => {
      expect(weatherApi.fetchWeather).toHaveBeenCalledTimes(1);
    });
    unmount();
    (weatherApi.fetchWeather as jest.Mock).mockClear();

    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL * 3);
    });
    await flushMicrotasks();

    expect(weatherApi.fetchWeather).not.toHaveBeenCalled();
  });
});
