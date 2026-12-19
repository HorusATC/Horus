import {
  canDownload,
  describeSessionFailure,
  formatSimTime,
  formatStartedAtUtc,
  isRewriteUnreachable,
  parseSessionSummary,
  sessionDownloadFilename,
  type ActiveSessionSummary,
  type SessionPanelState,
} from "./sessionRecording";

const LIMITS = {
  maxTrackSamples: 720000,
  maxEvents: 100000,
  maxBodyBytes: 65536,
};

const emptySummary = {
  scenarioName: null,
  startedAtUtc: null,
  simTimeSeconds: 0,
  trackSampleCount: 0,
  eventCount: 0,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

const loadedEmptyTracks = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 0,
  trackSampleCount: 0,
  eventCount: 1,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

const afterRun = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 4,
  trackSampleCount: 20,
  eventCount: 3,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

const unnamedScenario = {
  scenarioName: null,
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 0,
  trackSampleCount: 0,
  eventCount: 1,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

const activeSummary: ActiveSessionSummary = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 4,
  trackSampleCount: 20,
  eventCount: 3,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

describe("parseSessionSummary", () => {
  it("accepts the empty (no load) fixture as no-session", () => {
    expect(parseSessionSummary(emptySummary)).toEqual({ kind: "no-session" });
  });

  it("accepts load-with-empty-tracks as active", () => {
    expect(parseSessionSummary(loadedEmptyTracks)).toEqual({
      kind: "active",
      summary: loadedEmptyTracks,
    });
  });

  it("accepts the after-run fixture as active", () => {
    expect(parseSessionSummary(afterRun)).toEqual({
      kind: "active",
      summary: afterRun,
    });
  });

  it("accepts scenarioName null with startedAtUtc string as active", () => {
    expect(parseSessionSummary(unnamedScenario)).toEqual({
      kind: "active",
      summary: unnamedScenario,
    });
  });

  it("accepts unknown extra keys", () => {
    expect(parseSessionSummary({ ...afterRun, futureField: "ok" })).toEqual({
      kind: "active",
      summary: afterRun,
    });
  });

  it.each([
    ["negative trackSampleCount", { ...afterRun, trackSampleCount: -1 }],
    ["fractional trackSampleCount", { ...afterRun, trackSampleCount: 1.5 }],
    ["string trackSampleCount", { ...afterRun, trackSampleCount: "1" }],
    ["missing trackSampleCount", { ...afterRun, trackSampleCount: undefined }],
    ["NaN eventCount", { ...afterRun, eventCount: Number.NaN }],
    [
      "Infinity simTimeSeconds",
      { ...afterRun, simTimeSeconds: Number.POSITIVE_INFINITY },
    ],
    ["boolean droppedEvents", { ...afterRun, droppedEvents: false }],
    [
      "startedAtUtc null with scenarioName string",
      { ...emptySummary, scenarioName: "x" },
    ],
    [
      "startedAtUtc neither null nor date",
      { ...afterRun, startedAtUtc: "soon" },
    ],
    ["startedAtUtc number", { ...afterRun, startedAtUtc: 20261206 }],
    ["numeric scenarioName", { ...afterRun, scenarioName: 1 }],
    ["missing limits", { ...afterRun, limits: undefined }],
    [
      "limits maxTrackSamples zero",
      { ...afterRun, limits: { ...LIMITS, maxTrackSamples: 0 } },
    ],
    [
      "limits maxEvents negative",
      { ...afterRun, limits: { ...LIMITS, maxEvents: -1 } },
    ],
    [
      "limits maxBodyBytes fractional",
      { ...afterRun, limits: { ...LIMITS, maxBodyBytes: 1.5 } },
    ],
    [
      "limits maxBodyBytes missing only",
      {
        ...afterRun,
        limits: { maxTrackSamples: 1, maxEvents: 1 },
      },
    ],
    ["array body", []],
    ["null body", null],
    ["string body", "nope"],
  ])("rejects %s", (_label, value) => {
    expect(parseSessionSummary(value)).toBeNull();
  });

  it("rejects startedAtUtc that lacks the ISO date-time prefix", () => {
    expect(
      parseSessionSummary({
        ...afterRun,
        startedAtUtc: "2026/12/06 10:21:52Z",
      })
    ).toBeNull();
  });
});

describe("canDownload", () => {
  const recording: SessionPanelState = {
    kind: "recording",
    summary: { ...activeSummary, trackSampleCount: 0, eventCount: 1 },
  };

  it("disables CSV when track samples are zero", () => {
    expect(canDownload(recording, "tracks.csv")).toBe(false);
  });

  it("enables JSONL when events exist even if tracks are empty", () => {
    expect(canDownload(recording, "events.jsonl")).toBe(true);
  });

  it("disables both for non-recording states", () => {
    expect(canDownload({ kind: "loading" }, "tracks.csv")).toBe(false);
    expect(canDownload({ kind: "no-session" }, "events.jsonl")).toBe(false);
  });
});

describe("describeSessionFailure", () => {
  it("maps each failure reason", () => {
    expect(describeSessionFailure({ reason: "unreachable" })).toBe(
      "BACKEND UNREACHABLE"
    );
    expect(describeSessionFailure({ reason: "http-error", status: 404 })).toBe(
      "BACKEND ERROR (HTTP 404)"
    );
    expect(describeSessionFailure({ reason: "invalid-response" })).toBe(
      "UNEXPECTED RESPONSE"
    );
    expect(describeSessionFailure({ reason: "no-session" })).toBe("NO SESSION");
  });
});

describe("isRewriteUnreachable", () => {
  it("is true only for 500 with Internal Server Error body", () => {
    expect(isRewriteUnreachable(500, "Internal Server Error")).toBe(true);
    expect(isRewriteUnreachable(500, "  Internal Server Error  ")).toBe(true);
  });

  it("is false for 500 with JSON body", () => {
    expect(isRewriteUnreachable(500, '{"error":"UNEXPECTED_ERROR"}')).toBe(
      false
    );
  });

  it("is false for other statuses", () => {
    expect(isRewriteUnreachable(502, "Internal Server Error")).toBe(false);
    expect(isRewriteUnreachable(404, "Internal Server Error")).toBe(false);
  });
});

describe("formatSimTime", () => {
  it.each([
    [0, "00:00:00"],
    [4, "00:00:04"],
    [59, "00:00:59"],
    [60, "00:01:00"],
    [3599, "00:59:59"],
    [3600, "01:00:00"],
    [86399, "23:59:59"],
  ])("%i -> %s", (seconds, expected) => {
    expect(formatSimTime(seconds)).toBe(expected);
  });
});

describe("formatStartedAtUtc", () => {
  it("drops nanoseconds", () => {
    expect(formatStartedAtUtc("2026-12-06T10:21:52.474516544Z")).toBe(
      "10:21:52Z"
    );
  });

  it("handles timestamps without fractional seconds", () => {
    expect(formatStartedAtUtc("2026-12-06T10:21:52Z")).toBe("10:21:52Z");
  });

  it("returns an em dash when the time fragment is absent", () => {
    expect(formatStartedAtUtc("not-a-timestamp")).toBe("—");
  });
});

describe("sessionDownloadFilename", () => {
  it.each([
    [
      "Quickstart RJTT RNAV STAR Sample",
      "horus-session-quickstart-rjtt-rnav-star-sample-20261206T102152Z-tracks.csv",
    ],
    ["ABC!!!DEF", "horus-session-abc-def-20261206T102152Z-tracks.csv"],
    [null, "horus-session-scenario-20261206T102152Z-tracks.csv"],
    ["日本語のみ", "horus-session-scenario-20261206T102152Z-tracks.csv"],
    ["", "horus-session-scenario-20261206T102152Z-tracks.csv"],
    [
      "---leading-and-trailing---",
      "horus-session-leading-and-trailing-20261206T102152Z-tracks.csv",
    ],
    ["-only-edges-", "horus-session-only-edges-20261206T102152Z-tracks.csv"],
    [
      "keep-mid--dash",
      "horus-session-keep-mid-dash-20261206T102152Z-tracks.csv",
    ],
  ])("slug for %j", (scenarioName, expected) => {
    expect(
      sessionDownloadFilename({ ...activeSummary, scenarioName }, "tracks.csv")
    ).toBe(expected);
  });

  it("truncates slug to 40 characters", () => {
    const long = "a".repeat(50);
    const name = sessionDownloadFilename(
      { ...activeSummary, scenarioName: long },
      "tracks.csv"
    );
    expect(name).toBe(
      `horus-session-${"a".repeat(40)}-20261206T102152Z-tracks.csv`
    );
  });

  it("uses events.jsonl suffix", () => {
    expect(sessionDownloadFilename(activeSummary, "events.jsonl")).toBe(
      "horus-session-quickstart-rjtt-rnav-star-sample-20261206T102152Z-events.jsonl"
    );
  });

  it("falls back when startedAtUtc lacks a date-time stamp", () => {
    expect(
      sessionDownloadFilename(
        { ...activeSummary, startedAtUtc: "not-iso" },
        "tracks.csv"
      )
    ).toBe(
      "horus-session-quickstart-rjtt-rnav-star-sample-00000000T000000Z-tracks.csv"
    );
  });
});
