import type { components } from "@/types/api.generated";
import type { Coordinate } from "@/types/coordinate";
import {
  Aircraft,
  type AircraftIdentityKey,
  type FlightPlanRoutePoint,
  type PolledAircraftServerFields,
} from "../aircraft/aircraftClass";
import CoordinateManager from "../coordinateManager/CoordinateManager";
import type { DisplayRange } from "@/types/displayRange";
import { type HoldingPatternDto } from "../aircraft/holdingPattern";
import { parseMsawAlert } from "../aircraft/msawAlert";
import { parseWeatherAlert } from "../aircraft/weatherAlert";
import { parseEmergencyStatus } from "../aircraft/emergencyFlag";
import { GLOBAL_CONSTANTS } from "../globals/constants";
import { GLOBAL_SETTINGS } from "../globals/settings";
import {
  computeLabelPlacements,
  DEFAULT_LABEL_HIT_BOTTOM_OFFSET_PX,
  type LabelPlacementAircraft,
} from "../aircraft/labelPlacement";
import type { FetchResult } from "./fetchResult";

export type AircraftLocationDto = components["schemas"]["AircraftLocationDto"];

/**
 * DTO-side ownership relative to {@link Aircraft}.
 * - `identity`: set at Aircraft construction; not overwritten by polling
 * - `polledMapped`: feeds {@link PolledAircraftServerFields} (directly or derived)
 * - `polledDeferred`: on the wire DTO for contract alignment; not yet mapped into Aircraft
 */
type AircraftLocationDtoFieldKind =
  | "identity"
  | "polledMapped"
  | "polledDeferred";

/**
 * Exhaustive partition of every {@link AircraftLocationDto} key.
 * Adding a DTO field without an entry (or an entry without a DTO field) is a tsc error.
 */
export const AIRCRAFT_LOCATION_DTO_FIELD_PARTITION = {
  callsign: "identity",
  type: "identity",
  model: "identity",
  originIata: "identity",
  originIcao: "identity",
  destinationIata: "identity",
  destinationIcao: "identity",
  position: "polledMapped",
  vector: "polledMapped",
  instructedVector: "polledMapped",
  atcClearance: "polledMapped",
  eta: "polledMapped",
  squawk: "polledMapped",
  emergency: "polledMapped",
  navigationMode: "polledMapped",
  goAround: "polledMapped",
  initialClimb: "polledMapped",
  towerHandoff: "polledMapped",
  sectorHandoff: "polledMapped",
  riskLevel: "polledMapped",
  msawAlert: "polledMapped",
  holding: "polledMapped",
  unreachableAltitudeConstraints: "polledMapped",
  flightPlanRoute: "polledMapped",
  weatherAlert: "polledMapped",
} as const satisfies Record<
  keyof AircraftLocationDto,
  AircraftLocationDtoFieldKind
>;
// Value kept for satisfies exhaustiveness; knip/eslint need a value read.
void AIRCRAFT_LOCATION_DTO_FIELD_PARTITION;

type DtoPartitionKey = keyof typeof AIRCRAFT_LOCATION_DTO_FIELD_PARTITION;
type _DtoPartitionCoversInterface =
  keyof AircraftLocationDto extends DtoPartitionKey ? true : never;
type _DtoPartitionNoExtras = DtoPartitionKey extends keyof AircraftLocationDto
  ? true
  : never;
const _dtoPartitionCovers: _DtoPartitionCoversInterface = true;
const _dtoPartitionNoExtras: _DtoPartitionNoExtras = true;
void _dtoPartitionCovers;
void _dtoPartitionNoExtras;

type DtoIdentityKey = {
  [K in DtoPartitionKey]: (typeof AIRCRAFT_LOCATION_DTO_FIELD_PARTITION)[K] extends "identity"
    ? K
    : never;
}[DtoPartitionKey];

type DtoPolledMappedKey = {
  [K in DtoPartitionKey]: (typeof AIRCRAFT_LOCATION_DTO_FIELD_PARTITION)[K] extends "polledMapped"
    ? K
    : never;
}[DtoPartitionKey];

/**
 * Each Aircraft identity key is supplied by the same-named DTO identity key
 * at construction time only (not by polling).
 */
const AIRCRAFT_IDENTITY_DTO_SOURCE = {
  callsign: "callsign",
  type: "type",
  model: "model",
  originIata: "originIata",
  originIcao: "originIcao",
  destinationIata: "destinationIata",
  destinationIcao: "destinationIcao",
} as const satisfies Record<AircraftIdentityKey, DtoIdentityKey>;
// Value kept for satisfies exhaustiveness; knip/eslint need a value read.
void AIRCRAFT_IDENTITY_DTO_SOURCE;

/**
 * Each polled Aircraft field is fed by a DTO polledMapped key.
 * `geoPosition` comes from DTO `position`; `indicatedAirspeedKnots` /
 * `instructedMach` from `instructedVector.indicatedAirspeed` / `.mach`.
 */
const POLLED_AIRCRAFT_DTO_SOURCE = {
  position: "position",
  geoPosition: "position",
  vector: "vector",
  instructedVector: "instructedVector",
  indicatedAirspeedKnots: "instructedVector",
  instructedMach: "instructedVector",
  atcClearance: "atcClearance",
  squawk: "squawk",
  emergency: "emergency",
  eta: "eta",
  navigationMode: "navigationMode",
  riskLevel: "riskLevel",
  goAround: "goAround",
  initialClimb: "initialClimb",
  towerHandoff: "towerHandoff",
  sectorHandoff: "sectorHandoff",
  msawAlert: "msawAlert",
  holding: "holding",
  unreachableAltitudeConstraints: "unreachableAltitudeConstraints",
  flightPlanRoute: "flightPlanRoute",
  weatherAlert: "weatherAlert",
} as const satisfies Record<
  keyof PolledAircraftServerFields,
  DtoPolledMappedKey
>;
// Value kept for satisfies exhaustiveness; knip/eslint need a value read.
void POLLED_AIRCRAFT_DTO_SOURCE;

type MappedDtoPolledKeys =
  (typeof POLLED_AIRCRAFT_DTO_SOURCE)[keyof typeof POLLED_AIRCRAFT_DTO_SOURCE];
type _EveryDtoPolledKeyIsMapped = DtoPolledMappedKey extends MappedDtoPolledKeys
  ? true
  : never;
type _NoExtraMappedDtoKeys = MappedDtoPolledKeys extends DtoPolledMappedKey
  ? true
  : never;
const _dtoPolledMappingCovers: _EveryDtoPolledKeyIsMapped = true;
const _dtoPolledMappingNoExtras: _NoExtraMappedDtoKeys = true;
void _dtoPolledMappingCovers;
void _dtoPolledMappingNoExtras;

type _IdentityKeysAlign = AircraftIdentityKey extends DtoIdentityKey
  ? DtoIdentityKey extends AircraftIdentityKey
    ? true
    : never
  : never;
const _identityKeysAlign: _IdentityKeysAlign = true;
void _identityKeysAlign;

export const fetchAircraftLocation = async (
  controllingAircrafts: Aircraft[],
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
): Promise<FetchResult<Aircraft[]>> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    GLOBAL_CONSTANTS.LOCATION_FETCH_TIMEOUT_MS
  );
  try {
    const response = await fetch("/api/aircraft/location/all", {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      cache: "no-store",
      signal: controller.signal,
    });

    if (!response.ok) {
      console.error("Request failed with status:", response.status);
      return { kind: "error" };
    }

    const data = (await response.json()) as AircraftLocationDto[];
    const aircraftData = data.map((dto) =>
      mapDtoToAircraft(dto, centerCoordinate, displayRange)
    );
    return {
      kind: "ok",
      data: updateControllingAircrafts(aircraftData, controllingAircrafts),
    };
  } catch (error) {
    console.error("Error occurred while fetching aircraft location:", error);
    return { kind: "error" };
  } finally {
    clearTimeout(timeoutId);
  }
};

function mapDtoToAircraft(
  dto: AircraftLocationDto,
  centerCoordinate: Coordinate,
  displayRange: DisplayRange
): Aircraft {
  const coordinateOnCanvas = CoordinateManager.calculateCanvasCoordinates(
    { latitude: dto.position.latitude, longitude: dto.position.longitude },
    centerCoordinate,
    displayRange
  );

  const atc =
    dto.atcClearance != null
      ? {
          heading: dto.atcClearance.heading,
          groundSpeed: dto.atcClearance.groundSpeed,
          altitude: dto.atcClearance.altitude,
        }
      : null;

  return new Aircraft(
    dto.callsign,
    {
      x: coordinateOnCanvas.x,
      y: coordinateOnCanvas.y,
      altitude: dto.position.altitude,
    },
    {
      latitude: dto.position.latitude,
      longitude: dto.position.longitude,
    },
    {
      heading: dto.vector.heading,
      groundSpeed: dto.vector.groundSpeed,
      verticalSpeed: dto.vector.verticalSpeed,
      track: dto.vector.track ?? dto.vector.heading,
    },
    {
      heading: dto.instructedVector.heading,
      groundSpeed: dto.instructedVector.groundSpeed,
      altitude: dto.instructedVector.altitude,
    },
    atc,
    dto.type,
    dto.model,
    dto.originIata ?? "",
    dto.originIcao ?? "",
    dto.destinationIata ?? "",
    dto.destinationIcao ?? "",
    dto.squawk ?? null,
    dto.eta ?? "",
    50,
    50,
    dto.riskLevel ?? 0,
    dto.navigationMode ?? "HEADING",
    dto.instructedVector.indicatedAirspeed ?? null,
    dto.goAround === true,
    dto.initialClimb === true,
    dto.towerHandoff === true,
    parseMsawAlert(dto.msawAlert),
    parseHoldingPattern(dto.holding),
    parseFlightPlanRoute(dto.flightPlanRoute),
    parseUnreachableAltitudeConstraints(dto.unreachableAltitudeConstraints),
    false,
    dto.instructedVector.mach ?? null,
    parseEmergencyStatus(dto.emergency),
    Boolean(dto.sectorHandoff),
    parseWeatherAlert(dto.weatherAlert)
  );
}

function parseUnreachableAltitudeConstraints(
  fixes: string[] | null | undefined
): string[] | null {
  if (fixes == null || !Array.isArray(fixes) || fixes.length === 0) {
    return null;
  }
  return fixes;
}

function parseFlightPlanRoute(
  route: FlightPlanRoutePoint[] | null | undefined
): FlightPlanRoutePoint[] | null {
  if (route == null || !Array.isArray(route) || route.length === 0) {
    return null;
  }
  return route;
}

function parseHoldingPattern(
  holding: HoldingPatternDto | null | undefined
): HoldingPatternDto | null {
  if (holding == null) {
    return null;
  }
  if (!Array.isArray(holding.pattern) || holding.pattern.length < 2) {
    return null;
  }
  return holding;
}

function toLabelPlacementAircraft(aircraft: Aircraft): LabelPlacementAircraft {
  return {
    callsign: aircraft.callsign,
    position: aircraft.position,
    label: aircraft.label,
    labelPinned: aircraft.labelPinned,
    hitBottomOffsetPx: DEFAULT_LABEL_HIT_BOTTOM_OFFSET_PX,
  };
}

function updateControllingAircrafts(
  apiResponse: Aircraft[],
  controllingAircrafts: Aircraft[]
): Aircraft[] {
  const newAircraftMap = new Map<string, Aircraft>();
  const newlyAppearedCallsigns = new Set<string>();

  apiResponse.forEach((aircraft) => {
    newAircraftMap.set(aircraft.callsign, aircraft);
  });

  controllingAircrafts = controllingAircrafts.filter((airplane) => {
    const newAircraft = newAircraftMap.get(airplane.callsign);
    if (newAircraft) {
      airplane.applyPolledFields(newAircraft);
      newAircraftMap.delete(airplane.callsign);
      return true;
    } else {
      return false;
    }
  });

  newAircraftMap.forEach((newAircraft) => {
    newlyAppearedCallsigns.add(newAircraft.callsign);
    const newAirplane = new Aircraft(
      newAircraft.callsign,
      newAircraft.position,
      newAircraft.geoPosition,
      newAircraft.vector,
      newAircraft.instructedVector,
      newAircraft.atcClearance,
      newAircraft.type,
      newAircraft.model,
      newAircraft.originIata,
      newAircraft.originIcao,
      newAircraft.destinationIata,
      newAircraft.destinationIcao,
      newAircraft.squawk,
      newAircraft.eta,
      50,
      50,
      newAircraft.riskLevel,
      newAircraft.navigationMode,
      newAircraft.indicatedAirspeedKnots,
      newAircraft.goAround,
      newAircraft.initialClimb,
      newAircraft.towerHandoff,
      newAircraft.msawAlert,
      newAircraft.holding,
      newAircraft.flightPlanRoute,
      newAircraft.unreachableAltitudeConstraints,
      newAircraft.labelPinned,
      newAircraft.instructedMach,
      newAircraft.emergency,
      newAircraft.sectorHandoff,
      newAircraft.weatherAlert
    );
    controllingAircrafts.push(newAirplane);
  });

  computeLabelPlacements(controllingAircrafts.map(toLabelPlacementAircraft), {
    canvas: {
      width: GLOBAL_SETTINGS.canvasWidth,
      height: GLOBAL_SETTINGS.canvasHeight,
    },
    forcePlaceCallsigns: newlyAppearedCallsigns,
  });

  return controllingAircrafts;
}
