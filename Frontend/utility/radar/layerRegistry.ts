import type { RadarDrawLayer, RadarDrawLayerId } from "./drawContext";
import { drawBackgroundLayer } from "./layers/backgroundLayer";
import { drawMapLayer } from "./layers/mapLayer";
import { drawWeatherLayer } from "./layers/weatherLayer";
import { drawRangeRingsLayer } from "./layers/rangeRingsLayer";
import { drawRunwaysLayer } from "./layers/runwaysLayer";
import { drawCompassRoseLayer } from "./layers/compassRoseLayer";
import { drawAircraftLayer } from "./layers/aircraftLayer";
import { drawRblLayer } from "./layers/rblLayer";

export const RADAR_DRAW_LAYER_ORDER: readonly RadarDrawLayerId[] = [
  "background",
  "map",
  "weather",
  "rangeRings",
  "runways",
  "compassRose",
  "aircraft",
  "rbl",
] as const;

export const RADAR_DRAW_LAYERS: readonly RadarDrawLayer[] = [
  { id: "background", draw: drawBackgroundLayer },
  { id: "map", draw: drawMapLayer },
  { id: "weather", draw: drawWeatherLayer },
  { id: "rangeRings", draw: drawRangeRingsLayer },
  { id: "runways", draw: drawRunwaysLayer },
  { id: "compassRose", draw: drawCompassRoseLayer },
  { id: "aircraft", draw: drawAircraftLayer },
  { id: "rbl", draw: drawRblLayer },
];

export function radarDrawLayerIds(): readonly RadarDrawLayerId[] {
  return RADAR_DRAW_LAYERS.map((layer) => layer.id);
}
