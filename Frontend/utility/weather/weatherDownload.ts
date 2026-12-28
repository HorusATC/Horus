import {
  weatherCellRequestBody,
  type WeatherCell,
} from "@/utility/api/weather";
import type { WindProfileLevel } from "@/utility/api/windProfile";

type WeatherDownloadBlock = {
  cells: ReturnType<typeof weatherCellRequestBody>[];
  windProfile?: WindProfileLevel[];
};

type WeatherDownloadDocument = {
  weather: WeatherDownloadBlock;
};

export function serializeLiveWeatherForDownload(input: {
  cells: readonly WeatherCell[];
  windProfile?: readonly WindProfileLevel[];
}): WeatherDownloadDocument {
  const weather: WeatherDownloadBlock = {
    cells: input.cells.map(weatherCellRequestBody),
  };
  if (input.windProfile !== undefined && input.windProfile.length > 0) {
    weather.windProfile = input.windProfile.map((level) => ({
      altitudeFt: level.altitudeFt,
      directionDeg: level.directionDeg,
      speedKt: level.speedKt,
    }));
  }
  return { weather };
}

export function weatherDownloadJsonText(
  document: WeatherDownloadDocument
): string {
  return JSON.stringify(document, null, 2);
}

export function weatherDownloadFilename(now = new Date()): string {
  const year = String(now.getUTCFullYear()).padStart(4, "0");
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const day = String(now.getUTCDate()).padStart(2, "0");
  const hours = String(now.getUTCHours()).padStart(2, "0");
  const minutes = String(now.getUTCMinutes()).padStart(2, "0");
  const seconds = String(now.getUTCSeconds()).padStart(2, "0");
  return `horus-weather-${year}${month}${day}T${hours}${minutes}${seconds}Z.json`;
}
