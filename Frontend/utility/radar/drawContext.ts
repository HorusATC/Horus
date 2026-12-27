import type { Aircraft } from "@/utility/aircraft/aircraftClass";
import type { RunwayMapGeometry } from "@/utility/AtsRouteManager/routeRenderer";
import type { Coordinate } from "@/types/coordinate";
import type { DisplayRange } from "@/types/displayRange";
import type { DisplaySettings } from "@/types/routeInfoDisplaySetting";
import type { RangeRingsSetting } from "@/types/rangeRingsSetting";
import type { DataBlockDisplaySetting } from "@/types/dataBlockDisplaySetting";
import type { TrackHistoryDisplaySetting } from "@/types/trackHistoryDisplaySetting";
import type { RblLine } from "@/types/rblTool";
import type { Waypoint } from "@/utility/AtsRouteManager/RouteInterfaces/Waypoint";
import type { RadioNavigationAid } from "@/utility/AtsRouteManager/RouteInterfaces/RadioNavigationAid";
import type { Route } from "@/utility/AtsRouteManager/RouteInterfaces/Route";
import type { WeatherCell } from "@/utility/api/weather";
import type { WeatherAltitudeBand } from "@/utility/radar/weatherAltitudeBand";

export type AtsRouteMapData = {
  waypoints: Waypoint[];
  radioNavigationAids: RadioNavigationAid[];
  atsLowerRoutes: Route[];
  rnavRoutes: Route[];
};

export type RadarDrawSnapshot = {
  nowMs: number;
  atsRouteData: AtsRouteMapData;
  runwayGeometries: RunwayMapGeometry[];
  controllingAircrafts: readonly Aircraft[];
  isDisplaying: DisplaySettings;
  centerCoordinate: Coordinate;
  displayRange: DisplayRange;
  rangeRingsSetting: RangeRingsSetting;
  compassRoseEnabled: boolean;
  dataBlockDisplaySetting: DataBlockDisplaySetting;
  controllerClearanceAltitudeRow: boolean;
  velocityVectorDurationMinutes: number;
  squawkHighlight: string | null;
  simulationSpeedMultiplier: number;
  trackHistoryDisplaySetting: TrackHistoryDisplaySetting;
  activeRbl: RblLine | null;
  weatherCells: readonly WeatherCell[];
  weatherDisplayEnabled: boolean;
  weatherAltitudeBand: WeatherAltitudeBand;
};

export type RadarDrawContext = {
  ctx: CanvasRenderingContext2D;
  canvas: HTMLCanvasElement;
  snapshot: RadarDrawSnapshot;
};

export type RadarDrawLayerId =
  | "background"
  | "map"
  | "weather"
  | "rangeRings"
  | "runways"
  | "compassRose"
  | "aircraft"
  | "rbl";

export type RadarDrawLayer = {
  id: RadarDrawLayerId;
  draw: (drawContext: RadarDrawContext) => void;
};
