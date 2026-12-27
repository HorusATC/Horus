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

  it("rejects non-integer fields", () => {
    expect(
      parseWindProfileResponse({
        levels: [{ altitudeFt: 1.5, directionDeg: 270, speedKt: 10 }],
      })
    ).toBeNull();
  });
});

describe("englishWindProfileActionMessage", () => {
  it("passes through ASCII messages", () => {
    expect(englishWindProfileActionMessage("Bad levels", 400)).toBe(
      "Bad levels"
    );
  });

  it("falls back for non-ASCII messages", () => {
    expect(englishWindProfileActionMessage("検証エラー", 400)).toBe(
      "Wind profile update rejected (HTTP 400)"
    );
  });
});

describe("windProfileLoadErrorMessage", () => {
  it("passes through ASCII messages", () => {
    expect(windProfileLoadErrorMessage("HTTP 500")).toBe("HTTP 500");
  });

  it("falls back for non-ASCII messages", () => {
    expect(windProfileLoadErrorMessage("失敗")).toBe(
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
    await jest.advanceTimersByTimeAsync(WEATHER_TIMEOUT_MS);
    await expect(pending).resolves.toEqual({
      ok: false,
      kind: "network",
      message: "Request timed out or failed",
    });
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
});
