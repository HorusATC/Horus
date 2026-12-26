import { startAircraftLocationPoll } from "./locationPollLoop";
import * as locationApi from "@/utility/api/location";
import * as simulationApi from "@/utility/api/simulation";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";
import { Aircraft } from "@/utility/aircraft/aircraftClass";

jest.mock("@/utility/api/location", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/location")>(
    "@/utility/api/location"
  );
  return { ...actual, fetchAircraftLocation: jest.fn() };
});

jest.mock("@/utility/api/simulation", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/simulation")>(
    "@/utility/api/simulation"
  );
  return { ...actual, fetchSimulationSpeed: jest.fn() };
});

function fleet(): Aircraft[] {
  return [
    new Aircraft(
      "JAL1",
      { x: 1, y: 2, altitude: 1000 },
      { latitude: 35, longitude: 139 },
      { heading: 90, groundSpeed: 200, verticalSpeed: 0 },
      { heading: 90, groundSpeed: 200, altitude: 1000 },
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
    ),
  ];
}

describe("startAircraftLocationPoll", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    (locationApi.fetchAircraftLocation as jest.Mock).mockReset();
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockReset();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("polls at LOCATION_UPDATE_INTERVAL by default", async () => {
    const updated = fleet();
    (locationApi.fetchAircraftLocation as jest.Mock).mockResolvedValue({
      kind: "ok",
      data: updated,
    });
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue({
      speedMultiplier: 2,
    });
    const onFleetUpdated = jest.fn();
    const onPositionFeedStatus = jest.fn();
    const onSimulationSpeedMultiplier = jest.fn();
    const applyLabelPlacements = jest.fn();
    const stop = startAircraftLocationPoll({
      getFleet: () => fleet(),
      getCenterCoordinate: () => ({ latitude: 35, longitude: 139 }),
      getDisplayRange: () => ({ range: 100 }),
      onSimulationSpeedMultiplier,
      onPositionFeedStatus,
      onFleetUpdated,
      applyLabelPlacements,
    });

    await jest.advanceTimersByTimeAsync(
      GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(locationApi.fetchAircraftLocation).toHaveBeenCalled();
    expect(onFleetUpdated).toHaveBeenCalledWith(updated);
    expect(applyLabelPlacements).toHaveBeenCalledWith(updated);
    expect(onPositionFeedStatus).toHaveBeenCalledWith("live");
    expect(onSimulationSpeedMultiplier).toHaveBeenCalledWith(2);
    stop();
  });

  it("skips overlapping polls via the gate", async () => {
    let resolveLocation: (value: unknown) => void = () => undefined;
    (locationApi.fetchAircraftLocation as jest.Mock).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLocation = resolve;
        })
    );
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue(null);
    const stop = startAircraftLocationPoll({
      getFleet: () => fleet(),
      getCenterCoordinate: () => ({ latitude: 35, longitude: 139 }),
      getDisplayRange: () => ({ range: 100 }),
      onSimulationSpeedMultiplier: jest.fn(),
      onPositionFeedStatus: jest.fn(),
      onFleetUpdated: jest.fn(),
      applyLabelPlacements: jest.fn(),
      intervalMs: 10,
    });

    await jest.advanceTimersByTimeAsync(10);
    await jest.advanceTimersByTimeAsync(10);
    expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(1);
    resolveLocation({ kind: "ok", data: fleet() });
    stop();
  });

  it("marks the feed lost when the poll throws and clears inFlight", async () => {
    (locationApi.fetchAircraftLocation as jest.Mock)
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce({ kind: "ok", data: fleet() });
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue(null);
    const onPositionFeedStatus = jest.fn();
    const onFleetUpdated = jest.fn();
    const stop = startAircraftLocationPoll({
      getFleet: () => fleet(),
      getCenterCoordinate: () => ({ latitude: 35, longitude: 139 }),
      getDisplayRange: () => ({ range: 100 }),
      onSimulationSpeedMultiplier: jest.fn(),
      onPositionFeedStatus,
      onFleetUpdated,
      applyLabelPlacements: jest.fn(),
      intervalMs: 5,
    });
    await jest.advanceTimersByTimeAsync(5);
    await Promise.resolve();
    await Promise.resolve();
    expect(onPositionFeedStatus).toHaveBeenCalledWith("lost");
    expect(console.error).toHaveBeenCalledWith(
      "Error fetching or setting aircraft locations:",
      expect.any(Error)
    );

    await jest.advanceTimersByTimeAsync(5);
    await Promise.resolve();
    await Promise.resolve();
    expect(locationApi.fetchAircraftLocation).toHaveBeenCalledTimes(2);
    expect(onFleetUpdated).toHaveBeenCalled();
    stop();
  });

  it("does not apply fleet on error results", async () => {
    (locationApi.fetchAircraftLocation as jest.Mock).mockResolvedValue({
      kind: "error",
    });
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue(null);
    const onFleetUpdated = jest.fn();
    const onPositionFeedStatus = jest.fn();
    const stop = startAircraftLocationPoll({
      getFleet: () => fleet(),
      getCenterCoordinate: () => ({ latitude: 35, longitude: 139 }),
      getDisplayRange: () => ({ range: 100 }),
      onSimulationSpeedMultiplier: jest.fn(),
      onPositionFeedStatus,
      onFleetUpdated,
      applyLabelPlacements: jest.fn(),
      intervalMs: 5,
    });
    await jest.advanceTimersByTimeAsync(5);
    await Promise.resolve();
    await Promise.resolve();
    expect(onFleetUpdated).not.toHaveBeenCalled();
    expect(onPositionFeedStatus).toHaveBeenCalledWith("lost");
    stop();
  });

  it("stop clears the interval so further ticks do not fetch", async () => {
    (locationApi.fetchAircraftLocation as jest.Mock).mockResolvedValue({
      kind: "ok",
      data: fleet(),
    });
    (simulationApi.fetchSimulationSpeed as jest.Mock).mockResolvedValue(null);
    const stop = startAircraftLocationPoll({
      getFleet: () => fleet(),
      getCenterCoordinate: () => ({ latitude: 35, longitude: 139 }),
      getDisplayRange: () => ({ range: 100 }),
      onSimulationSpeedMultiplier: jest.fn(),
      onPositionFeedStatus: jest.fn(),
      onFleetUpdated: jest.fn(),
      applyLabelPlacements: jest.fn(),
      intervalMs: 5,
    });
    stop();
    await jest.advanceTimersByTimeAsync(50);
    expect(locationApi.fetchAircraftLocation).not.toHaveBeenCalled();
  });
});
