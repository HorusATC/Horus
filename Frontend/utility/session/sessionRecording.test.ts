import {
  canDownload,
  canDownloadReport,
  describeSessionFailure,
  formatSimTime,
  formatStartedAtUtc,
  isRewriteUnreachable,
  parseSessionReport,
  parseSessionSummary,
  sessionDownloadFilename,
  sessionReportFilename,
  type ActiveSessionReport,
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

const emptyOperatorInputs = {
  total: 0,
  succeeded: 0,
  failed: 0,
  byPathPattern: [] as Array<{
    pathPattern: string;
    count: number;
    succeeded: number;
    failed: number;
  }>,
};

const emptyStca = {
  episodeCount: 0,
  totalAlertSeconds: 0,
  whiteAlertSeconds: 0,
  redAlertSeconds: 0,
  separationViolationSeconds: 0,
  pairs: [] as Array<{
    callsignA: string;
    callsignB: string;
    episodeCount: number;
    totalAlertSeconds: number;
    whiteAlertSeconds: number;
    redAlertSeconds: number;
    separationViolationSeconds: number;
    maxAlertLevel: "WHITE_CONFLICT" | "RED_CONFLICT";
    firstSimTimeSeconds: number;
    lastSimTimeSeconds: number;
    activeAtEnd: boolean;
  }>,
};

const emptyScoring = {
  rulesVersion: "v1",
  baseScore: 100,
  score: 100,
  grade: "A" as const,
  totalDeduction: 0,
  truncated: false,
  deductions: [
    {
      category: "STCA_WHITE_ALERT" as const,
      count: 0,
      seconds: 0,
      pointsPerOccurrence: 2,
      pointsPerSecond: 0,
      points: 0,
    },
    {
      category: "STCA_RED_ALERT" as const,
      count: 0,
      seconds: 0,
      pointsPerOccurrence: 5,
      pointsPerSecond: 0,
      points: 0,
    },
    {
      category: "STCA_SEPARATION_VIOLATION" as const,
      count: 0,
      seconds: 0,
      pointsPerOccurrence: 0,
      pointsPerSecond: 1,
      points: 0,
    },
    {
      category: "MSAW_MSA" as const,
      count: 0,
      seconds: 0,
      pointsPerOccurrence: 3,
      pointsPerSecond: 0,
      points: 0,
    },
    {
      category: "MSAW_LOW" as const,
      count: 0,
      seconds: 0,
      pointsPerOccurrence: 6,
      pointsPerSecond: 0,
      points: 0,
    },
  ],
};

const emptyMsaw = {
  episodeCount: 0,
  totalAlertSeconds: 0,
  lowSeconds: 0,
  msaSeconds: 0,
  aircraft: [] as Array<{
    callsign: string;
    episodeCount: number;
    totalAlertSeconds: number;
    lowSeconds: number;
    msaSeconds: number;
    firstSimTimeSeconds: number;
    lastSimTimeSeconds: number;
    activeAtEnd: boolean;
  }>,
};

const emptyWeather = {
  episodeCount: 0,
  insideEpisodeCount: 0,
  predictedOnlyEpisodeCount: 0,
  totalAlertSeconds: 0,
  insideSeconds: 0,
  predictedSeconds: 0,
  peakIntensity: null as "MODERATE" | "HEAVY" | "EXTREME" | null,
  aircraft: [] as Array<{
    callsign: string;
    episodeCount: number;
    insideEpisodeCount: number;
    predictedOnlyEpisodeCount: number;
    totalAlertSeconds: number;
    insideSeconds: number;
    predictedSeconds: number;
    peakIntensity: "MODERATE" | "HEAVY" | "EXTREME";
    firstSimTimeSeconds: number;
    lastSimTimeSeconds: number;
    activeAtEnd: boolean;
  }>,
};

const emptyReport = {
  scenarioName: null,
  startedAtUtc: null,
  simTimeSeconds: 0,
  distinctAircraftCount: 0,
  trackSampleCount: 0,
  eventCount: 0,
  truncated: false,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  operatorInputs: emptyOperatorInputs,
  stca: emptyStca,
  msaw: emptyMsaw,
  scoring: emptyScoring,
};

const activeReport: ActiveSessionReport = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 12,
  distinctAircraftCount: 2,
  trackSampleCount: 24,
  eventCount: 5,
  truncated: false,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  operatorInputs: {
    total: 3,
    succeeded: 2,
    failed: 1,
    byPathPattern: [
      {
        pathPattern: "/api/aircraft/control/{callsign}",
        count: 2,
        succeeded: 2,
        failed: 0,
      },
      {
        pathPattern: "/api/scenario/load",
        count: 1,
        succeeded: 0,
        failed: 1,
      },
    ],
  },
  stca: {
    episodeCount: 1,
    totalAlertSeconds: 4,
    whiteAlertSeconds: 3,
    redAlertSeconds: 1,
    separationViolationSeconds: 0,
    pairs: [
      {
        callsignA: "ANA123",
        callsignB: "JAL456",
        episodeCount: 1,
        totalAlertSeconds: 4,
        whiteAlertSeconds: 3,
        redAlertSeconds: 1,
        separationViolationSeconds: 0,
        maxAlertLevel: "RED_CONFLICT",
        firstSimTimeSeconds: 2,
        lastSimTimeSeconds: 5,
        activeAtEnd: true,
      },
    ],
  },
  msaw: {
    episodeCount: 1,
    totalAlertSeconds: 2,
    lowSeconds: 1,
    msaSeconds: 1,
    aircraft: [
      {
        callsign: "ANA123",
        episodeCount: 1,
        totalAlertSeconds: 2,
        lowSeconds: 1,
        msaSeconds: 1,
        firstSimTimeSeconds: 8,
        lastSimTimeSeconds: 9,
        activeAtEnd: false,
      },
    ],
  },
  weather: {
    episodeCount: 1,
    insideEpisodeCount: 1,
    predictedOnlyEpisodeCount: 0,
    totalAlertSeconds: 30,
    insideSeconds: 20,
    predictedSeconds: 10,
    peakIntensity: "HEAVY" as const,
    aircraft: [
      {
        callsign: "JAL512",
        episodeCount: 1,
        insideEpisodeCount: 1,
        predictedOnlyEpisodeCount: 0,
        totalAlertSeconds: 30,
        insideSeconds: 20,
        predictedSeconds: 10,
        peakIntensity: "HEAVY" as const,
        firstSimTimeSeconds: 3,
        lastSimTimeSeconds: 32,
        activeAtEnd: true,
      },
    ],
  },
  scoring: emptyScoring,
};

describe("parseSessionReport", () => {
  it("accepts the empty (no load) fixture as no-session", () => {
    expect(parseSessionReport(emptyReport)).toEqual({ kind: "no-session" });
  });

  it("accepts a populated active report", () => {
    expect(parseSessionReport(activeReport)).toEqual({
      kind: "active",
      report: activeReport,
    });
  });

  it("accepts reports without weather from older backends", () => {
    const withoutWeather = { ...activeReport };
    delete withoutWeather.weather;
    expect(parseSessionReport(withoutWeather)).toEqual({
      kind: "active",
      report: { ...withoutWeather, weather: undefined },
    });
  });

  it("accepts empty weather with null peakIntensity", () => {
    const withEmptyWeather = { ...activeReport, weather: emptyWeather };
    expect(parseSessionReport(withEmptyWeather)).toEqual({
      kind: "active",
      report: withEmptyWeather,
    });
  });

  it.each(["MODERATE", "HEAVY", "EXTREME"] as const)(
    "accepts weather peakIntensity %s",
    (peakIntensity) => {
      const withPeak = {
        ...activeReport,
        weather: {
          ...activeReport.weather!,
          peakIntensity,
          aircraft: [{ ...activeReport.weather!.aircraft[0], peakIntensity }],
        },
      };
      expect(parseSessionReport(withPeak)).toEqual({
        kind: "active",
        report: withPeak,
      });
    }
  );

  it("accepts scenarioName null with startedAtUtc string as active", () => {
    const unnamed = { ...activeReport, scenarioName: null };
    expect(parseSessionReport(unnamed)).toEqual({
      kind: "active",
      report: unnamed,
    });
  });

  it("accepts unknown extra keys", () => {
    expect(parseSessionReport({ ...activeReport, futureField: "ok" })).toEqual({
      kind: "active",
      report: activeReport,
    });
  });

  it("accepts WHITE_CONFLICT maxAlertLevel", () => {
    const white = {
      ...activeReport,
      stca: {
        ...activeReport.stca,
        pairs: [
          {
            ...activeReport.stca.pairs[0],
            maxAlertLevel: "WHITE_CONFLICT" as const,
            activeAtEnd: false,
          },
        ],
      },
    };
    expect(parseSessionReport(white)).toEqual({
      kind: "active",
      report: white,
    });
  });

  it.each(["A", "B", "C", "D", "F"] as const)(
    "accepts scoring grade %s",
    (grade) => {
      const graded = {
        ...activeReport,
        scoring: { ...emptyScoring, grade },
      };
      expect(parseSessionReport(graded)).toEqual({
        kind: "active",
        report: graded,
      });
    }
  );

  it("accepts a non-zero scoring deduction row", () => {
    const deductions = emptyScoring.deductions.map((row, index) =>
      index === 0 ? { ...row, count: 2, points: 4 } : row
    );
    const scored = {
      ...activeReport,
      scoring: {
        ...emptyScoring,
        score: 96,
        totalDeduction: 4,
        deductions,
      },
    };
    expect(parseSessionReport(scored)).toEqual({
      kind: "active",
      report: scored,
    });
  });

  it.each([
    ["array body", []],
    ["null body", null],
    ["string body", "nope"],
    [
      "negative distinctAircraftCount",
      { ...activeReport, distinctAircraftCount: -1 },
    ],
    ["fractional eventCount", { ...activeReport, eventCount: 1.5 }],
    ["string trackSampleCount", { ...activeReport, trackSampleCount: "1" }],
    ["missing truncated", { ...activeReport, truncated: undefined }],
    ["string truncated", { ...activeReport, truncated: "false" }],
    ["numeric scenarioName", { ...activeReport, scenarioName: 1 }],
    [
      "startedAtUtc null with scenarioName string",
      { ...emptyReport, scenarioName: "x" },
    ],
    ["startedAtUtc soon", { ...activeReport, startedAtUtc: "soon" }],
    ["startedAtUtc number", { ...activeReport, startedAtUtc: 20261206 }],
    [
      "startedAtUtc object that stringifies to ISO",
      {
        ...activeReport,
        startedAtUtc: {
          toString: () => "2026-12-06T10:21:52Z",
        },
      },
    ],
    [
      "startedAtUtc lacking ISO prefix",
      { ...activeReport, startedAtUtc: "2026/12/06 10:21:52Z" },
    ],
    ["operatorInputs null", { ...activeReport, operatorInputs: null }],
    [
      "operatorInputs byPathPattern not array",
      {
        ...activeReport,
        operatorInputs: { ...emptyOperatorInputs, byPathPattern: {} },
      },
    ],
    [
      "pathPattern row missing count",
      {
        ...activeReport,
        operatorInputs: {
          ...emptyOperatorInputs,
          total: 1,
          byPathPattern: [{ pathPattern: "/x", succeeded: 1, failed: 0 }],
        },
      },
    ],
    [
      "pathPattern non-string",
      {
        ...activeReport,
        operatorInputs: {
          ...emptyOperatorInputs,
          total: 1,
          byPathPattern: [
            { pathPattern: 1, count: 1, succeeded: 1, failed: 0 },
          ],
        },
      },
    ],
    ["stca null", { ...activeReport, stca: null }],
    [
      "stca pairs not array",
      { ...activeReport, stca: { ...emptyStca, pairs: {} } },
    ],
    [
      "stca pair empty callsignA",
      {
        ...activeReport,
        stca: {
          ...emptyStca,
          episodeCount: 1,
          pairs: [{ ...activeReport.stca.pairs[0], callsignA: "" }],
        },
      },
    ],
    [
      "stca pair invalid maxAlertLevel",
      {
        ...activeReport,
        stca: {
          ...emptyStca,
          episodeCount: 1,
          pairs: [{ ...activeReport.stca.pairs[0], maxAlertLevel: "SAFE" }],
        },
      },
    ],
    [
      "stca pair non-boolean activeAtEnd",
      {
        ...activeReport,
        stca: {
          ...emptyStca,
          episodeCount: 1,
          pairs: [{ ...activeReport.stca.pairs[0], activeAtEnd: 1 }],
        },
      },
    ],
    ["msaw null", { ...activeReport, msaw: null }],
    ["scoring null", { ...activeReport, scoring: null }],
    ["scoring undefined", { ...activeReport, scoring: undefined }],
    ["scoring string", { ...activeReport, scoring: "v1" }],
    ["scoring array", { ...activeReport, scoring: [] }],
    [
      "scoring missing rulesVersion",
      {
        ...activeReport,
        scoring: { ...emptyScoring, rulesVersion: undefined },
      },
    ],
    [
      "scoring numeric rulesVersion",
      { ...activeReport, scoring: { ...emptyScoring, rulesVersion: 1 } },
    ],
    [
      "scoring missing baseScore",
      { ...activeReport, scoring: { ...emptyScoring, baseScore: undefined } },
    ],
    [
      "scoring negative baseScore",
      { ...activeReport, scoring: { ...emptyScoring, baseScore: -1 } },
    ],
    [
      "scoring fractional baseScore",
      { ...activeReport, scoring: { ...emptyScoring, baseScore: 100.5 } },
    ],
    [
      "scoring string baseScore",
      { ...activeReport, scoring: { ...emptyScoring, baseScore: "100" } },
    ],
    [
      "scoring missing score",
      { ...activeReport, scoring: { ...emptyScoring, score: undefined } },
    ],
    [
      "scoring negative score",
      { ...activeReport, scoring: { ...emptyScoring, score: -1 } },
    ],
    [
      "scoring fractional score",
      { ...activeReport, scoring: { ...emptyScoring, score: 99.5 } },
    ],
    [
      "scoring string score",
      { ...activeReport, scoring: { ...emptyScoring, score: "100" } },
    ],
    [
      "scoring missing grade",
      { ...activeReport, scoring: { ...emptyScoring, grade: undefined } },
    ],
    [
      "scoring invalid grade",
      { ...activeReport, scoring: { ...emptyScoring, grade: "E" } },
    ],
    [
      "scoring lowercase grade",
      { ...activeReport, scoring: { ...emptyScoring, grade: "a" } },
    ],
    [
      "scoring numeric grade",
      { ...activeReport, scoring: { ...emptyScoring, grade: 1 } },
    ],
    [
      "scoring missing totalDeduction",
      {
        ...activeReport,
        scoring: { ...emptyScoring, totalDeduction: undefined },
      },
    ],
    [
      "scoring negative totalDeduction",
      { ...activeReport, scoring: { ...emptyScoring, totalDeduction: -1 } },
    ],
    [
      "scoring fractional totalDeduction",
      { ...activeReport, scoring: { ...emptyScoring, totalDeduction: 1.5 } },
    ],
    [
      "scoring string totalDeduction",
      { ...activeReport, scoring: { ...emptyScoring, totalDeduction: "0" } },
    ],
    [
      "scoring missing truncated",
      { ...activeReport, scoring: { ...emptyScoring, truncated: undefined } },
    ],
    [
      "scoring string truncated",
      { ...activeReport, scoring: { ...emptyScoring, truncated: "false" } },
    ],
    [
      "scoring numeric truncated",
      { ...activeReport, scoring: { ...emptyScoring, truncated: 0 } },
    ],
    [
      "scoring missing deductions",
      { ...activeReport, scoring: { ...emptyScoring, deductions: undefined } },
    ],
    [
      "scoring deductions not array",
      { ...activeReport, scoring: { ...emptyScoring, deductions: {} } },
    ],
    [
      "scoring deductions length 4",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: emptyScoring.deductions.slice(0, 4),
        },
      },
    ],
    [
      "scoring deductions length 6",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [...emptyScoring.deductions, emptyScoring.deductions[0]],
        },
      },
    ],
    [
      "scoring deductions wrong order",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [...emptyScoring.deductions].reverse(),
        },
      },
    ],
    [
      "scoring deduction null row",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [null, ...emptyScoring.deductions.slice(1)],
        },
      },
    ],
    [
      "scoring deduction undefined row",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [undefined, ...emptyScoring.deductions.slice(1)],
        },
      },
    ],
    [
      "scoring deduction not object",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: ["STCA_WHITE_ALERT", ...emptyScoring.deductions.slice(1)],
        },
      },
    ],
    [
      "scoring deduction invalid category",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], category: "UNKNOWN" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction numeric category",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], category: 1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction missing count",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], count: undefined },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction negative count",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], count: -1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction fractional count",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], count: 1.5 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction string count",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], count: "0" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction negative seconds",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], seconds: -1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction fractional seconds",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], seconds: 0.5 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction string seconds",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], seconds: "0" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction missing seconds",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], seconds: undefined },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction negative pointsPerOccurrence",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerOccurrence: -1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction string pointsPerOccurrence",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerOccurrence: "2" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction missing pointsPerOccurrence",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerOccurrence: undefined },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction fractional pointsPerOccurrence",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerOccurrence: 2.5 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction negative pointsPerSecond",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerSecond: -1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction string pointsPerSecond",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerSecond: "0" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction missing pointsPerSecond",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerSecond: undefined },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction fractional pointsPerSecond",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], pointsPerSecond: 0.5 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction negative points",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], points: -1 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction string points",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], points: "0" },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction missing points",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], points: undefined },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction fractional points",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], points: 0.5 },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "scoring deduction NaN count",
      {
        ...activeReport,
        scoring: {
          ...emptyScoring,
          deductions: [
            { ...emptyScoring.deductions[0], count: Number.NaN },
            ...emptyScoring.deductions.slice(1),
          ],
        },
      },
    ],
    [
      "msaw aircraft not array",
      { ...activeReport, msaw: { ...emptyMsaw, aircraft: {} } },
    ],
    [
      "msaw aircraft empty callsign",
      {
        ...activeReport,
        msaw: {
          ...emptyMsaw,
          episodeCount: 1,
          aircraft: [{ ...activeReport.msaw.aircraft[0], callsign: "" }],
        },
      },
    ],
    [
      "msaw aircraft non-boolean activeAtEnd",
      {
        ...activeReport,
        msaw: {
          ...emptyMsaw,
          episodeCount: 1,
          aircraft: [{ ...activeReport.msaw.aircraft[0], activeAtEnd: "yes" }],
        },
      },
    ],
    [
      "operatorInputs negative total",
      {
        ...activeReport,
        operatorInputs: { ...emptyOperatorInputs, total: -1 },
      },
    ],
    [
      "operatorInputs negative succeeded",
      {
        ...activeReport,
        operatorInputs: { ...emptyOperatorInputs, succeeded: -1 },
      },
    ],
    [
      "operatorInputs negative failed",
      {
        ...activeReport,
        operatorInputs: { ...emptyOperatorInputs, failed: -1 },
      },
    ],
    [
      "stca negative episodeCount",
      { ...activeReport, stca: { ...emptyStca, episodeCount: -1 } },
    ],
    [
      "stca negative totalAlertSeconds",
      { ...activeReport, stca: { ...emptyStca, totalAlertSeconds: -1 } },
    ],
    [
      "stca negative whiteAlertSeconds",
      { ...activeReport, stca: { ...emptyStca, whiteAlertSeconds: -1 } },
    ],
    [
      "stca negative redAlertSeconds",
      { ...activeReport, stca: { ...emptyStca, redAlertSeconds: -1 } },
    ],
    [
      "stca negative separationViolationSeconds",
      {
        ...activeReport,
        stca: { ...emptyStca, separationViolationSeconds: -1 },
      },
    ],
    [
      "msaw negative episodeCount",
      { ...activeReport, msaw: { ...emptyMsaw, episodeCount: -1 } },
    ],
    [
      "msaw negative totalAlertSeconds",
      { ...activeReport, msaw: { ...emptyMsaw, totalAlertSeconds: -1 } },
    ],
    [
      "msaw negative lowSeconds",
      { ...activeReport, msaw: { ...emptyMsaw, lowSeconds: -1 } },
    ],
    [
      "msaw negative msaSeconds",
      { ...activeReport, msaw: { ...emptyMsaw, msaSeconds: -1 } },
    ],
    [
      "stca pair callsignA object with length",
      {
        ...activeReport,
        stca: {
          ...emptyStca,
          episodeCount: 1,
          pairs: [{ ...activeReport.stca.pairs[0], callsignA: { length: 1 } }],
        },
      },
    ],
    [
      "pathPattern row null",
      {
        ...activeReport,
        operatorInputs: {
          ...emptyOperatorInputs,
          total: 1,
          byPathPattern: [null],
        },
      },
    ],
    [
      "pathPattern row undefined",
      {
        ...activeReport,
        operatorInputs: {
          ...emptyOperatorInputs,
          total: 1,
          byPathPattern: [undefined],
        },
      },
    ],
    [
      "stca pair undefined entry",
      {
        ...activeReport,
        stca: { ...emptyStca, episodeCount: 1, pairs: [undefined] },
      },
    ],
    [
      "msaw aircraft null entry",
      {
        ...activeReport,
        msaw: { ...emptyMsaw, episodeCount: 1, aircraft: [null] },
      },
    ],
    [
      "msaw aircraft undefined entry",
      {
        ...activeReport,
        msaw: { ...emptyMsaw, episodeCount: 1, aircraft: [undefined] },
      },
    ],
    [
      "stca pair negative firstSimTimeSeconds",
      {
        ...activeReport,
        stca: {
          ...emptyStca,
          episodeCount: 1,
          pairs: [{ ...activeReport.stca.pairs[0], firstSimTimeSeconds: -1 }],
        },
      },
    ],
    [
      "msaw aircraft negative lastSimTimeSeconds",
      {
        ...activeReport,
        msaw: {
          ...emptyMsaw,
          episodeCount: 1,
          aircraft: [
            { ...activeReport.msaw.aircraft[0], lastSimTimeSeconds: -1 },
          ],
        },
      },
    ],
    [
      "pathPattern row not object",
      {
        ...activeReport,
        operatorInputs: {
          ...emptyOperatorInputs,
          total: 1,
          byPathPattern: ["nope"],
        },
      },
    ],
    [
      "stca pair not object",
      {
        ...activeReport,
        stca: { ...emptyStca, episodeCount: 1, pairs: [null] },
      },
    ],
    [
      "msaw aircraft not object",
      {
        ...activeReport,
        msaw: { ...emptyMsaw, episodeCount: 1, aircraft: [1] },
      },
    ],
    ["weather null", { ...activeReport, weather: null }],
    ["weather string", { ...activeReport, weather: "nope" }],
    [
      "weather negative episodeCount",
      { ...activeReport, weather: { ...emptyWeather, episodeCount: -1 } },
    ],
    [
      "weather negative insideEpisodeCount",
      {
        ...activeReport,
        weather: { ...emptyWeather, insideEpisodeCount: -1 },
      },
    ],
    [
      "weather negative predictedOnlyEpisodeCount",
      {
        ...activeReport,
        weather: { ...emptyWeather, predictedOnlyEpisodeCount: -1 },
      },
    ],
    [
      "weather negative totalAlertSeconds",
      {
        ...activeReport,
        weather: { ...emptyWeather, totalAlertSeconds: -1 },
      },
    ],
    [
      "weather negative insideSeconds",
      { ...activeReport, weather: { ...emptyWeather, insideSeconds: -1 } },
    ],
    [
      "weather negative predictedSeconds",
      {
        ...activeReport,
        weather: { ...emptyWeather, predictedSeconds: -1 },
      },
    ],
    [
      "weather invalid peakIntensity",
      {
        ...activeReport,
        weather: { ...emptyWeather, peakIntensity: "LIGHT" },
      },
    ],
    [
      "weather peakIntensity undefined",
      {
        ...activeReport,
        weather: { ...emptyWeather, peakIntensity: undefined },
      },
    ],
    [
      "weather aircraft not array",
      { ...activeReport, weather: { ...emptyWeather, aircraft: {} } },
    ],
    [
      "weather aircraft null entry",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [null],
        },
      },
    ],
    [
      "weather aircraft undefined entry",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [undefined],
        },
      },
    ],
    [
      "weather aircraft empty callsign",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              callsign: "",
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative episodeCount",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              episodeCount: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative insideEpisodeCount",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              insideEpisodeCount: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative predictedOnlyEpisodeCount",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              predictedOnlyEpisodeCount: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative totalAlertSeconds",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              totalAlertSeconds: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative insideSeconds",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              insideSeconds: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative predictedSeconds",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              predictedSeconds: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative firstSimTimeSeconds",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              firstSimTimeSeconds: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft negative lastSimTimeSeconds",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              lastSimTimeSeconds: -1,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft null peakIntensity",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              peakIntensity: null,
            },
          ],
        },
      },
    ],
    [
      "weather aircraft non-boolean activeAtEnd",
      {
        ...activeReport,
        weather: {
          ...emptyWeather,
          episodeCount: 1,
          peakIntensity: "HEAVY",
          aircraft: [
            {
              ...activeReport.weather!.aircraft[0],
              activeAtEnd: "yes",
            },
          ],
        },
      },
    ],
  ])("rejects %s", (_label, value) => {
    expect(parseSessionReport(value)).toBeNull();
  });
});

describe("canDownloadReport", () => {
  it("is true only while recording", () => {
    expect(
      canDownloadReport({ kind: "recording", summary: activeSummary })
    ).toBe(true);
    expect(canDownloadReport({ kind: "loading" })).toBe(false);
    expect(canDownloadReport({ kind: "no-session" })).toBe(false);
    expect(
      canDownloadReport({
        kind: "unavailable",
        failure: { reason: "unreachable" },
      })
    ).toBe(false);
  });
});

describe("sessionReportFilename", () => {
  it("uses report.json suffix and scenario slug", () => {
    expect(sessionReportFilename(activeReport)).toBe(
      "horus-session-quickstart-rjtt-rnav-star-sample-20261206T102152Z-report.json"
    );
  });

  it("uses scenario slug when scenarioName is null", () => {
    expect(sessionReportFilename({ ...activeReport, scenarioName: null })).toBe(
      "horus-session-scenario-20261206T102152Z-report.json"
    );
  });
});
