import { postSectorHandoff } from "./sectorHandoff";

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
  sectorHandoff: true,
};

describe("postSectorHandoff", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("POSTs handedOff body to the encoded callsign path and returns sectorHandoff", async () => {
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await expect(postSectorHandoff("JAL/505", true)).resolves.toEqual({
      ok: true,
      status: 200,
      sectorHandoff: true,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestUrlOf(fetchMock)).toBe(
      "/api/aircraft/JAL%2F505/sector-handoff"
    );
    const init = requestInitOf(fetchMock);
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
    expect(JSON.parse(String(init.body))).toEqual({ handedOff: true });
  });

  it("POSTs handedOff false to clear", async () => {
    const fetchMock = mockFetch(() =>
      jsonResponse({
        success: true,
        callsign: "JAL505",
        sectorHandoff: false,
      })
    );

    await expect(postSectorHandoff("JAL505", false)).resolves.toEqual({
      ok: true,
      status: 200,
      sectorHandoff: false,
    });
    expect(JSON.parse(String(requestInitOf(fetchMock).body))).toEqual({
      handedOff: false,
    });
  });

  it("forwards AbortSignal to fetch", async () => {
    const controller = new AbortController();
    const fetchMock = mockFetch(() => jsonResponse(successBody));

    await postSectorHandoff("JAL505", true, controller.signal);

    expect(requestInitOf(fetchMock).signal).toBe(controller.signal);
  });

  it("prefers body.message on 400", async () => {
    mockFetch(() =>
      jsonResponse({ message: "handedOff is required", detail: "ignored" }, 400)
    );

    await expect(postSectorHandoff("JAL505", true)).resolves.toEqual({
      ok: false,
      status: 400,
      message: "handedOff is required",
    });
  });

  it("falls back to body.detail on 404", async () => {
    mockFetch(() => jsonResponse({ detail: "Aircraft not found" }, 404));

    await expect(postSectorHandoff("MISSING", true)).resolves.toEqual({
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

    await expect(postSectorHandoff("JAL505", true)).resolves.toEqual({
      ok: false,
      status: 409,
      message: "Aircraft released from approach control",
    });
  });

  it("uses fallback when error JSON has neither message nor detail", async () => {
    mockFetch(() => jsonResponse({ error: "bad" }, 400));

    await expect(postSectorHandoff("JAL505", true)).resolves.toEqual({
      ok: false,
      status: 400,
      message: "Failed to update sector handoff",
    });
  });

  it("uses fallback for non-JSON error bodies", async () => {
    mockFetch(() => textResponse("Internal Server Error", 500));

    await expect(postSectorHandoff("JAL505", true)).resolves.toEqual({
      ok: false,
      status: 500,
      message: "Failed to update sector handoff",
    });
  });

  it("uses fallback when ok response body is not JSON", async () => {
    mockFetch(() => new Response("not-json", { status: 200 }));

    await expect(postSectorHandoff("JAL505", false)).resolves.toEqual({
      ok: false,
      status: 200,
      message: "Failed to update sector handoff",
    });
  });

  it("maps thrown fetch errors to fallback with status 0", async () => {
    mockFetch(() => {
      throw new Error("network");
    });

    await expect(postSectorHandoff("JAL505", true)).resolves.toEqual({
      ok: false,
      status: 0,
      message: "Failed to update sector handoff",
    });
  });
});
