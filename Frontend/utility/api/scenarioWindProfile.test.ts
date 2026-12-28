import { WEATHER_TIMEOUT_MS } from "@/utility/api/weather";
import {
  englishWindProfileActionMessage,
  fetchWindProfile,
  parseWindProfileResponse,
  updateWindProfile,
  windProfileLoadErrorMessage,
} from "./scenarioWindProfile";

const validBody = {
  levels: [
    { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
  ],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("parseWindProfileResponse", () => {
  it("accepts a valid payload", () => {
    expect(parseWindProfileResponse(validBody)).toEqual(validBody);
  });

  it("accepts an empty level list", () => {
    expect(parseWindProfileResponse({ levels: [] })).toEqual({ levels: [] });
  });

  it("sorts levels by ascending altitude", () => {
    expect(
      parseWindProfileResponse({
        levels: [
          { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
          { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        ],
      })
    ).toEqual({
      levels: [
        { altitudeFt: 3000, directionDeg: 240, speedKt: 15 },
        { altitudeFt: 10000, directionDeg: 270, speedKt: 40 },
      ],
    });
  });

  it("rejects missing levels", () => {
    expect(parseWindProfileResponse({})).toBeNull();
  });

  it("rejects null, primitives, and arrays at the root", () => {
    expect(parseWindProfileResponse(null)).toBeNull();
    expect(parseWindProfileResponse(undefined)).toBeNull();
    expect(parseWindProfileResponse("levels")).toBeNull();
    expect(parseWindProfileResponse(1)).toBeNull();
    expect(parseWindProfileResponse([])).toBeNull();
    expect(
      parseWindProfileResponse(Object.assign([], { levels: [] }))
    ).toBeNull();
    expect(
      parseWindProfileResponse(Object.assign(() => undefined, { levels: [] }))
    ).toBeNull();
  });

  it("rejects a non-array levels field", () => {
    expect(
      parseWindProfileResponse({ levels: { altitudeFt: 3000 } })
    ).toBeNull();
  });

  it("rejects non-plain level entries", () => {
    expect(parseWindProfileResponse({ levels: [null] })).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [[3000, 270, 10]],
      })
    ).toBeNull();
    expect(parseWindProfileResponse({ levels: ["3000"] })).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [
          Object.assign(() => undefined, {
            altitudeFt: 3000,
            directionDeg: 270,
            speedKt: 10,
          }),
        ],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [
          Object.assign([], {
            altitudeFt: 3000,
            directionDeg: 270,
            speedKt: 10,
          }),
        ],
      })
    ).toBeNull();
  });

  it("rejects non-integer fields", () => {
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 1.5, directionDeg: 270, speedKt: 10 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: "3000", directionDeg: 270, speedKt: 10 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 3000, directionDeg: "270", speedKt: 10 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: Number.NaN }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: true }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 3000, directionDeg: 270 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ directionDeg: 270, speedKt: 10 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 3000, speedKt: 10 }],
      })
    ).toBeNull();
    expect(
      parseWindProfileResponse({
        levels: [
          {
            altitudeFt: Number.POSITIVE_INFINITY,
            directionDeg: 270,
            speedKt: 10,
          },
        ],
      })
    ).toBeNull();
  });
});

describe("englishWindProfileActionMessage", () => {
  it("passes through ASCII messages", () => {
    expect(englishWindProfileActionMessage("Bad levels", 400)).toBe(
      "Bad levels"
    );
    expect(englishWindProfileActionMessage("\x7f", 400)).toBe("\x7f");
  });

  it("falls back for empty or non-ASCII messages", () => {
    expect(englishWindProfileActionMessage("", 400)).toBe(
      "Wind profile update rejected (HTTP 400)"
    );
    expect(englishWindProfileActionMessage("\x80", 400)).toBe(
      "Wind profile update rejected (HTTP 400)"
    );
    expect(englishWindProfileActionMessage("ok\u00a0", 400)).toBe(
      "Wind profile update rejected (HTTP 400)"
    );
    expect(englishWindProfileActionMessage("検証エラー", 400)).toBe(
      "Wind profile update rejected (HTTP 400)"
    );
  });
});

describe("windProfileLoadErrorMessage", () => {
  it("passes through ASCII messages", () => {
    expect(windProfileLoadErrorMessage("HTTP 500")).toBe("HTTP 500");
  });

  it("falls back for empty or non-ASCII messages", () => {
    expect(windProfileLoadErrorMessage("")).toBe("Failed to load wind profile");
    expect(windProfileLoadErrorMessage("失敗")).toBe(
      "Failed to load wind profile"
    );
    expect(windProfileLoadErrorMessage("\x7f")).toBe("\x7f");
    expect(windProfileLoadErrorMessage("\x80")).toBe(
      "Failed to load wind profile"
    );
  });
});

describe("fetchWindProfile", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("returns ok with parsed data", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    await expect(fetchWindProfile()).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/wind-profile",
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
      .mockResolvedValue(jsonResponse({ error: "missing" }, 404));
    await expect(fetchWindProfile()).resolves.toEqual({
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
    await expect(fetchWindProfile()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps schema failure to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ levels: null }));
    await expect(fetchWindProfile()).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid wind profile schema",
    });
  });

  it("maps network throw to network", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("offline"));
    await expect(fetchWindProfile()).resolves.toEqual({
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
    const pending = fetchWindProfile();
    await jest.advanceTimersByTimeAsync(WEATHER_TIMEOUT_MS - 1);
    expect(global.fetch).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
  });

  it("returns aborted when the external signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(fetchWindProfile(signal)).resolves.toEqual({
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
    const pending = fetchWindProfile(controller.signal);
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
    await fetchWindProfile(controller.signal);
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
    await expect(fetchWindProfile()).resolves.toEqual({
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
    await expect(fetchWindProfile(controller.signal)).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(removeEventListener).toHaveBeenCalledWith(
      "abort",
      expect.any(Function)
    );
  });
});

describe("updateWindProfile", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("PUTs sorted levels", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse(validBody));
    const levels = [
      { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
      { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
    ];
    await expect(updateWindProfile(levels)).resolves.toEqual({
      ok: true,
      data: validBody,
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/wind-profile",
      expect.objectContaining({
        method: "PUT",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          levels: [
            { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
            { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
          ],
        }),
      })
    );
  });

  it("maps PUT validation errors using englishWindProfileActionMessage", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ message: "Invalid levels" }, 400));
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "Invalid levels",
    });
  });

  it("falls back to body.detail on 400 when message is absent", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ detail: "levels rejected" }, 400));
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "levels rejected",
    });
  });

  it("replaces a non-ASCII 400 detail with an English HTTP fallback", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ detail: "入力データの検証に失敗しました" }, 400)
      );
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "Wind profile update rejected (HTTP 400)",
    });
  });

  it("keeps an English message even when detail is non-ASCII", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      jsonResponse(
        {
          message: "levels must contain at most 10 elements",
          detail: "入力データの検証に失敗しました",
        },
        400
      )
    );
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "levels must contain at most 10 elements",
    });
  });

  it("treats a non-string message as absent and uses detail", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        jsonResponse({ message: 12, detail: "levels rejected" }, 400)
      );
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "levels rejected",
    });
  });

  it("falls back to HTTP status when error JSON has neither message nor detail", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(jsonResponse({ error: "missing" }, 400));
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 400",
    });
  });

  it("falls back to HTTP status when the error body is not JSON", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("nope", {
        status: 502,
        headers: { "Content-Type": "text/plain" },
      })
    );
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "http-error",
      message: "HTTP 502",
    });
  });

  it("returns aborted when the PUT signal is already aborted", async () => {
    global.fetch = jest.fn();
    const signal = AbortSignal.abort();
    await expect(
      updateWindProfile(
        [{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }],
        signal
      )
    ).resolves.toEqual({
      ok: false,
      kind: "aborted",
      message: "Request aborted",
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("maps PUT invalid JSON to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("not-json", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid JSON",
    });
  });

  it("maps PUT schema failure to invalid-response", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ levels: null }));
    await expect(
      updateWindProfile([{ altitudeFt: 3000, directionDeg: 270, speedKt: 10 }])
    ).resolves.toEqual({
      ok: false,
      kind: "invalid-response",
      message: "Invalid wind profile schema",
    });
  });

  it("PUTs an empty list to clear the profile", async () => {
    global.fetch = jest.fn().mockResolvedValue(jsonResponse({ levels: [] }));
    await expect(updateWindProfile([])).resolves.toEqual({
      ok: true,
      data: { levels: [] },
    });
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/scenario/wind-profile",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ levels: [] }),
      })
    );
  });
});
