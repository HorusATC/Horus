import { describe, it, expect } from "@jest/globals";
import {
  WEATHER_ALERT_COLORS,
  isWeatherAlertIntensity,
  isWeatherAlertTrigger,
  parseWeatherAlert,
  weatherAlertColor,
  weatherAlertLabel,
  type WeatherAlertIntensity,
  type WeatherAlertTrigger,
} from "./weatherAlert";

describe("isWeatherAlertIntensity", () => {
  it("accepts MODERATE HEAVY EXTREME", () => {
    expect(isWeatherAlertIntensity("MODERATE")).toBe(true);
    expect(isWeatherAlertIntensity("HEAVY")).toBe(true);
    expect(isWeatherAlertIntensity("EXTREME")).toBe(true);
  });

  it("rejects LIGHT and unrelated values", () => {
    expect(isWeatherAlertIntensity("LIGHT")).toBe(false);
    expect(isWeatherAlertIntensity("SEVERE")).toBe(false);
    expect(isWeatherAlertIntensity(null)).toBe(false);
    expect(isWeatherAlertIntensity(undefined)).toBe(false);
  });
});

describe("isWeatherAlertTrigger", () => {
  it("accepts INSIDE and PREDICTED", () => {
    expect(isWeatherAlertTrigger("INSIDE")).toBe(true);
    expect(isWeatherAlertTrigger("PREDICTED")).toBe(true);
  });

  it("rejects CURRENT and unrelated values", () => {
    expect(isWeatherAlertTrigger("CURRENT")).toBe(false);
    expect(isWeatherAlertTrigger(null)).toBe(false);
    expect(isWeatherAlertTrigger(undefined)).toBe(false);
  });
});

describe("WEATHER_ALERT_COLORS", () => {
  it("matches radar weather cell intensity colours", () => {
    expect(WEATHER_ALERT_COLORS.MODERATE).toBe("#d29922");
    expect(WEATHER_ALERT_COLORS.HEAVY).toBe("#f85149");
    expect(WEATHER_ALERT_COLORS.EXTREME).toBe("#bc8cff");
  });

  it("covers every WeatherAlertIntensity via satisfies Record", () => {
    const intensities: WeatherAlertIntensity[] = [
      "MODERATE",
      "HEAVY",
      "EXTREME",
    ];
    intensities.forEach((intensity) => {
      expect(WEATHER_ALERT_COLORS[intensity]).toBeTruthy();
      expect(weatherAlertColor(intensity)).toBe(
        WEATHER_ALERT_COLORS[intensity]
      );
    });
  });
});

describe("weatherAlertLabel", () => {
  it("uses WX for INSIDE and WX? for PREDICTED", () => {
    const triggers: WeatherAlertTrigger[] = ["INSIDE", "PREDICTED"];
    expect(weatherAlertLabel(triggers[0]!)).toBe("WX");
    expect(weatherAlertLabel(triggers[1]!)).toBe("WX?");
  });
});

describe("parseWeatherAlert", () => {
  it("parses a valid INSIDE DTO", () => {
    expect(
      parseWeatherAlert({ intensity: "HEAVY", trigger: "INSIDE" })
    ).toEqual({ intensity: "HEAVY", trigger: "INSIDE" });
  });

  it("parses a valid PREDICTED DTO", () => {
    expect(
      parseWeatherAlert({ intensity: "MODERATE", trigger: "PREDICTED" })
    ).toEqual({ intensity: "MODERATE", trigger: "PREDICTED" });
  });

  it("treats missing payloads as no alert", () => {
    expect(parseWeatherAlert(null)).toBeNull();
    expect(parseWeatherAlert(undefined)).toBeNull();
  });

  it("treats invalid intensity or trigger as no alert", () => {
    expect(
      parseWeatherAlert({ intensity: "LIGHT", trigger: "INSIDE" })
    ).toBeNull();
    expect(
      parseWeatherAlert({ intensity: "HEAVY", trigger: "CURRENT" })
    ).toBeNull();
    expect(
      parseWeatherAlert({ intensity: "SEVERE", trigger: "PREDICTED" })
    ).toBeNull();
    expect(parseWeatherAlert({ intensity: "HEAVY" })).toBeNull();
    expect(parseWeatherAlert({ trigger: "INSIDE" })).toBeNull();
    expect(parseWeatherAlert({})).toBeNull();
  });
});
