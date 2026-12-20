import {
  formatCountdown,
  formatRouteLabel,
  formatSimTime,
} from "./scheduledSpawnFormat";

describe("formatSimTime", () => {
  it.each([
    [0, "T+00:00"],
    [59, "T+00:59"],
    [60, "T+01:00"],
    [3599, "T+59:59"],
    [3600, "T+01:00:00"],
    [3661, "T+01:01:01"],
    [86400, "T+24:00:00"],
  ] as const)("formats %i as %s", (seconds, expected) => {
    expect(formatSimTime(seconds)).toBe(expected);
  });

  it("floors fractional seconds toward zero duration", () => {
    expect(formatSimTime(1.9)).toBe("T+00:01");
  });
});

describe("formatCountdown", () => {
  it.each([
    [0, "T-00:00"],
    [59, "T-00:59"],
    [60, "T-01:00"],
    [3599, "T-59:59"],
    [3600, "T-01:00:00"],
    [86400, "T-24:00:00"],
  ] as const)("formats %i as %s", (seconds, expected) => {
    expect(formatCountdown(seconds)).toBe(expected);
  });

  it("clamps negatives to T-00:00", () => {
    expect(formatCountdown(-1)).toBe("T-00:00");
    expect(formatCountdown(-3600)).toBe("T-00:00");
  });
});

describe("formatRouteLabel", () => {
  it("joins origin and destination with an arrow", () => {
    expect(formatRouteLabel("RJAA", "RJTT")).toBe("RJAA→RJTT");
  });

  it("returns only the present side when the other is missing", () => {
    expect(formatRouteLabel("RJAA", null)).toBe("RJAA");
    expect(formatRouteLabel("RJAA", undefined)).toBe("RJAA");
    expect(formatRouteLabel("RJAA", "")).toBe("RJAA");
    expect(formatRouteLabel("RJAA", "  ")).toBe("RJAA");
    expect(formatRouteLabel(null, "RJTT")).toBe("RJTT");
    expect(formatRouteLabel(undefined, "RJTT")).toBe("RJTT");
    expect(formatRouteLabel("", "RJTT")).toBe("RJTT");
    expect(formatRouteLabel("  ", "RJTT")).toBe("RJTT");
  });

  it("returns empty when both sides are missing", () => {
    expect(formatRouteLabel(null, null)).toBe("");
    expect(formatRouteLabel(undefined, undefined)).toBe("");
    expect(formatRouteLabel("", "")).toBe("");
    expect(formatRouteLabel("  ", "  ")).toBe("");
    expect(formatRouteLabel(null, "")).toBe("");
    expect(formatRouteLabel("", null)).toBe("");
  });

  it("trims whitespace on both sides", () => {
    expect(formatRouteLabel(" RJAA ", " RJTT ")).toBe("RJAA→RJTT");
  });
});
