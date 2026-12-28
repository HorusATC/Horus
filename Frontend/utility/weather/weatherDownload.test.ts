import { parseScenarioJson } from "@/utility/api/scenario";
import type { WeatherCell } from "@/utility/api/weather";
import type { WindProfileLevel } from "@/utility/api/windProfile";
import {
  serializeLiveWeatherForDownload,
  weatherDownloadFilename,
  weatherDownloadJsonText,
} from "./weatherDownload";

const baseCell: WeatherCell = {
  latitude: 35.55,
  longitude: 139.78,
  radiusNm: 10,
  intensity: "MODERATE",
  baseAltitudeFt: null,
  topAltitudeFt: null,
  driftSpeedKt: null,
  driftHeadingDeg: null,
};

const driftedCell: WeatherCell = {
  latitude: 35.6501,
  longitude: 139.8902,
  radiusNm: 12,
  intensity: "HEAVY",
  baseAltitudeFt: 1000,
  topAltitudeFt: 20000,
  driftSpeedKt: 40,
  driftHeadingDeg: 90,
};

const windLevels: WindProfileLevel[] = [
  { altitudeFt: 0, directionDeg: 270, speedKt: 10 },
  { altitudeFt: 10000, directionDeg: 250, speedKt: 30 },
];

describe("serializeLiveWeatherForDownload", () => {
  it("omits null and undefined optional cell fields", () => {
    const document = serializeLiveWeatherForDownload({
      cells: [baseCell],
    });
    expect(document).toEqual({
      weather: {
        cells: [
          {
            latitude: 35.55,
            longitude: 139.78,
            radiusNm: 10,
            intensity: "MODERATE",
          },
        ],
      },
    });
    expect(Object.keys(document.weather.cells[0]!).sort()).toEqual([
      "intensity",
      "latitude",
      "longitude",
      "radiusNm",
    ]);
  });

  it("keeps drift and altitude when present and preserves cell order", () => {
    const document = serializeLiveWeatherForDownload({
      cells: [baseCell, driftedCell],
      windProfile: windLevels,
    });
    expect(document.weather.cells).toEqual([
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
      {
        latitude: 35.6501,
        longitude: 139.8902,
        radiusNm: 12,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 20000,
        driftSpeedKt: 40,
        driftHeadingDeg: 90,
      },
    ]);
    expect(document.weather.windProfile).toEqual(windLevels);
  });

  it("omits windProfile when empty or absent", () => {
    expect(
      serializeLiveWeatherForDownload({ cells: [], windProfile: [] }).weather
    ).toEqual({ cells: [] });
    expect(
      Object.prototype.hasOwnProperty.call(
        serializeLiveWeatherForDownload({ cells: [] }).weather,
        "windProfile"
      )
    ).toBe(false);
    expect(
      Object.prototype.hasOwnProperty.call(
        serializeLiveWeatherForDownload({ cells: [], windProfile: [] }).weather,
        "windProfile"
      )
    ).toBe(false);
  });

  it("downloads empty weather as weather.cells empty array", () => {
    expect(serializeLiveWeatherForDownload({ cells: [] })).toEqual({
      weather: { cells: [] },
    });
  });

  it("round-trips downloaded JSON through parseScenarioJson", () => {
    const document = serializeLiveWeatherForDownload({
      cells: [driftedCell, baseCell],
      windProfile: windLevels,
    });
    const parsedFile = JSON.parse(weatherDownloadJsonText(document)) as {
      weather: unknown;
    };
    const scenario = parseScenarioJson(
      JSON.stringify({ aircraft: [], ...parsedFile })
    );
    expect(scenario.weather).toEqual(document.weather);
    expect(scenario.weather?.cells).toEqual([
      {
        latitude: 35.6501,
        longitude: 139.8902,
        radiusNm: 12,
        intensity: "HEAVY",
        baseAltitudeFt: 1000,
        topAltitudeFt: 20000,
        driftSpeedKt: 40,
        driftHeadingDeg: 90,
      },
      {
        latitude: 35.55,
        longitude: 139.78,
        radiusNm: 10,
        intensity: "MODERATE",
      },
    ]);
    expect(scenario.weather?.windProfile).toEqual(windLevels);
  });
});

describe("weatherDownloadJsonText", () => {
  it("pretty-prints the download document", () => {
    const text = weatherDownloadJsonText(
      serializeLiveWeatherForDownload({ cells: [] })
    );
    expect(text).toBe(JSON.stringify({ weather: { cells: [] } }, null, 2));
  });
});

describe("weatherDownloadFilename", () => {
  it("uses the session-style UTC wall-clock stamp", () => {
    expect(weatherDownloadFilename(new Date("2026-12-28T12:34:56.789Z"))).toBe(
      "horus-weather-20261228T123456Z.json"
    );
  });

  it("pads single-digit UTC date and time fields with zeroes", () => {
    expect(weatherDownloadFilename(new Date("2026-01-02T03:04:05Z"))).toBe(
      "horus-weather-20260102T030405Z.json"
    );
  });

  it("pads a three-digit UTC year to four digits", () => {
    expect(
      weatherDownloadFilename(new Date(Date.UTC(999, 0, 2, 3, 4, 5)))
    ).toBe("horus-weather-09990102T030405Z.json");
  });
});
