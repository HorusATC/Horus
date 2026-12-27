import {
  downloadSessionReport,
  downloadSessionResource,
  fetchSessionEventsText,
  fetchSessionReport,
  fetchSessionSummary,
  readJsonUnknown,
} from "./session";
import { downloadBlob } from "@/utility/browser/downloadBlob";
import {
  SESSION_DOWNLOAD_TIMEOUT_MS,
  SESSION_SUMMARY_TIMEOUT_MS,
} from "@/utility/session/sessionRecording";

jest.mock("@/utility/browser/downloadBlob", () => ({
  downloadBlob: jest.fn(),
}));

const downloadBlobMock = downloadBlob as jest.MockedFunction<
  typeof downloadBlob
>;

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

const activeSummary = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 4,
  trackSampleCount: 20,
  eventCount: 3,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function textResponse(body: string, status: number): Response {
  return new Response(body, { status });
}

describe("readJsonUnknown", () => {
  it("returns ok for JSON text", () => {
    expect(readJsonUnknown('{"a":1}')).toEqual({
      kind: "ok",
      value: { a: 1 },
    });
  });

  it("returns error for non-JSON text", () => {
    expect(readJsonUnknown("not-json")).toEqual({ kind: "error" });
  });
});

describe("fetchSessionSummary", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns no-session for the empty fixture", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(emptySummary));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "ok",
      session: { kind: "no-session" },
    });
  });

  it("returns active for a recording summary", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(activeSummary));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", summary: activeSummary },
    });
  });

  it("returns active for unnamed scenario", async () => {
    const unnamed = { ...activeSummary, scenarioName: null };
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(unnamed));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", summary: unnamed },
    });
  });

  it("maps 500 Internal Server Error to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse("Internal Server Error", 500));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps 500 JSON body to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse('{"error":"UNEXPECTED_ERROR"}', 500));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
  });

  it("maps 404 to http-error", async () => {
    global.fetch = jest.fn().mockResolvedValue(textResponse("missing", 404));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 404 },
    });
  });

  it("maps fetch exceptions to unreachable", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network"));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps non-JSON body to invalid-response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response("not-json", { status: 200 }));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
  });

  it("maps structurally invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ bad: true }));
    await expect(fetchSessionSummary()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
  });

  it("issues only GET to /api/session/summary", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(jsonResponse(emptySummary));
    global.fetch = fetchMock;
    await fetchSessionSummary();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session/summary",
      expect.objectContaining({
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
    );
  });

  it("returns unreachable when the external signal is already aborted", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn();
    global.fetch = fetchMock;
    const signal = AbortSignal.abort();
    await expect(fetchSessionSummary(signal)).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches successfully when a live external signal is provided", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(jsonResponse(activeSummary));
    global.fetch = fetchMock;
    await expect(fetchSessionSummary(controller.signal)).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", summary: activeSummary },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });

  it("returns unreachable when the external signal aborts in flight", async () => {
    const controller = new AbortController();
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionSummary(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("returns unreachable when the summary request times out", async () => {
    const timeoutCallbacks: Array<() => void> = [];
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((
      handler: TimerHandler
    ) => {
      if (typeof handler === "function") {
        timeoutCallbacks.push(handler as () => void);
      }
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout);
    jest.spyOn(global, "clearTimeout").mockImplementation(() => undefined);

    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionSummary();
    expect(setSpy).toHaveBeenCalledWith(
      expect.any(Function),
      SESSION_SUMMARY_TIMEOUT_MS
    );
    timeoutCallbacks[0]?.();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });
});

describe("downloadSessionResource", () => {
  beforeEach(() => {
    downloadBlobMock.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("fetches summary then resource and saves with the derived filename", async () => {
    const clearSpy = jest.spyOn(global, "clearTimeout");
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockResolvedValueOnce(
        new Response("csv-body", {
          status: 200,
          headers: { "Content-Type": "text/csv;charset=UTF-8" },
        })
      );
    global.fetch = fetchMock;

    await expect(downloadSessionResource("tracks.csv")).resolves.toEqual({
      kind: "ok",
    });

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/session/summary",
      expect.objectContaining({ method: "GET" })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/session/tracks.csv",
      expect.anything()
    );
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    expect(downloadBlobMock.mock.calls[0]?.[1]).toBe(
      "horus-session-quickstart-rjtt-rnav-star-sample-20261206T102152Z-tracks.csv"
    );
    expect(clearSpy).toHaveBeenCalled();
  });

  it("propagates summary fetch failure", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("down"));
    await expect(downloadSessionResource("tracks.csv")).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("returns no-session without downloading", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(emptySummary));
    await expect(downloadSessionResource("events.jsonl")).resolves.toEqual({
      kind: "error",
      failure: { reason: "no-session" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps file 500 Internal Server Error to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockResolvedValueOnce(textResponse("Internal Server Error", 500));
    await expect(downloadSessionResource("tracks.csv")).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps file 500 JSON to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockResolvedValueOnce(textResponse('{"error":"UNEXPECTED_ERROR"}', 500));
    await expect(downloadSessionResource("tracks.csv")).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps file fetch exception to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockRejectedValueOnce(new Error("boom"));
    await expect(downloadSessionResource("events.jsonl")).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("uses only GET for session URLs", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockResolvedValueOnce(new Response("x", { status: 200 }));
    global.fetch = fetchMock;
    await downloadSessionResource("events.jsonl");
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/session/summary",
      expect.objectContaining({ method: "GET" })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/session/events.jsonl",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
      })
    );
  });

  it("returns unreachable when the file request times out", async () => {
    const timeoutCallbacks: Array<() => void> = [];
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((
      handler: TimerHandler
    ) => {
      if (typeof handler === "function") {
        timeoutCallbacks.push(handler as () => void);
      }
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout);
    jest.spyOn(global, "clearTimeout").mockImplementation(() => undefined);

    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(activeSummary))
      .mockImplementationOnce(
        (_url, init?: RequestInit) =>
          new Promise((_resolve, reject) => {
            const signal = init?.signal;
            if (signal == null) {
              return;
            }
            const onAbort = () => {
              reject(
                new DOMException("The operation was aborted.", "AbortError")
              );
            };
            if (signal.aborted) {
              onAbort();
              return;
            }
            signal.addEventListener("abort", onAbort);
          })
      );
    global.fetch = fetchMock;
    const pending = downloadSessionResource("tracks.csv");
    let downloadTimeout: (() => void) | undefined;
    for (let i = 0; i < 20 && downloadTimeout === undefined; i += 1) {
      await Promise.resolve();
      const call = setSpy.mock.calls.find(
        (entry) => entry[1] === SESSION_DOWNLOAD_TIMEOUT_MS
      );
      if (typeof call?.[0] === "function") {
        downloadTimeout = call[0] as () => void;
      }
    }
    expect(downloadTimeout).toBeDefined();
    downloadTimeout?.();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });
});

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
  operatorInputs: {
    total: 0,
    succeeded: 0,
    failed: 0,
    byPathPattern: [],
  },
  stca: {
    episodeCount: 0,
    totalAlertSeconds: 0,
    whiteAlertSeconds: 0,
    redAlertSeconds: 0,
    separationViolationSeconds: 0,
    pairs: [],
  },
  msaw: {
    episodeCount: 0,
    totalAlertSeconds: 0,
    lowSeconds: 0,
    msaSeconds: 0,
    aircraft: [],
  },
  scoring: {
    rulesVersion: "v1",
    baseScore: 100,
    score: 100,
    grade: "A",
    totalDeduction: 0,
    truncated: false,
    deductions: [
      {
        category: "STCA_WHITE_ALERT",
        count: 0,
        seconds: 0,
        pointsPerOccurrence: 2,
        pointsPerSecond: 0,
        points: 0,
      },
      {
        category: "STCA_RED_ALERT",
        count: 0,
        seconds: 0,
        pointsPerOccurrence: 5,
        pointsPerSecond: 0,
        points: 0,
      },
      {
        category: "STCA_SEPARATION_VIOLATION",
        count: 0,
        seconds: 0,
        pointsPerOccurrence: 0,
        pointsPerSecond: 1,
        points: 0,
      },
      {
        category: "MSAW_MSA",
        count: 0,
        seconds: 0,
        pointsPerOccurrence: 3,
        pointsPerSecond: 0,
        points: 0,
      },
      {
        category: "MSAW_LOW",
        count: 0,
        seconds: 0,
        pointsPerOccurrence: 6,
        pointsPerSecond: 0,
        points: 0,
      },
    ],
  },
};

const activeReport = {
  ...emptyReport,
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 4,
  distinctAircraftCount: 1,
  trackSampleCount: 4,
  eventCount: 1,
};

describe("fetchSessionReport", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns no-session for the empty fixture", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(emptyReport));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "ok",
      session: { kind: "no-session" },
    });
  });

  it("returns active for a populated report", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(activeReport));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", report: activeReport },
    });
  });

  it("returns active for unnamed scenario", async () => {
    const unnamed = { ...activeReport, scenarioName: null };
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(unnamed));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", report: unnamed },
    });
  });

  it("maps 500 Internal Server Error to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse("Internal Server Error", 500));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps 500 JSON body to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse('{"error":"UNEXPECTED_ERROR"}', 500));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
  });

  it("maps 404 to http-error", async () => {
    global.fetch = jest.fn().mockResolvedValue(textResponse("missing", 404));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 404 },
    });
  });

  it("maps fetch exceptions to unreachable", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network"));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps non-JSON body to invalid-response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response("not-json", { status: 200 }));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
  });

  it("maps structurally invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ bad: true }));
    await expect(fetchSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
  });

  it("issues only GET to /api/session/report", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(jsonResponse(emptyReport));
    global.fetch = fetchMock;
    await fetchSessionReport();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session/report",
      expect.objectContaining({
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
    );
  });

  it("returns unreachable when the external signal is already aborted", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn();
    global.fetch = fetchMock;
    await expect(fetchSessionReport(AbortSignal.abort())).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches successfully when a live external signal is provided", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(jsonResponse(activeReport));
    global.fetch = fetchMock;
    await expect(fetchSessionReport(controller.signal)).resolves.toEqual({
      kind: "ok",
      session: { kind: "active", report: activeReport },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });

  it("returns unreachable when the external signal aborts in flight", async () => {
    const controller = new AbortController();
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionReport(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("returns unreachable when the report request times out", async () => {
    const timeoutCallbacks: Array<() => void> = [];
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((
      handler: TimerHandler
    ) => {
      if (typeof handler === "function") {
        timeoutCallbacks.push(handler as () => void);
      }
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout);
    jest.spyOn(global, "clearTimeout").mockImplementation(() => undefined);

    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionReport();
    expect(setSpy).toHaveBeenCalledWith(
      expect.any(Function),
      SESSION_SUMMARY_TIMEOUT_MS
    );
    timeoutCallbacks[0]?.();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });
});

describe("fetchSessionEventsText", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns the JSONL body text", async () => {
    const body =
      '{"kind":"WEATHER_ALERT_CHANGE","simTimeSeconds":3,"callsign":"JAL512"}\n';
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(body, { status: 200 }));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "ok",
      text: body,
    });
  });

  it("returns empty text for an empty body", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response("", { status: 200 }));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "ok",
      text: "",
    });
  });

  it("maps 500 Internal Server Error to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse("Internal Server Error", 500));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps 500 JSON body to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse('{"error":"UNEXPECTED_ERROR"}', 500));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
  });

  it("maps 404 to http-error", async () => {
    global.fetch = jest.fn().mockResolvedValue(textResponse("missing", 404));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 404 },
    });
  });

  it("maps fetch exceptions to unreachable", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("network"));
    await expect(fetchSessionEventsText()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("issues only GET to /api/session/events.jsonl", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(new Response("", { status: 200 }));
    global.fetch = fetchMock;
    await fetchSessionEventsText();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session/events.jsonl",
      expect.objectContaining({
        method: "GET",
        headers: {
          Accept: "application/x-ndjson, application/json, text/plain",
        },
        cache: "no-store",
      })
    );
  });

  it("returns unreachable when the external signal is already aborted", async () => {
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn();
    global.fetch = fetchMock;
    await expect(fetchSessionEventsText(AbortSignal.abort())).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fetches successfully when a live external signal is provided", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(new Response("ok\n", { status: 200 }));
    global.fetch = fetchMock;
    await expect(fetchSessionEventsText(controller.signal)).resolves.toEqual({
      kind: "ok",
      text: "ok\n",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });

  it("returns unreachable when the external signal aborts in flight", async () => {
    const controller = new AbortController();
    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionEventsText(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("returns unreachable when the events request times out", async () => {
    const timeoutCallbacks: Array<() => void> = [];
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((
      handler: TimerHandler
    ) => {
      if (typeof handler === "function") {
        timeoutCallbacks.push(handler as () => void);
      }
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout);
    jest.spyOn(global, "clearTimeout").mockImplementation(() => undefined);

    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = fetchSessionEventsText();
    expect(setSpy).toHaveBeenCalledWith(
      expect.any(Function),
      SESSION_SUMMARY_TIMEOUT_MS
    );
    timeoutCallbacks[0]?.();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });
});

describe("downloadSessionReport", () => {
  beforeEach(() => {
    downloadBlobMock.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("re-fetches report, validates, and saves the exact response body", async () => {
    const clearSpy = jest.spyOn(global, "clearTimeout");
    const bodyText = JSON.stringify(activeReport);
    const fetchMock: jest.MockedFunction<typeof fetch> = jest
      .fn()
      .mockResolvedValue(
        new Response(bodyText, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    global.fetch = fetchMock;

    await expect(downloadSessionReport()).resolves.toEqual({ kind: "ok" });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/session/report",
      expect.objectContaining({
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      })
    );
    expect(downloadBlobMock).toHaveBeenCalledTimes(1);
    const [blob, filename] = downloadBlobMock.mock.calls[0] ?? [];
    expect(filename).toBe(
      "horus-session-quickstart-rjtt-rnav-star-sample-20261206T102152Z-report.json"
    );
    expect(blob).toBeInstanceOf(Blob);
    expect((blob as Blob).type).toBe("application/json");
    expect((blob as Blob).size).toBe(new TextEncoder().encode(bodyText).length);
    expect(clearSpy).toHaveBeenCalled();
  });

  it("returns no-session without downloading", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(emptyReport));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "no-session" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps 500 Internal Server Error to unreachable", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse("Internal Server Error", 500));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps 500 JSON to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(textResponse('{"error":"UNEXPECTED_ERROR"}', 500));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps fetch exceptions to unreachable", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("boom"));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps downloadBlob exceptions to unreachable", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(activeReport));
    downloadBlobMock.mockImplementation(() => {
      throw new Error("save-failed");
    });
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
  });

  it("maps non-JSON body to invalid-response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response("not-json", { status: 200 }));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("maps structurally invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ bad: true }));
    await expect(downloadSessionReport()).resolves.toEqual({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });

  it("returns unreachable when the report download times out", async () => {
    const timeoutCallbacks: Array<() => void> = [];
    const setSpy = jest.spyOn(global, "setTimeout").mockImplementation(((
      handler: TimerHandler
    ) => {
      if (typeof handler === "function") {
        timeoutCallbacks.push(handler as () => void);
      }
      return 0 as unknown as ReturnType<typeof setTimeout>;
    }) as unknown as typeof setTimeout);
    jest.spyOn(global, "clearTimeout").mockImplementation(() => undefined);

    const fetchMock: jest.MockedFunction<typeof fetch> = jest.fn(
      (_url, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (signal == null) {
            return;
          }
          const onAbort = () => {
            reject(
              new DOMException("The operation was aborted.", "AbortError")
            );
          };
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort);
        })
    );
    global.fetch = fetchMock;
    const pending = downloadSessionReport();
    expect(setSpy).toHaveBeenCalledWith(
      expect.any(Function),
      SESSION_DOWNLOAD_TIMEOUT_MS
    );
    timeoutCallbacks[0]?.();
    await expect(pending).resolves.toEqual({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    expect(downloadBlobMock).not.toHaveBeenCalled();
  });
});
