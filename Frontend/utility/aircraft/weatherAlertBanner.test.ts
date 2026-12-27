import { describe, it, expect } from "@jest/globals";
import {
  WEATHER_ALERT_BANNER_MAX_LINES,
  buildWeatherAlertBannerContent,
  compareWeatherAlertBannerRows,
  formatWeatherAlertBannerLine,
  type WeatherAlertBannerRow,
} from "./weatherAlertBanner";

function row(
  callsign: string,
  trigger: WeatherAlertBannerRow["trigger"],
  intensity: WeatherAlertBannerRow["intensity"]
): WeatherAlertBannerRow {
  return {
    callsign,
    trigger,
    intensity,
    line: formatWeatherAlertBannerLine(callsign, { trigger, intensity }),
  };
}

describe("formatWeatherAlertBannerLine", () => {
  it("formats callsign trigger intensity", () => {
    expect(
      formatWeatherAlertBannerLine("JAL123", {
        trigger: "INSIDE",
        intensity: "HEAVY",
      })
    ).toBe("JAL123 INSIDE HEAVY");
    expect(
      formatWeatherAlertBannerLine("ANA45", {
        trigger: "PREDICTED",
        intensity: "EXTREME",
      })
    ).toBe("ANA45 PREDICTED EXTREME");
  });
});

describe("compareWeatherAlertBannerRows", () => {
  it("orders INSIDE before PREDICTED", () => {
    expect(
      compareWeatherAlertBannerRows(
        row("ZZZ", "INSIDE", "MODERATE"),
        row("AAA", "PREDICTED", "EXTREME")
      )
    ).toBeLessThan(0);
  });

  it("orders EXTREME before HEAVY before MODERATE within the same trigger", () => {
    expect(
      compareWeatherAlertBannerRows(
        row("AAA", "INSIDE", "EXTREME"),
        row("AAA", "INSIDE", "HEAVY")
      )
    ).toBeLessThan(0);
    expect(
      compareWeatherAlertBannerRows(
        row("AAA", "INSIDE", "HEAVY"),
        row("AAA", "INSIDE", "MODERATE")
      )
    ).toBeLessThan(0);
  });

  it("orders callsign ascending when trigger and intensity match", () => {
    expect(
      compareWeatherAlertBannerRows(
        row("ANA1", "INSIDE", "HEAVY"),
        row("JAL1", "INSIDE", "HEAVY")
      )
    ).toBeLessThan(0);
    expect(
      compareWeatherAlertBannerRows(
        row("JAL1", "INSIDE", "HEAVY"),
        row("ANA1", "INSIDE", "HEAVY")
      )
    ).toBeGreaterThan(0);
    expect(
      compareWeatherAlertBannerRows(
        row("JAL1", "INSIDE", "HEAVY"),
        row("JAL1", "INSIDE", "HEAVY")
      )
    ).toBe(0);
  });
});

describe("buildWeatherAlertBannerContent", () => {
  it("returns null when no aircraft have an active weatherAlert", () => {
    expect(buildWeatherAlertBannerContent([])).toBeNull();
    expect(
      buildWeatherAlertBannerContent([
        { callsign: "JAL1", weatherAlert: null },
        { callsign: "ANA1" },
        {
          callsign: "SKY1",
          weatherAlert: { intensity: "LIGHT" as never, trigger: "INSIDE" },
        },
      ])
    ).toBeNull();
  });

  it("sorts INSIDE before PREDICTED then intensity then callsign", () => {
    const content = buildWeatherAlertBannerContent([
      {
        callsign: "ZZZ9",
        weatherAlert: { intensity: "MODERATE", trigger: "PREDICTED" },
      },
      {
        callsign: "JAL2",
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
      },
      {
        callsign: "ANA1",
        weatherAlert: { intensity: "EXTREME", trigger: "PREDICTED" },
      },
      {
        callsign: "JAL1",
        weatherAlert: { intensity: "HEAVY", trigger: "INSIDE" },
      },
      {
        callsign: "BBB1",
        weatherAlert: { intensity: "EXTREME", trigger: "INSIDE" },
      },
    ]);
    expect(content).not.toBeNull();
    expect(content!.rows.map((r) => r.line)).toEqual([
      "BBB1 INSIDE EXTREME",
      "JAL1 INSIDE HEAVY",
      "JAL2 INSIDE HEAVY",
      "ANA1 PREDICTED EXTREME",
      "ZZZ9 PREDICTED MODERATE",
    ]);
    expect(content!.moreCount).toBe(0);
  });

  it("caps visible rows and reports overflow", () => {
    const aircraft = Array.from({ length: 7 }, (_, i) => ({
      callsign: `AC${String(i).padStart(2, "0")}`,
      weatherAlert: {
        intensity: "MODERATE" as const,
        trigger: "INSIDE" as const,
      },
    }));
    const content = buildWeatherAlertBannerContent(aircraft);
    expect(content).not.toBeNull();
    expect(content!.rows).toHaveLength(WEATHER_ALERT_BANNER_MAX_LINES);
    expect(content!.rows.map((r) => r.callsign)).toEqual([
      "AC00",
      "AC01",
      "AC02",
      "AC03",
      "AC04",
    ]);
    expect(content!.moreCount).toBe(2);
  });

  it("keeps moreCount at zero when at or under the cap", () => {
    const five = Array.from({ length: 5 }, (_, i) => ({
      callsign: `X${i}`,
      weatherAlert: {
        intensity: "HEAVY" as const,
        trigger: "PREDICTED" as const,
      },
    }));
    expect(buildWeatherAlertBannerContent(five)!.moreCount).toBe(0);
  });
});
