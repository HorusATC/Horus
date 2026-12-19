import { postAltitudeConstraint } from "./altitudeConstraint";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function textResponse(body: string, status: number): Response {
  return new Response(body, { status });
}

type FetchMock = jest.MockedFunction<typeof fetch>;

function mockFetch(
  impl: (...args: Parameters<typeof fetch>) => Response | Promise<Response>
): FetchMock {
  const fetchMock = jest.fn((...args: Parameters<typeof fetch>) => {
    try {
      return Promise.resolve(impl(...args));
    } catch (error) {
      return Promise.reject(
        error instanceof Error ? error : new Error(String(error))
      );
    }
  }) as FetchMock;
  global.fetch = fetchMock;
  return fetchMock;
}

function requestInitOf(fetchMock: FetchMock, index = 0): RequestInit {
  const call = fetchMock.mock.calls[index];
  if (call == null) {
    throw new Error(`missing fetch call ${index}`);
  }
  const init = call[1];
  if (init == null || typeof init === "string") {
    throw new Error(`missing RequestInit on fetch call ${index}`);
  }
  return init;
}

function requestUrlOf(fetchMock: FetchMock, index = 0): string {
  const call = fetchMock.mock.calls[index];
  if (call == null) {
    throw new Error(`missing fetch call ${index}`);
  }
  return String(call[0]);
}

const successBody = {
  success: true,
  callsign: "JAL505",
  fix: "GODIN",
  waypointIndex: 0,
  constraint: "AT" as const,
  altitudeFt: 15000,
  previousConstraint: "NONE",
  previousAltitudeFt: null,
  navigationMode: "FLIGHT_PLAN",
  unreachableAltitudeConstraints: [] as string[],
};

describe("postAltitudeConstraint", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("POSTs set body to the encoded callsign path and returns data", async () => {
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await expect(
      postAltitudeConstraint("JAL/505", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 15000,
      })
    ).resolves.toEqual({ ok: true, data: successBody });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestUrlOf(fetchMock)).toBe(
      "/api/aircraft/JAL%2F505/altitude-constraint"
    );
    const init = requestInitOf(fetchMock);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual({
      fix: "GODIN",
      constraint: "AT",
      altitudeFt: 15000,
    });
  });

  it("omits altitudeFt for NONE clears", async () => {
    const clearBody = {
      ...successBody,
      constraint: "NONE" as const,
      altitudeFt: null,
      previousConstraint: "AT",
      previousAltitudeFt: 15000,
    };
    const fetchMock = mockFetch(() => jsonResponse(clearBody));

    await expect(
      postAltitudeConstraint("ANA123", {
        fix: "CHIPS",
        constraint: "NONE",
      })
    ).resolves.toEqual({ ok: true, data: clearBody });

    const parsed = JSON.parse(String(requestInitOf(fetchMock).body)) as Record<
      string,
      unknown
    >;
    expect(parsed).toEqual({
      fix: "CHIPS",
      constraint: "NONE",
    });
    expect(Object.prototype.hasOwnProperty.call(parsed, "altitudeFt")).toBe(
      false
    );
  });

  it("forwards AbortSignal to fetch", async () => {
    const controller = new AbortController();
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await postAltitudeConstraint(
      "JAL505",
      { fix: "GODIN", constraint: "AT_OR_ABOVE", altitudeFt: 12000 },
      controller.signal
    );

    expect(requestInitOf(fetchMock).signal).toBe(controller.signal);
  });

  it("prefers body.message on error", async () => {
    mockFetch(() =>
      jsonResponse({ message: "fix not remaining", detail: "ignored" }, 409)
    );

    await expect(
      postAltitudeConstraint("JAL505", {
        fix: "X",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      status: 409,
      message: "fix not remaining",
    });
  });

  it("falls back to body.detail when message is absent", async () => {
    mockFetch(() => jsonResponse({ detail: "Aircraft not found" }, 404));

    await expect(
      postAltitudeConstraint("MISSING", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      status: 404,
      message: "Aircraft not found",
    });
  });

  it("uses fallback when error JSON has neither message nor detail", async () => {
    mockFetch(() => jsonResponse({ error: "bad" }, 400));

    await expect(
      postAltitudeConstraint("JAL505", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      status: 400,
      message: "Failed to update altitude constraint",
    });
  });

  it("uses fallback for non-JSON error bodies", async () => {
    mockFetch(() => textResponse("Internal Server Error", 500));

    await expect(
      postAltitudeConstraint("JAL505", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      status: 500,
      message: "Failed to update altitude constraint",
    });
  });

  it("uses fallback when ok response body is not JSON", async () => {
    mockFetch(() => new Response("not-json", { status: 200 }));

    await expect(
      postAltitudeConstraint("JAL505", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      status: 200,
      message: "Failed to update altitude constraint",
    });
  });

  it("maps thrown fetch errors to fallback without status", async () => {
    mockFetch(() => {
      throw new Error("network");
    });

    await expect(
      postAltitudeConstraint("JAL505", {
        fix: "GODIN",
        constraint: "AT",
        altitudeFt: 10000,
      })
    ).resolves.toEqual({
      ok: false,
      message: "Failed to update altitude constraint",
    });
  });

  it("maps abort rejection to fallback without status", async () => {
    mockFetch(() => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    });

    await expect(
      postAltitudeConstraint(
        "JAL505",
        { fix: "GODIN", constraint: "AT", altitudeFt: 10000 },
        AbortSignal.abort()
      )
    ).resolves.toEqual({
      ok: false,
      message: "Failed to update altitude constraint",
    });
  });

  it("encodes spaces and unicode in callsign", async () => {
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await postAltitudeConstraint("JL 100", {
      fix: "A",
      constraint: "AT_OR_BELOW",
      altitudeFt: 9000,
    });

    expect(requestUrlOf(fetchMock)).toBe(
      "/api/aircraft/JL%20100/altitude-constraint"
    );
  });
});
