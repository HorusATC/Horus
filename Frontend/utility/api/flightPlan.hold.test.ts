import {
  defaultHoldLegMinutes,
  holdAtFix,
  HOLD_STANDARD_LEG_ALTITUDE_FT,
  HOLD_STANDARD_LEG_MINUTES_ABOVE_14000_FT,
  HOLD_STANDARD_LEG_MINUTES_AT_OR_BELOW_14000_FT,
} from "./flightPlan";

describe("defaultHoldLegMinutes", () => {
  it("uses 1.0 min at or below 14,000 ft", () => {
    expect(defaultHoldLegMinutes(HOLD_STANDARD_LEG_ALTITUDE_FT)).toBe(
      HOLD_STANDARD_LEG_MINUTES_AT_OR_BELOW_14000_FT
    );
    expect(defaultHoldLegMinutes(5000)).toBe(
      HOLD_STANDARD_LEG_MINUTES_AT_OR_BELOW_14000_FT
    );
  });

  it("uses 1.5 min above 14,000 ft", () => {
    expect(defaultHoldLegMinutes(HOLD_STANDARD_LEG_ALTITUDE_FT + 1)).toBe(
      HOLD_STANDARD_LEG_MINUTES_ABOVE_14000_FT
    );
  });
});

describe("holdAtFix efcTime", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function mockOkFetch(): jest.Mock {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as typeof fetch;
    return fetchMock;
  }

  function bodyOf(fetchMock: jest.Mock): Record<string, unknown> {
    const call = fetchMock.mock.calls[0] as
      | [unknown, RequestInit | undefined]
      | undefined;
    const init = call?.[1];
    return JSON.parse(String(init?.body)) as Record<string, unknown>;
  }

  it("includes efcTime when a non-empty value is provided", async () => {
    const fetchMock = mockOkFetch();
    await expect(
      holdAtFix("JAL123", {
        fixName: "ABENO",
        turnDirection: "RIGHT",
        inboundCourseDeg: 90,
        leg: { kind: "minutes", legMinutes: 1 },
        efcTime: "1430",
      })
    ).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/aircraft/JAL123/hold",
      expect.objectContaining({ method: "POST" })
    );
    expect(bodyOf(fetchMock)).toEqual({
      fixName: "ABENO",
      turnDirection: "RIGHT",
      inboundCourseDeg: 90,
      legMinutes: 1,
      efcTime: "1430",
    });
  });

  it("trims efcTime before sending", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      efcTime: " 0930 ",
    });
    expect(bodyOf(fetchMock).efcTime).toBe("0930");
  });

  it("omits efcTime when the param is omitted", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      turnDirection: "LEFT",
      leg: { kind: "nm", legNm: 4 },
    });
    const body = bodyOf(fetchMock);
    expect(body).toEqual({
      fixName: "ABENO",
      turnDirection: "LEFT",
      legNm: 4,
    });
    expect(Object.prototype.hasOwnProperty.call(body, "efcTime")).toBe(false);
  });

  it("omits efcTime when blank or whitespace-only", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      efcTime: "",
    });
    expect(
      Object.prototype.hasOwnProperty.call(bodyOf(fetchMock), "efcTime")
    ).toBe(false);

    await holdAtFix("JAL123", {
      fixName: "ABENO",
      efcTime: "   ",
    });
    expect(
      Object.prototype.hasOwnProperty.call(bodyOf(fetchMock), "efcTime")
    ).toBe(false);
  });
});

describe("holdAtFix eatTime", () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  function mockOkFetch(): jest.Mock {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as typeof fetch;
    return fetchMock;
  }

  function bodyOf(fetchMock: jest.Mock): Record<string, unknown> {
    const call = fetchMock.mock.calls[0] as
      | [unknown, RequestInit | undefined]
      | undefined;
    const init = call?.[1];
    return JSON.parse(String(init?.body)) as Record<string, unknown>;
  }

  it("includes eatTime when a non-empty value is provided", async () => {
    const fetchMock = mockOkFetch();
    await expect(
      holdAtFix("JAL123", {
        fixName: "ABENO",
        turnDirection: "RIGHT",
        inboundCourseDeg: 90,
        leg: { kind: "minutes", legMinutes: 1 },
        eatTime: "1445",
      })
    ).resolves.toBe(true);

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/aircraft/JAL123/hold",
      expect.objectContaining({ method: "POST" })
    );
    expect(bodyOf(fetchMock)).toEqual({
      fixName: "ABENO",
      turnDirection: "RIGHT",
      inboundCourseDeg: 90,
      legMinutes: 1,
      eatTime: "1445",
    });
  });

  it("trims eatTime before sending", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      eatTime: " 1445 ",
    });
    expect(bodyOf(fetchMock).eatTime).toBe("1445");
  });

  it("omits eatTime when the param is omitted", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      turnDirection: "LEFT",
      leg: { kind: "nm", legNm: 4 },
    });
    const body = bodyOf(fetchMock);
    expect(body).toEqual({
      fixName: "ABENO",
      turnDirection: "LEFT",
      legNm: 4,
    });
    expect(Object.prototype.hasOwnProperty.call(body, "eatTime")).toBe(false);
  });

  it("omits eatTime when blank or whitespace-only", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      eatTime: "",
    });
    expect(
      Object.prototype.hasOwnProperty.call(bodyOf(fetchMock), "eatTime")
    ).toBe(false);

    await holdAtFix("JAL123", {
      fixName: "ABENO",
      eatTime: "   ",
    });
    expect(
      Object.prototype.hasOwnProperty.call(bodyOf(fetchMock), "eatTime")
    ).toBe(false);
  });

  it("sends both efcTime and eatTime when both are provided", async () => {
    const fetchMock = mockOkFetch();
    await holdAtFix("JAL123", {
      fixName: "ABENO",
      efcTime: "1430",
      eatTime: "1445",
    });
    expect(bodyOf(fetchMock)).toEqual({
      fixName: "ABENO",
      turnDirection: "RIGHT",
      efcTime: "1430",
      eatTime: "1445",
    });
  });
});
