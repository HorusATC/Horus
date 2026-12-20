import type { ScenarioAircraft } from "@/types/scenario";
import { MAX_SPAWN_TIME_SECONDS } from "@/utility/api/scenario";
import {
  countSpawnSchedule,
  deriveRouteByOd,
  formatSpawnTimeBadge,
  groupByOd,
  validateScenarioForStart,
} from "./scenarioPageUtils";

function ac(
  callsign: string,
  dep: string,
  arr: string,
  route: string[],
  spawnTime?: number | null
): ScenarioAircraft {
  const base: ScenarioAircraft = {
    flightPlan: {
      callsign,
      departureAirport: dep,
      arrivalAirport: arr,
      route: route.map((fix) => ({ fix, action: "CONTINUE" as const })),
      cruiseAltitude: 350,
      cruiseSpeed: 280,
    },
    initialPosition: {
      latitude: 35,
      longitude: 140,
      altitude: 10000,
      heading: 90,
      groundSpeed: 250,
      verticalSpeed: 0,
    },
  };
  if (spawnTime === undefined) {
    return base;
  }
  return { ...base, spawnTime };
}

describe("groupByOd", () => {
  it("groups by departure and arrival", () => {
    const list = [
      ac("A", "RJTT", "RJFK", ["X"]),
      ac("B", "RJTT", "RJFK", ["Y"]),
      ac("C", "RJBB", "RJFK", ["Z"]),
    ];
    const g = groupByOd(list);
    expect(g).toHaveLength(2);
    const ttFj = g.find((p) => p.origin === "RJTT");
    expect(ttFj?.aircraft).toHaveLength(2);
  });
});

describe("deriveRouteByOd", () => {
  it("keeps first aircraft route per O/D key", () => {
    const m = deriveRouteByOd([
      ac("A", "RJTT", "RJFK", ["P", "Q"]),
      ac("B", "RJTT", "RJFK", ["R"]),
    ]);
    expect(m.get("RJTT→RJFK")?.waypoints).toEqual(["P", "Q"]);
  });
});

describe("formatSpawnTimeBadge", () => {
  it.each([
    [undefined, "IMMEDIATE"],
    [null, "IMMEDIATE"],
    [0, "IMMEDIATE"],
    [60, "T+01:00"],
    [3665, "T+01:01:05"],
  ] as const)("formats %p as %s", (spawnTime, expected) => {
    expect(formatSpawnTimeBadge(spawnTime)).toBe(expected);
  });
});

describe("countSpawnSchedule", () => {
  it("counts omitted and zero as immediate, positive as scheduled", () => {
    expect(
      countSpawnSchedule([
        ac("A", "RJTT", "RJFK", ["X"]),
        ac("B", "RJTT", "RJFK", ["Y"], null),
        ac("C", "RJTT", "RJFK", ["Z"], 0),
        ac("D", "RJTT", "RJFK", ["W"], 60),
        ac("E", "RJTT", "RJFK", ["V"], 120),
      ])
    ).toEqual({ immediateCount: 3, scheduledCount: 2 });
  });

  it("returns zeros for an empty list", () => {
    expect(countSpawnSchedule([])).toEqual({
      immediateCount: 0,
      scheduledCount: 0,
    });
  });

  it("counts all-immediate scenarios as scheduledCount 0", () => {
    expect(
      countSpawnSchedule([
        ac("A", "RJTT", "RJFK", ["X"]),
        ac("B", "RJTT", "RJFK", ["Y"], 0),
      ])
    ).toEqual({ immediateCount: 2, scheduledCount: 0 });
  });
});

describe("validateScenarioForStart", () => {
  it("flags duplicate callsigns", () => {
    const issues = validateScenarioForStart([
      ac("SAME", "RJTT", "RJFK", []),
      ac("SAME", "RJBB", "RJFK", []),
    ]);
    expect(issues.some((s) => s.includes("Duplicate"))).toBe(true);
  });

  it("flags empty routes", () => {
    const issues = validateScenarioForStart([ac("A", "RJTT", "RJFK", [])]);
    expect(issues.some((s) => s.includes("Empty route"))).toBe(true);
  });

  it("returns empty when valid", () => {
    expect(
      validateScenarioForStart([ac("A", "RJTT", "RJFK", ["X"])]).length
    ).toBe(0);
  });

  it.each([undefined, null, 0, 1, MAX_SPAWN_TIME_SECONDS] as const)(
    "accepts spawnTime %p",
    (spawnTime) => {
      const issues = validateScenarioForStart([
        ac("A", "RJTT", "RJFK", ["X"], spawnTime),
      ]);
      expect(issues.filter((s) => s.includes("spawnTime"))).toEqual([]);
    }
  );

  it.each([-1, 1.5, MAX_SPAWN_TIME_SECONDS + 1] as const)(
    "rejects spawnTime %p",
    (spawnTime) => {
      const issues = validateScenarioForStart([
        ac("BAD", "RJTT", "RJFK", ["X"], spawnTime),
      ]);
      expect(issues.some((s) => s.includes("Invalid spawnTime"))).toBe(true);
      expect(issues.some((s) => s.includes("BAD"))).toBe(true);
      expect(
        issues.some((s) => s.includes(`0..${MAX_SPAWN_TIME_SECONDS}`))
      ).toBe(true);
    }
  );

  it.each(["5", true, NaN] as const)(
    "rejects non-integer spawnTime %p",
    (spawnTime) => {
      const bad = ac("STR", "RJTT", "RJFK", ["X"]);
      (bad as { spawnTime?: unknown }).spawnTime = spawnTime;
      const issues = validateScenarioForStart([bad]);
      expect(issues.some((s) => s.includes("Invalid spawnTime"))).toBe(true);
    }
  );

  it("lists multiple invalid callsigns separated by comma-space", () => {
    const issues = validateScenarioForStart([
      ac("BAD1", "RJTT", "RJFK", ["X"], -1),
      ac("BAD2", "RJTT", "RJFK", ["Y"], 1.5),
    ]);
    const spawnIssue = issues.find((s) => s.includes("Invalid spawnTime"));
    expect(spawnIssue).toBeDefined();
    expect(spawnIssue).toContain("BAD1, BAD2");
    expect(spawnIssue).not.toContain("BAD1BAD2");
  });
});
