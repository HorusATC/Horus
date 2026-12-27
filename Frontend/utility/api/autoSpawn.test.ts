import {
  AUTO_SPAWN_TIMEOUT_MS,
  fetchAutoSpawnStatus,
  parseAutoSpawnStatusResponse,
  startAutoSpawn,
  stopAutoSpawn,
} from "./autoSpawn";
import type { ScenarioAircraft } from "@/types/scenario";

const offBody = {
  enabled: false,
  simTimeSeconds: 0,
  skippedCount: 0,
  spawnedCount: 0,
  templateCount: 0,
  intervalSeconds: null,
  maxAircraft: null,
  nextSpawnSimTimeSeconds: null,
  seed: null,
};

const onBody = {
  enabled: true,
  simTimeSeconds: 12,
  skippedCount: 1,
  spawnedCount: 2,
  templateCount: 5,
  intervalSeconds: 60,
  maxAircraft: 10,
  nextSpawnSimTimeSeconds: 72,
  seed: 7,
};

const sampleTemplate = {
  procedureId: "OSHIMA1A",
  flightPlan: {
    callsign: "ANA101",
    aircraftType: "B787",
    departureAirport: "RJGG",
    arrivalAirport: "RJTT",
    cruiseAltitude: 14000,
    cruiseSpeed: 280,
    route: [],
  },
  initialPosition: {
    latitude: 34.7,
    longitude: 139.4,
    altitude: 14000,
    heading: 61,
    groundSpeed: 280,
    verticalSpeed: 0,
  },
} as ScenarioAircraft;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parseAutoSpawnStatusResponse", () => {
  it("accepts a valid OFF payload including nulls", () => {
    expect(parseAutoSpawnStatusResponse(offBody)).toEqual(offBody);
  });

  it("accepts a valid ON payload", () => {
    expect(parseAutoSpawnStatusResponse(onBody)).toEqual(onBody);
  });

  it("normalizes omitted nullable fields to null", () => {
    expect(
      parseAutoSpawnStatusResponse({
        enabled: false,
        simTimeSeconds: 0,
        skippedCount: 0,
        spawnedCount: 0,
        templateCount: 0,
      })
    ).toEqual(offBody);
  });

  it("accepts zero for required and nullable integer fields", () => {
    expect(
      parseAutoSpawnStatusResponse({
        enabled: true,
        simTimeSeconds: 0,
        skippedCount: 0,
        spawnedCount: 0,
        templateCount: 0,
        intervalSeconds: 0,
        maxAircraft: 0,
        nextSpawnSimTimeSeconds: 0,
        seed: 0,
      })
    ).toEqual({
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      intervalSeconds: 0,
      maxAircraft: 0,
      nextSpawnSimTimeSeconds: 0,
      seed: 0,
    });
  });

  it("accepts a negative seed", () => {
    expect(
      parseAutoSpawnStatusResponse({
        ...onBody,
        seed: -42,
      })
    ).toEqual({
      ...onBody,
      seed: -42,
    });
  });

  it("includes templateWeights when the status payload has them", () => {
    expect(
      parseAutoSpawnStatusResponse({
        ...onBody,
        templateWeights: [3, 1, 2],
      })
    ).toEqual({
      ...onBody,
      templateWeights: [3, 1, 2],
    });
  });

  it("includes null templateWeights when the status payload sets null", () => {
    expect(
      parseAutoSpawnStatusResponse({
        ...onBody,
        templateWeights: null,
      })
    ).toEqual({
      ...onBody,
      templateWeights: null,
    });
  });

  it("omits templateWeights when the status payload lacks the key", () => {
    expect(parseAutoSpawnStatusResponse(onBody)).toEqual(onBody);
    expect(
      Object.prototype.hasOwnProperty.call(
        parseAutoSpawnStatusResponse(onBody),
        "templateWeights"
      )
    ).toBe(false);
  });

  it.each([
    null,
    undefined,
    "x",
    1,
    {},
    {
      enabled: "yes",
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: -1,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 1.5,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: "0",
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: -1,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 1.5,
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: "0",
      spawnedCount: 0,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: -1,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 1.5,
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: "0",
      templateCount: 0,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: -1,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 1.5,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: "0",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      intervalSeconds: -1,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      intervalSeconds: 1.5,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      intervalSeconds: "60",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      maxAircraft: -1,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      maxAircraft: 1.5,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      maxAircraft: "10",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      nextSpawnSimTimeSeconds: -1,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      nextSpawnSimTimeSeconds: 1.5,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      nextSpawnSimTimeSeconds: "soon",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      seed: 1.5,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      seed: "7",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      templateWeights: "3,1",
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      templateWeights: 42,
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      templateWeights: { 0: 1 },
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      templateWeights: [1.5],
    },
    {
      enabled: true,
      simTimeSeconds: 0,
      skippedCount: 0,
      spawnedCount: 0,
      templateCount: 0,
      templateWeights: [1, "2"],
    },
  ])("rejects invalid payload %#", (value) => {
    expect(parseAutoSpawnStatusResponse(value)).toBeNull();
  });
});

describe("fetchAutoSpawnStatus", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns ok with parsed data", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(onBody));
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: true,
      data: onBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/auto-spawn",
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
      .mockResolvedValue(jsonResponse({ message: "boom" }, 500));
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: false,
      kind: "http-error",
      status: 500,
      message: "boom",
    });
  });

  it("maps invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("not-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps schema failure to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ enabled: true }));
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid auto-spawn status schema",
    });
  });

  it("maps network throw to network", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request failed",
    });
  });

  it("maps timeout abort to timeout", async () => {
    jest.useFakeTimers();
    global.fetch = jest.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        })
    );
    const pending = fetchAutoSpawnStatus();
    await jest.advanceTimersByTimeAsync(AUTO_SPAWN_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "timeout",
      message: "Request timed out",
    });
  });

  it("returns aborted when the external signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(fetchAutoSpawnStatus(signal)).resolves.toEqual({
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
    const pending = fetchAutoSpawnStatus(controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
  });

  it("clears the fetch timeout after a successful response", async () => {
    const clearSpy = jest.spyOn(global, "clearTimeout");
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(onBody));
    await expect(fetchAutoSpawnStatus()).resolves.toEqual({
      ok: true,
      data: onBody,
    });
    expect(clearSpy).toHaveBeenCalled();
  });

  it("removes the external abort listener after the request settles", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(onBody));
    await expect(fetchAutoSpawnStatus(controller.signal)).resolves.toEqual({
      ok: true,
      data: onBody,
    });
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });
});

describe("startAutoSpawn", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("posts the exact JSON body without seed", async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(onBody));
    global.fetch = fetchMock;
    await expect(
      startAutoSpawn({
        intervalSeconds: 60,
        maxAircraft: 10,
        templates: [sampleTemplate],
      })
    ).resolves.toEqual({ ok: true, data: onBody });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/scenario/auto-spawn/start",
      expect.objectContaining({
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      })
    );
    const firstCall = fetchMock.mock.calls[0] as
      | [string, RequestInit]
      | undefined;
    expect(firstCall).toBeDefined();
    expect(JSON.parse(String(firstCall![1].body))).toEqual({
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: [sampleTemplate],
    });
  });

  it("posts aligned templateWeights when provided", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse({
        ...onBody,
        templateWeights: [3, 1],
      })
    );
    global.fetch = fetchMock;
    await expect(
      startAutoSpawn({
        intervalSeconds: 60,
        maxAircraft: 10,
        templates: [sampleTemplate, sampleTemplate],
        templateWeights: [3, 1],
      })
    ).resolves.toEqual({
      ok: true,
      data: {
        ...onBody,
        templateWeights: [3, 1],
      },
    });
    const firstCall = fetchMock.mock.calls[0] as
      | [string, RequestInit]
      | undefined;
    expect(JSON.parse(String(firstCall![1].body))).toEqual({
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: [sampleTemplate, sampleTemplate],
      templateWeights: [3, 1],
    });
  });

  it("maps 400 with backend message", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ message: "intervalSeconds too small" }, 400)
      );
    await expect(
      startAutoSpawn({
        intervalSeconds: 1,
        maxAircraft: 10,
        templates: [sampleTemplate],
      })
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      status: 400,
      message: "intervalSeconds too small",
    });
  });

  it("maps 404 to http-error", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("", {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      startAutoSpawn({
        intervalSeconds: 60,
        maxAircraft: 10,
        templates: [sampleTemplate],
      })
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      status: 404,
      message: "HTTP 404",
    });
  });

  it("maps schema failure to the start-specific invalid-response message", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ enabled: true }));
    await expect(
      startAutoSpawn({
        intervalSeconds: 60,
        maxAircraft: 10,
        templates: [sampleTemplate],
      })
    ).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid auto-spawn start response schema",
    });
  });
});

describe("stopAutoSpawn", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("posts stop and returns parsed status", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(offBody));
    await expect(stopAutoSpawn()).resolves.toEqual({
      ok: true,
      data: offBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/auto-spawn/stop",
      expect.objectContaining({
        method: "POST",
        headers: { Accept: "application/json" },
      })
    );
  });

  it("maps schema failure to the stop-specific invalid-response message", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ enabled: false }));
    await expect(stopAutoSpawn()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid auto-spawn stop response schema",
    });
  });
});
