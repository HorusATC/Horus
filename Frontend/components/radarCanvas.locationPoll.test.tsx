"use client";

import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import RadarCanvas from "./radarCanvas";
import loadAtsRoutes from "@/utility/AtsRouteManager/atsRoutesLoader";
import { Aircraft } from "@/utility/aircraft/aircraftClass";
import * as locationApi from "@/utility/api/location";
import * as simulationApi from "@/utility/api/simulation";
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
    fetchWeather: jest.fn().mockResolvedValue({
      ok: true,
      data: { cellCount: 0, cells: [] },
    }),
  };
});

function seedAircraft(callsign: string): Aircraft {
  const ac = new Aircraft(
    callsign,
    { x: 10, y: 20, altitude: 5000 },
    { latitude: 35.1, longitude: 139.3 },
    { heading: 180, groundSpeed: 200, verticalSpeed: 0 },
    { heading: 180, groundSpeed: 200, altitude: 5000 },
    null,
    "Commercial",
    "A320",
    "HND",
    "RJTT",
    "NRT",
    "RJAA",
    null,
    "14:30",
    50,
    50,
    0
  );
  ac.labelPinned = true;
  return ac;
}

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

async function advancePollInterval() {
  act(() => {
    jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
  });
  await flushMicrotasks();
}

describe("RadarCanvas location poll feed status", () => {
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
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockReset();
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue({
      speedMultiplier: 1,
      tickIntervalWallMs: 1000,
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

  it("ok → error shows status banner and keeps aircraft; next ok clears banner", async () => {
    const fleet = [seedAircraft("KEEP1")];
    (locationApi.fetchAircraftLocation as jest.Mock)
      .mockResolvedValueOnce({ kind: "ok", data: fleet })
      .mockResolvedValueOnce({ kind: "error" })
      .mockResolvedValueOnce({ kind: "ok", data: fleet });

    renderRadarCanvas();

    await waitFor(() => {
      expect(simulationApi.fetchSimulationSpeed).toHaveBeenCalled();
    });

    await advancePollInterval();
    await waitFor(() => {
      expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("radar-area")).toHaveAttribute(
      "data-aircraft-count",
      "1"
    );
    expect(
      document.querySelector('canvas[data-position-feed="live"]')
    ).not.toBeNull();

    await advancePollInterval();
    await waitFor(() => {
      expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(2);
    });
    const lostBanner = screen.getByRole("status");
    expect(lostBanner).toHaveTextContent("POSITION DATA LOST");
    expect(screen.getByTestId("radar-area")).toHaveAttribute(
      "data-aircraft-count",
      "1"
    );
    expect(
      document.querySelector('canvas[data-position-feed="lost"]')
    ).not.toBeNull();

    await advancePollInterval();
    await waitFor(() => {
      expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(3);
    });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("radar-area")).toHaveAttribute(
      "data-aircraft-count",
      "1"
    );
    expect(
      document.querySelector('canvas[data-position-feed="live"]')
    ).not.toBeNull();
  });

  it("re-renders from polling do not reload routes or re-register canvas listeners", async () => {
    const fleet = [seedAircraft("KEEP1")];
    (locationApi.fetchAircraftLocation as jest.Mock).mockResolvedValue({
      kind: "ok",
      data: fleet,
    });
    (loadAtsRoutes as jest.Mock).mockClear();
    const addListener = jest.spyOn(
      HTMLCanvasElement.prototype,
      "addEventListener"
    );

    renderRadarCanvas();
    await waitFor(() => {
      expect(simulationApi.fetchSimulationSpeed).toHaveBeenCalled();
    });
    const registeredAfterMount = addListener.mock.calls.length;

    await advancePollInterval();
    await advancePollInterval();
    await waitFor(() => {
      expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(2);
    });

    expect(loadAtsRoutes).toHaveBeenCalledTimes(1);
    expect(addListener.mock.calls.length).toBe(registeredAfterMount);
  });
});
