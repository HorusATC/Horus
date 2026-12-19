import { downloadSessionResource, fetchSessionSummary } from "./session";
import { downloadBlob } from "@/utility/browser/downloadBlob";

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

describe("fetchSessionSummary", () => {
  afterEach(() => {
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
      expect.objectContaining({ method: "GET" })
    );
  });
});

describe("downloadSessionResource", () => {
  beforeEach(() => {
    downloadBlobMock.mockReset();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("fetches summary then resource and saves with the derived filename", async () => {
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
      expect.objectContaining({ method: "GET" })
    );
  });
});
