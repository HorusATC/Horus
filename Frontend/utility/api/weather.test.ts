import {
  WEATHER_TIMEOUT_MS,
  englishWeatherActionMessage,
  fetchWeather,
  parseWeatherResponse,
  updateWeather,
  weatherCellRequestBody,
  weatherCellsLoadErrorMessage,
} from "./weather";

const validBody = {
  cellCount: 2,
  cells: [
    {
      latitude: 35.5,
      longitude: 139.7,
      radiusNm: 12.5,
      intensity: "LIGHT",
      baseAltitudeFt: 1000,
      topAltitudeFt: 25000,
      driftSpeedKt: null,
      driftHeadingDeg: null,
    },
    {
      latitude: 35.2,
      longitude: 139.4,
      radiusNm: 8,
      intensity: "HEAVY",
      baseAltitudeFt: null,
      topAltitudeFt: null,
      driftSpeedKt: null,
      driftHeadingDeg: null,
    },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parseWeatherResponse", () => {
  it("accepts a valid payload", () => {
    expect(parseWeatherResponse(validBody)).toEqual(validBody);
  });

  it("accepts an empty cell list", () => {
    expect(
      parseWeatherResponse({
        cellCount: 0,
        cells: [],
      })
    ).toEqual({ cellCount: 0, cells: [] });
  });

  it("normalizes omitted optional altitude and drift fields to null", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 35,
            longitude: 139,
            radiusNm: 5,
            intensity: "MODERATE",
          },
        ],
      })
    ).toEqual({
      cellCount: 1,
      cells: [
        {
          latitude: 35,
          longitude: 139,
          radiusNm: 5,
          intensity: "MODERATE",
          baseAltitudeFt: null,
          topAltitudeFt: null,
          driftSpeedKt: null,
          driftHeadingDeg: null,
        },
      ],
    });
  });

  it("accepts null optional altitude and drift fields", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 35,
            longitude: 139,
            radiusNm: 5,
            intensity: "EXTREME",
            baseAltitudeFt: null,
            topAltitudeFt: null,
            driftSpeedKt: null,
            driftHeadingDeg: null,
          },
        ],
      })
    ).toEqual({
      cellCount: 1,
      cells: [
        {
          latitude: 35,
          longitude: 139,
          radiusNm: 5,
          intensity: "EXTREME",
          baseAltitudeFt: null,
          topAltitudeFt: null,
          driftSpeedKt: null,
          driftHeadingDeg: null,
        },
      ],
    });
  });

  it("accepts numeric drift fields", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 35,
            longitude: 139,
            radiusNm: 5,
            intensity: "HEAVY",
            driftSpeedKt: 25,
            driftHeadingDeg: 90,
          },
        ],
      })
    ).toEqual({
      cellCount: 1,
      cells: [
        {
          latitude: 35,
          longitude: 139,
          radiusNm: 5,
          intensity: "HEAVY",
          baseAltitudeFt: null,
          topAltitudeFt: null,
          driftSpeedKt: 25,
          driftHeadingDeg: 90,
        },
      ],
    });
  });

  it.each(["LIGHT", "MODERATE", "HEAVY", "EXTREME"] as const)(
    "accepts intensity %s",
    (intensity) => {
      expect(
        parseWeatherResponse({
          cellCount: 1,
          cells: [
            {
              latitude: 1,
              longitude: 2,
              radiusNm: 3,
              intensity,
            },
          ],
        })
      ).toEqual({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 2,
            radiusNm: 3,
            intensity,
            baseAltitudeFt: null,
            topAltitudeFt: null,
            driftSpeedKt: null,
            driftHeadingDeg: null,
          },
        ],
      });
    }
  );

  it("rejects a negative cellCount", () => {
    expect(
      parseWeatherResponse({
        cellCount: -1,
        cells: [],
      })
    ).toBeNull();
  });

  it("rejects when cellCount does not match cells length", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [],
      })
    ).toBeNull();
  });

  it("rejects a non-string intensity", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 1,
            radiusNm: 1,
            intensity: 1,
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects an unknown intensity string", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 1,
            radiusNm: 1,
            intensity: "SEVERE",
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects a non-finite latitude", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: Number.NaN,
            longitude: 1,
            radiusNm: 1,
            intensity: "LIGHT",
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects a string altitude", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 1,
            radiusNm: 1,
            intensity: "LIGHT",
            baseAltitudeFt: "1000",
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects a non-finite drift speed", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 1,
            radiusNm: 1,
            intensity: "LIGHT",
            driftSpeedKt: Number.NaN,
            driftHeadingDeg: 90,
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects a string drift heading", () => {
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 1,
            longitude: 1,
            radiusNm: 1,
            intensity: "LIGHT",
            driftSpeedKt: 10,
            driftHeadingDeg: "090",
          },
        ],
      })
    ).toBeNull();
  });

  it("rejects a non-object cell entry even when it carries cell-like fields", () => {
    const weird = Object.assign(() => undefined, {
      latitude: 1,
      longitude: 1,
      radiusNm: 1,
      intensity: "LIGHT",
      baseAltitudeFt: null,
      topAltitudeFt: null,
    });
    expect(
      parseWeatherResponse({
        cellCount: 1,
        cells: [weird],
      })
    ).toBeNull();
  });

  it.each([
    null,
    undefined,
    "x",
    1,
    {},
    { cellCount: 0 },
    { cellCount: 1.5, cells: [] },
    {
      cellCount: 1,
      cells: [{ longitude: 1, radiusNm: 1, intensity: "LIGHT" }],
    },
    {
      cellCount: 1,
      cells: [{ latitude: 1, radiusNm: 1, intensity: "LIGHT" }],
    },
    {
      cellCount: 1,
      cells: [{ latitude: 1, longitude: 1, intensity: "LIGHT" }],
    },
    {
      cellCount: 1,
      cells: [{ latitude: 1, longitude: 1, radiusNm: 1 }],
    },
    {
      cellCount: 1,
      cells: [
        {
          latitude: 1,
          longitude: 1,
          radiusNm: 0,
          intensity: "LIGHT",
        },
      ],
    },
    {
      cellCount: 1,
      cells: [
        {
          latitude: 1,
          longitude: 1,
          radiusNm: -1,
          intensity: "LIGHT",
        },
      ],
    },
    {
      cellCount: 1,
      cells: [
        {
          latitude: 1,
          longitude: 1,
          radiusNm: 1,
          intensity: "light",
        },
      ],
    },
    {
      cellCount: 1,
      cells: [
        {
          latitude: 1,
          longitude: 1,
          radiusNm: 1,
          intensity: "LIGHT",
          topAltitudeFt: Number.NaN,
        },
      ],
    },
    {
      cellCount: 1,
      cells: [null],
    },
    {
      cellCount: 1,
      cells: ["storm"],
    },
  ])("rejects invalid payload %#", (value) => {
    expect(parseWeatherResponse(value)).toBeNull();
  });

  it("includes a present windProfile sorted by ascending altitude", () => {
    expect(
      parseWeatherResponse({
        cellCount: 0,
        cells: [],
        windProfile: [
          { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
          { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        ],
      })
    ).toEqual({
      cellCount: 0,
      cells: [],
      windProfile: [
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ],
    });
  });

  it("omits windProfile when the key is absent", () => {
    const parsed = parseWeatherResponse({
      cellCount: 0,
      cells: [],
    });
    expect(parsed).toEqual({ cellCount: 0, cells: [] });
    expect(parsed && "windProfile" in parsed).toBe(false);
  });

  it("omits windProfile when the value is null", () => {
    const parsed = parseWeatherResponse({
      cellCount: 0,
      cells: [],
      windProfile: null,
    });
    expect(parsed).toEqual({ cellCount: 0, cells: [] });
    expect(parsed && "windProfile" in parsed).toBe(false);
  });

  it("omits windProfile when the array is empty", () => {
    const parsed = parseWeatherResponse({
      cellCount: 0,
      cells: [],
      windProfile: [],
    });
    expect(parsed).toEqual({ cellCount: 0, cells: [] });
    expect(parsed && "windProfile" in parsed).toBe(false);
  });

  it("ignores a malformed windProfile without failing valid cells", () => {
    const parsed = parseWeatherResponse({
      cellCount: 1,
      cells: [
        {
          latitude: 35,
          longitude: 139,
          radiusNm: 5,
          intensity: "LIGHT",
          baseAltitudeFt: null,
          topAltitudeFt: null,
        },
      ],
      windProfile: [
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        { altitudeFt: "bad", directionDeg: 270, speedKt: 20 },
      ],
    });
    expect(parsed).toEqual({
      cellCount: 1,
      cells: [
        {
          latitude: 35,
          longitude: 139,
          radiusNm: 5,
          intensity: "LIGHT",
          baseAltitudeFt: null,
          topAltitudeFt: null,
          driftSpeedKt: null,
          driftHeadingDeg: null,
        },
      ],
    });
    expect(parsed && "windProfile" in parsed).toBe(false);
  });

  it("ignores a non-array windProfile without failing valid cells", () => {
    const parsed = parseWeatherResponse({
      cellCount: 0,
      cells: [],
      windProfile: "not-an-array",
    });
    expect(parsed).toEqual({ cellCount: 0, cells: [] });
    expect(parsed && "windProfile" in parsed).toBe(false);
  });
});

describe("fetchWeather", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns ok with parsed data", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    await expect(fetchWeather()).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/weather",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      })
    );
  });

  it("maps non-OK HTTP including 404 to http-error", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ error: "missing" }, 404));
    await expect(fetchWeather()).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 404",
    });
  });

  it("maps invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("not-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(fetchWeather()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps schema failure to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ cellCount: 0 }));
    await expect(fetchWeather()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid weather schema",
    });
  });

  it("maps network throw to network", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(fetchWeather()).resolves.toEqual({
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
    const pending = fetchWeather();
    await jest.advanceTimersByTimeAsync(WEATHER_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("returns aborted when the external signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(fetchWeather(signal)).resolves.toEqual({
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
    const pending = fetchWeather(controller.signal);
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
    await fetchWeather(controller.signal);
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
    await expect(fetchWeather()).resolves.toEqual({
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
    await expect(fetchWeather(controller.signal)).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });
});

describe("englishWeatherActionMessage", () => {
  it("keeps ASCII messages and replaces non-ASCII text", () => {
    expect(englishWeatherActionMessage("weather.cells too many", 400)).toBe(
      "weather.cells too many"
    );
    expect(englishWeatherActionMessage("\x7f", 400)).toBe("\x7f");
    expect(englishWeatherActionMessage("\x80", 400)).toBe(
      "Weather update rejected (HTTP 400)"
    );
    expect(englishWeatherActionMessage("", 400)).toBe(
      "Weather update rejected (HTTP 400)"
    );
    expect(
      englishWeatherActionMessage("入力データの検証に失敗しました", 400)
    ).toBe("Weather update rejected (HTTP 400)");
  });
});

describe("weatherCellsLoadErrorMessage", () => {
  it("keeps ASCII load errors and replaces non-ASCII or empty text", () => {
    expect(weatherCellsLoadErrorMessage("HTTP 500")).toBe("HTTP 500");
    expect(weatherCellsLoadErrorMessage("Request timed out or failed")).toBe(
      "Request timed out or failed"
    );
    expect(weatherCellsLoadErrorMessage("")).toBe(
      "Failed to load weather cells"
    );
    expect(weatherCellsLoadErrorMessage("\x80")).toBe(
      "Failed to load weather cells"
    );
    expect(weatherCellsLoadErrorMessage("気象の読込に失敗しました")).toBe(
      "Failed to load weather cells"
    );
  });
});

describe("weatherCellRequestBody", () => {
  it("omits null and undefined altitude and drift keys while keeping numeric values", () => {
    expect(
      Object.keys(
        weatherCellRequestBody({
          latitude: 1,
          longitude: 2,
          radiusNm: 3,
          intensity: "LIGHT",
          baseAltitudeFt: null,
          topAltitudeFt: undefined,
          driftSpeedKt: null,
          driftHeadingDeg: undefined,
        })
      ).sort()
    ).toEqual(["intensity", "latitude", "longitude", "radiusNm"]);
    expect(
      Object.keys(
        weatherCellRequestBody({
          latitude: 1,
          longitude: 2,
          radiusNm: 3,
          intensity: "LIGHT",
          baseAltitudeFt: "1000" as never,
          topAltitudeFt: "2000" as never,
          driftSpeedKt: "25" as never,
          driftHeadingDeg: "90" as never,
        })
      ).sort()
    ).toEqual(["intensity", "latitude", "longitude", "radiusNm"]);
    expect(
      weatherCellRequestBody({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 2000,
        driftSpeedKt: 25,
        driftHeadingDeg: 90,
      })
    ).toEqual({
      latitude: 1,
      longitude: 2,
      radiusNm: 3,
      intensity: "HEAVY",
      baseAltitudeFt: 1000,
      topAltitudeFt: 2000,
      driftSpeedKt: 25,
      driftHeadingDeg: 90,
    });
    expect(
      weatherCellRequestBody({
        latitude: 1,
        longitude: 2,
        radiusNm: 3,
        intensity: "MODERATE",
        baseAltitudeFt: 0,
        driftSpeedKt: 0,
        driftHeadingDeg: 45,
      })
    ).toEqual({
      latitude: 1,
      longitude: 2,
      radiusNm: 3,
      intensity: "MODERATE",
      baseAltitudeFt: 0,
      driftSpeedKt: 0,
      driftHeadingDeg: 45,
    });
  });
});

describe("updateWeather", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns ok with parsed data for 200", async () => {
    const fetchMock = jest.fn().mockResolvedValue(jsonResponse(validBody));
    global.fetch = fetchMock;
    const cells = [
      {
        latitude: 35.5,
        longitude: 139.7,
        radiusNm: 12.5,
        intensity: "LIGHT" as const,
        baseAltitudeFt: 1000,
        topAltitudeFt: 25000,
      },
      {
        latitude: 35.2,
        longitude: 139.4,
        radiusNm: 8,
        intensity: "HEAVY" as const,
        baseAltitudeFt: null,
        topAltitudeFt: null,
      },
    ];
    await expect(updateWeather(cells)).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/scenario/weather",
      expect.objectContaining({
        method: "PUT",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      })
    );
    const firstCall = fetchMock.mock.calls[0] as
      | [string, RequestInit]
      | undefined;
    expect(JSON.parse(String(firstCall![1].body))).toEqual({
      cells: [
        {
          latitude: 35.5,
          longitude: 139.7,
          radiusNm: 12.5,
          intensity: "LIGHT",
          baseAltitudeFt: 1000,
          topAltitudeFt: 25000,
        },
        {
          latitude: 35.2,
          longitude: 139.4,
          radiusNm: 8,
          intensity: "HEAVY",
        },
      ],
    });
  });

  it("omits undefined optional altitude keys in the request body", async () => {
    const fetchMock = jest.fn().mockResolvedValue(
      jsonResponse({
        cellCount: 1,
        cells: [
          {
            latitude: 35.55,
            longitude: 139.78,
            radiusNm: 10,
            intensity: "MODERATE",
            baseAltitudeFt: null,
            topAltitudeFt: null,
          },
        ],
      })
    );
    global.fetch = fetchMock;
    await updateWeather([
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    ]);
    const firstCall = fetchMock.mock.calls[0] as
      | [string, RequestInit]
      | undefined;
    expect(JSON.parse(String(firstCall![1].body))).toEqual({
      cells: [
        {
          latitude: 35.55,
          longitude: 139.78,
          radiusNm: 10,
          intensity: "MODERATE",
        },
      ],
    });
  });

  it("prefers body.message on 400", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse(
          { message: "weather.cells too many", detail: "ignored" },
          400
        )
      );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "weather.cells too many",
    });
  });

  it("falls back to body.detail on 400 when message is absent", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ detail: "cells rejected" }, 400));
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "cells rejected",
    });
  });

  it("replaces a non-ASCII 400 detail with an English HTTP fallback", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ detail: "入力データの検証に失敗しました" }, 400)
      );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "Weather update rejected (HTTP 400)",
    });
  });

  it("keeps an English message even when detail is non-ASCII", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          message: "weather.cells must contain at most 20 elements",
          detail: "入力データの検証に失敗しました",
        },
        400
      )
    );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "weather.cells must contain at most 20 elements",
    });
  });

  it("treats a non-string message as absent and uses detail", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ message: 12, detail: "cells rejected" }, 400)
      );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "cells rejected",
    });
  });

  it("falls back to HTTP status when error JSON has neither message nor detail", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ error: "bad" }, 500));
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 500",
    });
  });

  it("falls back to HTTP status for non-JSON error bodies", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("plain failure", {
        status: 502,
        headers: { "Content-Type": "text/plain" },
      })
    );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 502",
    });
  });

  it("maps invalid JSON on 200 to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("not-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps schema failure to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ cellCount: 0 }));
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid weather schema",
    });
  });

  it("maps network throw to network", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(updateWeather([])).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("returns aborted when the external signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(updateWeather([], signal)).resolves.toEqual({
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
    const pending = updateWeather([], controller.signal);
    controller.abort();
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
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
    const pending = updateWeather([]);
    await jest.advanceTimersByTimeAsync(WEATHER_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("clears the fetch timeout after a successful response", async () => {
    const clearSpy = jest.spyOn(global, "clearTimeout");
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse({
        cellCount: 0,
        cells: [],
      })
    );
    await expect(updateWeather([])).resolves.toEqual({
      ok: true,
      data: { cellCount: 0, cells: [] },
    });
    expect(clearSpy).toHaveBeenCalled();
  });

  it("removes the external abort listener after the request settles", async () => {
    const controller = new AbortController();
    const removeEventListener = jest.spyOn(
      controller.signal,
      "removeEventListener"
    );
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse({
        cellCount: 0,
        cells: [],
      })
    );
    await expect(updateWeather([], controller.signal)).resolves.toEqual({
      ok: true,
      data: { cellCount: 0, cells: [] },
    });
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });
});
