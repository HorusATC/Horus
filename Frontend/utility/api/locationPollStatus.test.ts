import { Aircraft } from "@/utility/aircraft/aircraftClass";
import {
  beginLocationPoll,
  createLocationPollGate,
  finishLocationPoll,
} from "./locationPollGate";
import {
  nextPositionFeedStatus,
  positionFeedStatusFromFetchKind,
  type PositionFeedStatus,
} from "./locationPollStatus";

function seed(callsign: string, lat: number): Aircraft {
  return new Aircraft(
    callsign,
    { x: 10, y: 20, altitude: 5000 },
    { latitude: lat, longitude: 139.3 },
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
}

describe("position feed status (poll error indicator)", () => {
  it("ok → error shows lost", () => {
    expect(nextPositionFeedStatus("live", "error")).toBe("lost");
    expect(positionFeedStatusFromFetchKind("error")).toBe("lost");
  });

  it("error → ok clears lost", () => {
    expect(nextPositionFeedStatus("lost", "ok")).toBe("live");
    expect(positionFeedStatusFromFetchKind("ok")).toBe("live");
  });

  it("stays lost across consecutive errors and live across successes", () => {
    let status: PositionFeedStatus = "live";
    status = nextPositionFeedStatus(status, "error");
    expect(status).toBe("lost");
    status = nextPositionFeedStatus(status, "error");
    expect(status).toBe("lost");
    status = nextPositionFeedStatus(status, "ok");
    expect(status).toBe("live");
    status = nextPositionFeedStatus(status, "ok");
    expect(status).toBe("live");
  });

  it("error does not replace the fleet with an empty list", () => {
    const gate = createLocationPollGate();
    const fleet = [seed("KEEP", 35.1)];
    fleet[0]!.labelPinned = true;

    const seqOk = beginLocationPoll(gate);
    expect(finishLocationPoll(gate, seqOk!, { kind: "ok", data: fleet })).toBe(
      fleet
    );

    let status: PositionFeedStatus = "live";
    const seqErr = beginLocationPoll(gate);
    const applied = finishLocationPoll(gate, seqErr!, { kind: "error" });
    status = nextPositionFeedStatus(status, "error");

    expect(applied).toBeNull();
    expect(applied).not.toEqual([]);
    expect(status).toBe("lost");
    expect(fleet).toHaveLength(1);
    expect(fleet[0]!.labelPinned).toBe(true);
  });
});
