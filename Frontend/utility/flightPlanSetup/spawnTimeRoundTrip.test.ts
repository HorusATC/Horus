import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  parseScenarioJson,
  toScenarioJsonString,
} from "@/utility/api/scenario";
import type { ScenarioAircraft, ScenarioJson } from "@/types/scenario";

const SAMPLE_PATH = join(
  process.cwd(),
  "public/samples/tokyo-staggered-arrival.json"
);

function withSpawnTime(
  aircraft: ScenarioAircraft,
  spawnTime: number
): ScenarioAircraft {
  return { ...aircraft, spawnTime };
}

describe("tokyo-staggered-arrival spawnTime round-trip", () => {
  it("preserves spawnTime through import → edit → export → re-import", () => {
    const raw = readFileSync(SAMPLE_PATH, "utf8");
    const imported = parseScenarioJson(raw);
    expect(imported.aircraft.map((a) => a.spawnTime)).toEqual([0, 60, 120]);
    expect(imported.aircraft.map((a) => a.flightPlan.callsign)).toEqual([
      "JAL512",
      "ANA101",
      "JAL201",
    ]);

    const editedAircraft = imported.aircraft.map((a) => {
      if (a.flightPlan.callsign === "ANA101") {
        return withSpawnTime(a, 90);
      }
      if (a.flightPlan.callsign === "JAL201") {
        return withSpawnTime(a, 180);
      }
      return a;
    });
    const edited: ScenarioJson = {
      ...imported,
      aircraft: editedAircraft,
    };

    const routeTouched = edited.aircraft.map((a) => {
      if (a.flightPlan.callsign !== "JAL512") return a;
      return {
        ...a,
        flightPlan: {
          ...a.flightPlan,
          route: [
            ...a.flightPlan.route,
            { fix: "EXTRA", action: "CONTINUE" as const },
          ],
        },
      };
    });
    const withRouteEdit: ScenarioJson = {
      ...edited,
      aircraft: routeTouched,
    };
    expect(
      withRouteEdit.aircraft.find((a) => a.flightPlan.callsign === "JAL512")
        ?.spawnTime
    ).toBe(0);

    const positionTouched = withRouteEdit.aircraft.map((a) => {
      if (a.flightPlan.callsign !== "ANA101") return a;
      return {
        ...a,
        initialPosition: {
          ...a.initialPosition,
          altitude: 38000,
        },
      };
    });
    const withPositionEdit: ScenarioJson = {
      ...withRouteEdit,
      aircraft: positionTouched,
    };
    expect(
      withPositionEdit.aircraft.find((a) => a.flightPlan.callsign === "ANA101")
        ?.spawnTime
    ).toBe(90);

    const exported = toScenarioJsonString(withPositionEdit);
    const reimported = parseScenarioJson(exported);
    expect(
      reimported.aircraft.map((a) => ({
        callsign: a.flightPlan.callsign,
        spawnTime: a.spawnTime,
      }))
    ).toEqual([
      { callsign: "JAL512", spawnTime: 0 },
      { callsign: "ANA101", spawnTime: 90 },
      { callsign: "JAL201", spawnTime: 180 },
    ]);
    expect(
      reimported.aircraft.find((a) => a.flightPlan.callsign === "ANA101")
        ?.initialPosition.altitude
    ).toBe(38000);
    expect(
      reimported.aircraft
        .find((a) => a.flightPlan.callsign === "JAL512")
        ?.flightPlan.route.map((w) => w.fix)
    ).toContain("EXTRA");
  });
});
