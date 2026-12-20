import { postEmergency } from "./emergency";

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
  emergency: "MAYDAY" as const,
};

describe("postEmergency", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("POSTs emergency body to the encoded callsign path and returns data", async () => {
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await expect(postEmergency("JAL/505", "MAYDAY")).resolves.toEqual({
      ok: true,
      data: successBody,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestUrlOf(fetchMock)).toBe("/api/aircraft/JAL%2F505/emergency");
    const init = requestInitOf(fetchMock);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual({ emergency: "MAYDAY" });
  });

  it("forwards AbortSignal to fetch", async () => {
    const controller = new AbortController();
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await postEmergency("JAL505", "PAN_PAN", controller.signal);

    expect(requestInitOf(fetchMock).signal).toBe(controller.signal);
  });

  it("prefers body.message on 400", async () => {
    mockFetch(() =>
      jsonResponse(
        { message: "Invalid emergency status", detail: "ignored" },
        400
      )
    );

    await expect(postEmergency("JAL505", "MAYDAY")).resolves.toEqual({
      ok: false,
      status: 400,
      message: "Invalid emergency status",
    });
  });

  it("falls back to body.detail on 404", async () => {
    mockFetch(() => jsonResponse({ detail: "Aircraft not found" }, 404));

    await expect(postEmergency("MISSING", "MAYDAY")).resolves.toEqual({
      ok: false,
      status: 404,
      message: "Aircraft not found",
    });
  });

  it("returns 409 with body.message for tower handoff", async () => {
    mockFetch(() =>
      jsonResponse(
        {
          message: "Aircraft released from approach control",
          errorCode: "APPROACH_CONTROL_RELEASED",
        },
        409
      )
    );

    await expect(postEmergency("JAL505", "MAYDAY")).resolves.toEqual({
      ok: false,
      status: 409,
      message: "Aircraft released from approach control",
    });
  });

  it("uses fallback when error JSON has neither message nor detail", async () => {
    mockFetch(() => jsonResponse({ error: "bad" }, 400));

    await expect(postEmergency("JAL505", "MAYDAY")).resolves.toEqual({
      ok: false,
      status: 400,
      message: "Failed to update emergency flag",
    });
  });

  it("uses fallback for non-JSON error bodies", async () => {
    mockFetch(() => textResponse("Internal Server Error", 500));

    await expect(postEmergency("JAL505", "MAYDAY")).resolves.toEqual({
      ok: false,
      status: 500,
      message: "Failed to update emergency flag",
    });
  });

  it("uses fallback when ok response body is not JSON", async () => {
    mockFetch(() => new Response("not-json", { status: 200 }));

    await expect(postEmergency("JAL505", "NONE")).resolves.toEqual({
      ok: false,
      status: 200,
      message: "Failed to update emergency flag",
    });
  });

  it("maps thrown fetch errors to fallback without status", async () => {
    mockFetch(() => {
      throw new Error("network");
    });

    await expect(postEmergency("JAL505", "MAYDAY")).resolves.toEqual({
      ok: false,
      message: "Failed to update emergency flag",
    });
  });
});
