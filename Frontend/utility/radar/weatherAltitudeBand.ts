export const WEATHER_ALTITUDE_BANDS = [
  "ALL",
  "SFC_10000",
  "10000_FL200",
  "FL200_FL300",
  "FL300_FL400",
  "FL400_PLUS",
] as const;

export type WeatherAltitudeBand = (typeof WEATHER_ALTITUDE_BANDS)[number];

export const WEATHER_ALTITUDE_BAND_DEFAULT: WeatherAltitudeBand = "ALL";

export const WEATHER_ALTITUDE_BAND_LABELS: Record<WeatherAltitudeBand, string> =
  {
    ALL: "ALL",
    SFC_10000: "SFC–10000",
    "10000_FL200": "10000–FL200",
    FL200_FL300: "FL200–FL300",
    FL300_FL400: "FL300–FL400",
    FL400_PLUS: "FL400+",
  };

const MISSING_BASE_ALTITUDE_FT = 0;
const MISSING_TOP_ALTITUDE_FT = 60000;

type ClosedBandRange = { minFt: number; maxFt: number };
type OpenUpperBandRange = { minFt: number; maxFt: null };

const BAND_RANGES: Record<
  Exclude<WeatherAltitudeBand, "ALL">,
  ClosedBandRange | OpenUpperBandRange
> = {
  SFC_10000: { minFt: 0, maxFt: 10000 },
  "10000_FL200": { minFt: 10000, maxFt: 20000 },
  FL200_FL300: { minFt: 20000, maxFt: 30000 },
  FL300_FL400: { minFt: 30000, maxFt: 40000 },
  FL400_PLUS: { minFt: 40000, maxFt: null },
};

export function weatherCellOverlapsBand(
  cell: {
    baseAltitudeFt?: number | null;
    topAltitudeFt?: number | null;
  },
  band: WeatherAltitudeBand
): boolean {
  if (band === "ALL") {
    return true;
  }
  const cellBase = cell.baseAltitudeFt ?? MISSING_BASE_ALTITUDE_FT;
  const cellTop = cell.topAltitudeFt ?? MISSING_TOP_ALTITUDE_FT;
  const range = BAND_RANGES[band];
  const bandMax = range.maxFt ?? Number.POSITIVE_INFINITY;
  return cellBase <= bandMax && cellTop >= range.minFt;
}
