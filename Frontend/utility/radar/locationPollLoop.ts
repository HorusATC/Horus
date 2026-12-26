import type { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { Coordinate } from "@/types/coordinate";
import type { DisplayRange } from "@/types/displayRange";
import { fetchAircraftLocation } from "@/utility/api/location";
import {
  beginLocationPoll,
  createLocationPollGate,
  finishLocationPoll,
} from "@/utility/api/locationPollGate";
import {
  nextPositionFeedStatus,
  type PositionFeedStatus,
} from "@/utility/api/locationPollStatus";
import { fetchSimulationSpeed } from "@/utility/api/simulation";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

type AircraftLocationPollHandlers = {
  getFleet: () => Aircraft[];
  getCenterCoordinate: () => Coordinate;
  getDisplayRange: () => DisplayRange;
  onSimulationSpeedMultiplier: (speedMultiplier: number) => void;
  onPositionFeedStatus: (status: PositionFeedStatus) => void;
  onFleetUpdated: (fleet: Aircraft[]) => void;
  applyLabelPlacements: (fleet: Aircraft[]) => void;
  intervalMs?: number;
};

export function startAircraftLocationPoll(
  handlers: AircraftLocationPollHandlers
): () => void {
  const pollGate = createLocationPollGate();
  const intervalMs =
    handlers.intervalMs ?? GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL;
  const fetchLocationInterval = setInterval(() => {
    void (async () => {
      const seq = beginLocationPoll(pollGate);
      if (seq == null) {
        return;
      }
      try {
        const locationResult = await fetchAircraftLocation(
          handlers.getFleet(),
          handlers.getCenterCoordinate(),
          handlers.getDisplayRange()
        );
        void fetchSimulationSpeed().then((speed) => {
          if (speed != null) {
            handlers.onSimulationSpeedMultiplier(speed.speedMultiplier);
          }
        });
        handlers.onPositionFeedStatus(
          nextPositionFeedStatus(locationResult.kind === "ok" ? "ok" : "error")
        );
        const updatedAircrafts = finishLocationPoll(
          pollGate,
          seq,
          locationResult
        );
        if (updatedAircrafts == null) {
          return;
        }
        handlers.applyLabelPlacements(updatedAircrafts);
        handlers.onFleetUpdated(updatedAircrafts);
      } catch (error) {
        pollGate.inFlight = false;
        handlers.onPositionFeedStatus("lost");
        console.error("Error fetching or setting aircraft locations:", error);
      }
    })();
  }, intervalMs);

  return () => clearInterval(fetchLocationInterval);
}
