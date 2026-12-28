import {
  formatWeatherChangeRow,
  parseWeatherChanges,
} from "./weatherChangeTimeline";

function operatorLine(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    kind: "OPERATOR_INPUT",
    simTimeSeconds: 3,
    wallTime: "2026-12-28T00:00:00Z",
    method: "PUT",
    pathPattern: "/api/scenario/weather",
    path: "/api/scenario/weather",
    callsign: null,
    status: 200,
    body: JSON.stringify({ cells: [{ latitude: 35.5 }] }),
    bodyTruncated: false,
    ...overrides,
  });
}

describe("parseWeatherChanges", () => {
  it("returns empty for empty text", () => {
    expect(parseWeatherChanges("")).toEqual([]);
  });

  it("returns empty for whitespace-only text", () => {
    expect(parseWeatherChanges(" \n\t\n ")).toEqual([]);
  });

  it("parses successful weather cells put with singular summary", () => {
    expect(parseWeatherChanges(operatorLine() + "\n")).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "1 cell",
      },
    ]);
  });

  it("parses weather cells put with plural summary", () => {
    expect(
      parseWeatherChanges(
        operatorLine({ body: JSON.stringify({ cells: [{}, {}] }) })
      )[0]?.summary
    ).toBe("2 cells");
  });

  it("parses successful wind profile put including clear", () => {
    const line = operatorLine({
      simTimeSeconds: 10,
      pathPattern: "/api/scenario/wind-profile",
      path: "/api/scenario/wind-profile",
      body: JSON.stringify({ levels: [] }),
    });
    expect(parseWeatherChanges(line)).toEqual([
      {
        simTimeSeconds: 10,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "WIND PROFILE",
        summary: "0 levels",
      },
    ]);
  });

  it("parses wind profile put with singular and plural levels", () => {
    expect(
      parseWeatherChanges(
        operatorLine({
          pathPattern: "/api/scenario/wind-profile",
          path: "/api/scenario/wind-profile",
          body: JSON.stringify({
            levels: [{ altitudeFt: 0, directionDeg: 90, speedKt: 10 }],
          }),
        })
      )[0]?.summary
    ).toBe("1 level");
    expect(
      parseWeatherChanges(
        operatorLine({
          pathPattern: "/api/scenario/wind-profile",
          path: "/api/scenario/wind-profile",
          body: JSON.stringify({
            levels: [
              { altitudeFt: 0, directionDeg: 90, speedKt: 10 },
              { altitudeFt: 10000, directionDeg: 180, speedKt: 20 },
            ],
          }),
        })
      )[0]?.summary
    ).toBe("2 levels");
  });

  it("parses scenario load with weather block", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({
        scenarioName: "demo",
        weather: {
          cells: [{}, {}],
          windProfile: [{}],
        },
      }),
    });
    expect(parseWeatherChanges(line)).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "SCENARIO LOAD",
        summary: "2 cells, 1 level",
      },
    ]);
  });

  it("parses scenario load with one cell and two levels", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({
        weather: { cells: [{}], windProfile: [{}, {}] },
      }),
    });
    expect(parseWeatherChanges(line)[0]?.summary).toBe("1 cell, 2 levels");
  });

  it("parses scenario load without weather as no weather", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({ scenarioName: "plain", aircraft: [] }),
    });
    expect(parseWeatherChanges(line)).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "SCENARIO LOAD",
        summary: "no weather",
      },
    ]);
  });

  it("treats load weather null as no weather", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({ weather: null }),
    });
    expect(parseWeatherChanges(line)[0]?.summary).toBe("no weather");
  });

  it("treats load weather without windProfile as zero levels", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({
        weather: { cells: [{}] },
      }),
    });
    expect(parseWeatherChanges(line)[0]?.summary).toBe("1 cell, 0 levels");
  });

  it("filters non-2xx inputs and keeps status 299", () => {
    const text = [
      operatorLine({ status: 400, simTimeSeconds: 1 }),
      operatorLine({ status: 500, simTimeSeconds: 2 }),
      operatorLine({ status: 199, simTimeSeconds: 3 }),
      operatorLine({ status: 300, simTimeSeconds: 4 }),
      operatorLine({ status: 200.5, simTimeSeconds: 6 }),
      operatorLine({ status: 299, simTimeSeconds: 7, body: '{"cells":[{}]}' }),
      operatorLine({ status: 204, simTimeSeconds: 5, body: '{"cells":[]}' }),
    ].join("\n");
    expect(parseWeatherChanges(text)).toEqual([
      {
        simTimeSeconds: 7,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "1 cell",
      },
      {
        simTimeSeconds: 5,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "0 cells",
      },
    ]);
  });

  it("uses details unavailable for truncated parseable bodies", () => {
    expect(
      parseWeatherChanges(
        operatorLine({
          bodyTruncated: true,
          body: JSON.stringify({ cells: [{}, {}] }),
        })
      )
    ).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "details unavailable",
      },
    ]);
  });

  it("uses details unavailable for unparsable bodies", () => {
    expect(parseWeatherChanges(operatorLine({ body: "not-json" }))).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "details unavailable",
      },
    ]);
  });

  it("uses details unavailable for unparsable wind and load bodies", () => {
    expect(
      parseWeatherChanges(
        operatorLine({
          pathPattern: "/api/scenario/wind-profile",
          path: "/api/scenario/wind-profile",
          body: "not-json",
        })
      )[0]?.summary
    ).toBe("details unavailable");
    expect(
      parseWeatherChanges(
        operatorLine({
          method: "POST",
          pathPattern: "/api/scenario/load",
          path: "/api/scenario/load",
          body: "not-json",
        })
      )[0]?.summary
    ).toBe("details unavailable");
  });

  it("uses details unavailable when load body parses to a non-object", () => {
    expect(
      parseWeatherChanges(
        operatorLine({
          method: "POST",
          pathPattern: "/api/scenario/load",
          path: "/api/scenario/load",
          body: "[]",
        })
      )[0]?.summary
    ).toBe("details unavailable");
    expect(
      parseWeatherChanges(
        operatorLine({
          method: "POST",
          pathPattern: "/api/scenario/load",
          path: "/api/scenario/load",
          body: '"plain"',
        })
      )[0]?.summary
    ).toBe("details unavailable");
  });

  it("treats explicit null windProfile on load as zero levels", () => {
    const line = operatorLine({
      method: "POST",
      pathPattern: "/api/scenario/load",
      path: "/api/scenario/load",
      body: JSON.stringify({
        weather: { cells: [{}], windProfile: null },
      }),
    });
    expect(parseWeatherChanges(line)[0]?.summary).toBe("1 cell, 0 levels");
  });

  it("uses details unavailable when body is not a string", () => {
    expect(parseWeatherChanges(operatorLine({ body: 12 }))).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "details unavailable",
      },
    ]);
    expect(
      parseWeatherChanges(
        operatorLine({
          body: [JSON.stringify({ cells: [{}, {}] })],
        })
      )[0]?.summary
    ).toBe("details unavailable");
  });

  it("keeps file order across kinds", () => {
    const text = [
      operatorLine({
        simTimeSeconds: 1,
        method: "POST",
        pathPattern: "/api/scenario/load",
        path: "/api/scenario/load",
        body: JSON.stringify({ scenarioName: "a" }),
      }),
      operatorLine({
        simTimeSeconds: 2,
        body: JSON.stringify({ cells: [{}, {}, {}] }),
      }),
      operatorLine({
        simTimeSeconds: 3,
        pathPattern: "/api/scenario/wind-profile",
        path: "/api/scenario/wind-profile",
        body: JSON.stringify({ levels: [{}] }),
      }),
    ].join("\n");
    expect(parseWeatherChanges(text).map((e) => e.kind)).toEqual([
      "SCENARIO LOAD",
      "CELLS",
      "WIND PROFILE",
    ]);
  });

  it("accepts simTimeSeconds zero", () => {
    expect(
      parseWeatherChanges(operatorLine({ simTimeSeconds: 0 }))[0]
        ?.simTimeSeconds
    ).toBe(0);
  });

  it("ignores other paths kinds and malformed lines", () => {
    const text = [
      "not-json",
      "null",
      "[]",
      "true",
      "42",
      operatorLine({
        kind: "WEATHER_ALERT_CHANGE",
        pathPattern: "/api/scenario/weather",
      }),
      operatorLine({
        method: "GET",
        pathPattern: "/api/scenario/weather",
      }),
      operatorLine({
        method: "POST",
        pathPattern: "/api/scenario/weather",
      }),
      operatorLine({
        method: "PUT",
        pathPattern: "/api/scenario/load",
      }),
      operatorLine({
        method: "POST",
        pathPattern: "/api/scenario/wind-profile",
        path: "/api/scenario/wind-profile",
        body: JSON.stringify({ levels: [] }),
      }),
      operatorLine({
        pathPattern: "/api/aircraft/control/{callsign}",
        path: "/api/aircraft/control/JAL1",
      }),
      operatorLine({ simTimeSeconds: -1 }),
      operatorLine({ simTimeSeconds: 1.5 }),
      operatorLine({ simTimeSeconds: "3" }),
      operatorLine({ wallTime: "" }),
      operatorLine({ wallTime: true }),
      operatorLine({ status: "200" }),
      operatorLine({ pathPattern: 12 }),
      operatorLine({ body: JSON.stringify({ cells: "x" }) }),
      operatorLine({
        pathPattern: "/api/scenario/wind-profile",
        body: JSON.stringify({ levels: "x" }),
      }),
      operatorLine({
        method: "POST",
        pathPattern: "/api/scenario/load",
        body: JSON.stringify({ weather: { cells: "x" } }),
      }),
      operatorLine({
        method: "POST",
        pathPattern: "/api/scenario/load",
        body: JSON.stringify({ weather: "storm" }),
      }),
      operatorLine({
        method: "POST",
        pathPattern: "/api/scenario/load",
        body: JSON.stringify({ weather: { cells: [{}], windProfile: "x" } }),
      }),
      operatorLine({ callsign: "IGNORED", simTimeSeconds: 9 }),
    ].join("\n");
    expect(parseWeatherChanges(text)).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "details unavailable",
      },
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "WIND PROFILE",
        summary: "details unavailable",
      },
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "SCENARIO LOAD",
        summary: "details unavailable",
      },
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "SCENARIO LOAD",
        summary: "details unavailable",
      },
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "SCENARIO LOAD",
        summary: "details unavailable",
      },
      {
        simTimeSeconds: 9,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "CELLS",
        summary: "1 cell",
      },
    ]);
  });

  it("accepts numeric wallTime", () => {
    expect(
      parseWeatherChanges(operatorLine({ wallTime: 1798347998.5 }))
    ).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "1798347998.5",
        kind: "CELLS",
        summary: "1 cell",
      },
    ]);
  });
});

describe("formatWeatherChangeRow", () => {
  it("joins sim time kind and summary", () => {
    expect(
      formatWeatherChangeRow({
        simTimeSeconds: 75,
        wallTime: "2026-12-28T00:00:00Z",
        kind: "WIND PROFILE",
        summary: "2 levels",
      })
    ).toBe("00:01:15 WIND PROFILE 2 levels");
  });
});
