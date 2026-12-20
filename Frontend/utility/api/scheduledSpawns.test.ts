import {
  SCHEDULED_SPAWNS_TIMEOUT_MS,
  fetchScheduledSpawns,
  parseScheduledSpawnsResponse,
} from "./scheduledSpawns";

const validBody = {
  simTimeSeconds: 12,
  scheduledCount: 2,
  scheduled: [
    {
      callsign: "ANA101",
      spawnTime: 60,
      remainingSeconds: 48,
      procedureId: "OSHIMA1A",
      aircraftType: "B787",
      origin: "RJBB",
      destination: "RJTT",
    },
    {
      callsign: "JAL201",
      spawnTime: 120,
      remainingSeconds: 108,
      procedureId: null,
      aircraftType: null,
      origin: null,
      destination: null,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parseScheduledSpawnsResponse", () => {
  it("accepts a valid payload", () => {
    expect(parseScheduledSpawnsResponse(validBody)).toEqual(validBody);
  });

  it("accepts an empty scheduled queue at t=0", () => {
    expect(
      parseScheduledSpawnsResponse({
        simTimeSeconds: 0,
        scheduledCount: 0,
        scheduled: [],
      })
    ).toEqual({ simTimeSeconds: 0, scheduledCount: 0, scheduled: [] });
  });

  it("accepts spawnTime 0 and remainingSeconds 0", () => {
    expect(
      parseScheduledSpawnsResponse({
        simTimeSeconds: 0,
        scheduledCount: 1,
        scheduled: [
          {
            callsign: "NOW",
            spawnTime: 0,
            remainingSeconds: 0,
            procedureId: null,
            aircraftType: null,
            origin: null,
            destination: null,
          },
        ],
      })
    ).toEqual({
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [
        {
          callsign: "NOW",
          spawnTime: 0,
          remainingSeconds: 0,
          procedureId: null,
          aircraftType: null,
          origin: null,
          destination: null,
        },
      ],
    });
  });

  it("normalizes omitted optional nullable fields to null", () => {
    expect(
      parseScheduledSpawnsResponse({
        simTimeSeconds: 0,
        scheduledCount: 1,
        scheduled: [
          {
            callsign: "JAL1",
            spawnTime: 5,
            remainingSeconds: 5,
          },
        ],
      })
    ).toEqual({
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [
        {
          callsign: "JAL1",
          spawnTime: 5,
          remainingSeconds: 5,
          procedureId: null,
          aircraftType: null,
          origin: null,
          destination: null,
        },
      ],
    });
  });

  it.each([
    null,
    undefined,
    "x",
    1,
    {},
    { simTimeSeconds: 0, scheduledCount: 0 },
    { simTimeSeconds: -1, scheduledCount: 0, scheduled: [] },
    { simTimeSeconds: 1.5, scheduledCount: 0, scheduled: [] },
    { simTimeSeconds: 0, scheduledCount: -1, scheduled: [] },
    { simTimeSeconds: 0, scheduledCount: 1, scheduled: [] },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ spawnTime: 1, remainingSeconds: 1 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ callsign: "", spawnTime: 1, remainingSeconds: 1 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ callsign: "A", spawnTime: -1, remainingSeconds: 0 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ callsign: "A", spawnTime: 1.5, remainingSeconds: 0 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ callsign: "A", spawnTime: 1, remainingSeconds: 1.5 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [{ callsign: "A", spawnTime: 1, remainingSeconds: -1 }],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [
        {
          callsign: "A",
          spawnTime: 1,
          remainingSeconds: 0,
          procedureId: 1,
        },
      ],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [null],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: ["ANA101"],
    },
    {
      simTimeSeconds: 0,
      scheduledCount: 1,
      scheduled: [1],
    },
  ])("rejects invalid payload %#", (value) => {
    expect(parseScheduledSpawnsResponse(value)).toBeNull();
  });

  it("rejects function scheduled entries even when they carry item-like fields", () => {
    const weird = Object.assign(() => undefined, {
      callsign: "FN1",
      spawnTime: 1,
      remainingSeconds: 1,
      procedureId: null,
      aircraftType: null,
      origin: null,
      destination: null,
    });
    expect(
      parseScheduledSpawnsResponse({
        simTimeSeconds: 0,
        scheduledCount: 1,
        scheduled: [weird],
      })
    ).toBeNull();
  });
});

describe("fetchScheduledSpawns", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns ok with parsed data", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/scheduled",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      })
    );
  });

  it("maps non-OK HTTP to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ error: "x" }, 500));
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 500",
    });
  });

  it("maps invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("not-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps schema failure to invalid-response", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ scheduledCount: 0 }));
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid scheduled spawns schema",
    });
  });

  it("maps network throw to network", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("maps timeout abort to network", async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const pending = fetchScheduledSpawns();
    await jest.advanceTimersByTimeAsync(SCHEDULED_SPAWNS_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("returns aborted when the external signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(fetchScheduledSpawns(signal)).resolves.toEqual({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("returns aborted when the external signal aborts in flight", async () => {
    const controller = new AbortController();
    global.fetch = jest.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const pending = fetchScheduledSpawns(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
  });

  it("passes an AbortSignal into fetch when an external signal is provided", async () => {
    const controller = new AbortController();
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(validBody));
    global.fetch = fetchMock;
    await fetchScheduledSpawns(controller.signal);
    const firstCall = fetchMock.mock.calls[0] as
      | [string, RequestInit]
      | undefined;
    expect(firstCall).toBeDefined();
    expect(firstCall![1].signal).toBeInstanceOf(AbortSignal);
    expect(firstCall![1].signal?.aborted).toBe(false);
  });

  it("clears the fetch timeout after a successful response", async () => {
    const clearSpy = jest.spyOn(global, "clearTimeout");
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    await expect(fetchScheduledSpawns()).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(clearSpy).toHaveBeenCalled();
  });

  it("removes the external abort listener after the request settles", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    await expect(fetchScheduledSpawns(controller.signal)).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });
});
