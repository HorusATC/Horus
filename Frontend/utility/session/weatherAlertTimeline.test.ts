import {
  formatWeatherAlertChangeRow,
  formatWeatherAlertSide,
  parseWeatherAlertChanges,
} from "./weatherAlertTimeline";

function weatherLine(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    kind: "WEATHER_ALERT_CHANGE",
    simTimeSeconds: 3,
    wallTime: "2026-12-27T00:00:00Z",
    callsign: "JAL512",
    fromIntensity: null,
    fromTrigger: null,
    toIntensity: "HEAVY",
    toTrigger: "INSIDE",
    ...overrides,
  });
}

describe("parseWeatherAlertChanges", () => {
  it("returns empty for empty text", () => {
    expect(parseWeatherAlertChanges("")).toEqual([]);
  });

  it("returns empty for whitespace-only text", () => {
    expect(parseWeatherAlertChanges(" \n\t\n ")).toEqual([]);
  });

  it("parses onset with null from fields", () => {
    expect(parseWeatherAlertChanges(weatherLine() + "\n")).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("parses intensity change", () => {
    const line = weatherLine({
      simTimeSeconds: 10,
      fromIntensity: "MODERATE",
      fromTrigger: "INSIDE",
      toIntensity: "HEAVY",
      toTrigger: "INSIDE",
    });
    expect(parseWeatherAlertChanges(line)).toEqual([
      {
        simTimeSeconds: 10,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: { intensity: "MODERATE", trigger: "INSIDE" },
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("parses extreme predicted onset", () => {
    const line = weatherLine({
      simTimeSeconds: 8,
      callsign: "JAL201",
      toIntensity: "EXTREME",
      toTrigger: "PREDICTED",
    });
    expect(parseWeatherAlertChanges(line)).toEqual([
      {
        simTimeSeconds: 8,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL201",
        from: null,
        to: { intensity: "EXTREME", trigger: "PREDICTED" },
      },
    ]);
  });

  it("parses trigger change", () => {
    const line = weatherLine({
      simTimeSeconds: 12,
      fromIntensity: "HEAVY",
      fromTrigger: "PREDICTED",
      toIntensity: "HEAVY",
      toTrigger: "INSIDE",
    });
    expect(parseWeatherAlertChanges(line)).toEqual([
      {
        simTimeSeconds: 12,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: { intensity: "HEAVY", trigger: "PREDICTED" },
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("parses clear with null to fields", () => {
    const line = weatherLine({
      simTimeSeconds: 20,
      callsign: "ANA101",
      fromIntensity: "MODERATE",
      fromTrigger: "PREDICTED",
      toIntensity: null,
      toTrigger: null,
    });
    expect(parseWeatherAlertChanges(line)).toEqual([
      {
        simTimeSeconds: 20,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "ANA101",
        from: { intensity: "MODERATE", trigger: "PREDICTED" },
        to: null,
      },
    ]);
  });

  it("accepts simTimeSeconds zero", () => {
    expect(
      parseWeatherAlertChanges(weatherLine({ simTimeSeconds: 0 }))
    ).toEqual([
      {
        simTimeSeconds: 0,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("accepts numeric wallTime from Jackson timestamps", () => {
    expect(
      parseWeatherAlertChanges(
        weatherLine({ wallTime: 1798347998.5, callsign: "JAL512" })
      )
    ).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "1798347998.5",
        callsign: "JAL512",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("accepts JSON with surrounding whitespace", () => {
    expect(parseWeatherAlertChanges(`  ${weatherLine()}  \n`)).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });

  it("ignores other kinds and keeps file order", () => {
    const text = [
      JSON.stringify({
        kind: "OPERATOR_INPUT",
        simTimeSeconds: 1,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "SKIP",
        fromIntensity: null,
        fromTrigger: null,
        toIntensity: "HEAVY",
        toTrigger: "INSIDE",
      }),
      weatherLine({ simTimeSeconds: 2, callsign: "AAA001" }),
      JSON.stringify({
        kind: "MSAW_ALERT_CHANGE",
        simTimeSeconds: 3,
        callsign: "BBB002",
      }),
      weatherLine({ simTimeSeconds: 4, callsign: "CCC003" }),
      "",
    ].join("\n");
    expect(parseWeatherAlertChanges(text).map((e) => e.callsign)).toEqual([
      "AAA001",
      "CCC003",
    ]);
  });

  it("skips malformed lines", () => {
    const text = [
      "not-json",
      "null",
      "42",
      "true",
      '"string"',
      "[]",
      weatherLine({ callsign: "" }),
      weatherLine({ callsign: 12 }),
      weatherLine({ simTimeSeconds: -1 }),
      weatherLine({ simTimeSeconds: 1.5 }),
      weatherLine({ simTimeSeconds: "3" }),
      weatherLine({ wallTime: "" }),
      weatherLine({ wallTime: true }),
      weatherLine({ wallTime: Number.NaN }),
      weatherLine({ fromIntensity: "HEAVY", fromTrigger: null }),
      weatherLine({ fromIntensity: null, fromTrigger: "INSIDE" }),
      weatherLine({ toIntensity: "LIGHT", toTrigger: "INSIDE" }),
      weatherLine({ toIntensity: "HEAVY", toTrigger: "CURRENT" }),
      weatherLine({ toIntensity: 1, toTrigger: "INSIDE" }),
      weatherLine({ toIntensity: "HEAVY", toTrigger: 1 }),
      weatherLine({ fromIntensity: 1, fromTrigger: "INSIDE" }),
      weatherLine({ fromIntensity: "HEAVY", fromTrigger: 1 }),
      weatherLine({ callsign: "OK001" }),
    ].join("\n");
    expect(parseWeatherAlertChanges(text)).toEqual([
      {
        simTimeSeconds: 3,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "OK001",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      },
    ]);
  });
});

describe("formatWeatherAlertSide", () => {
  it("formats absent as em dash", () => {
    expect(formatWeatherAlertSide(null)).toBe("—");
  });

  it("formats intensity and trigger", () => {
    expect(
      formatWeatherAlertSide({ intensity: "EXTREME", trigger: "PREDICTED" })
    ).toBe("EXTREME/PREDICTED");
  });
});

describe("formatWeatherAlertChangeRow", () => {
  it("joins sim time, callsign, and from → to", () => {
    expect(
      formatWeatherAlertChangeRow({
        simTimeSeconds: 75,
        wallTime: "2026-12-27T00:00:00Z",
        callsign: "JAL512",
        from: null,
        to: { intensity: "HEAVY", trigger: "INSIDE" },
      })
    ).toBe("00:01:15 JAL512 — → HEAVY/INSIDE");
  });
});
