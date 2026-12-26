import type { Aircraft } from "@/utility/aircraft/aircraftClass";

type SelectedAircraftDisplayUpdate = {
  callsign: string;
  speedMode: "GS" | "IAS" | "MACH";
  instructedMach: number | null;
  instructedVector: {
    altitude: number;
    groundSpeed: number;
    heading: number;
  };
  selectedGeo: {
    latitude: number;
    longitude: number;
    altitude: number;
  };
};

export function buildSelectedAircraftDisplayUpdate(
  aircraft: Aircraft
): SelectedAircraftDisplayUpdate {
  if (aircraft.instructedMach != null) {
    return {
      callsign: aircraft.callsign,
      speedMode: "MACH",
      instructedMach: aircraft.instructedMach,
      instructedVector: {
        altitude: Math.round(aircraft.instructedVector.altitude),
        groundSpeed: Math.round(aircraft.instructedVector.groundSpeed),
        heading: Math.round(aircraft.instructedVector.heading),
      },
      selectedGeo: {
        latitude: aircraft.geoPosition.latitude,
        longitude: aircraft.geoPosition.longitude,
        altitude: aircraft.position.altitude,
      },
    };
  }
  if (aircraft.indicatedAirspeedKnots != null) {
    return {
      callsign: aircraft.callsign,
      speedMode: "IAS",
      instructedMach: null,
      instructedVector: {
        altitude: Math.round(aircraft.instructedVector.altitude),
        groundSpeed: Math.round(aircraft.indicatedAirspeedKnots),
        heading: Math.round(aircraft.instructedVector.heading),
      },
      selectedGeo: {
        latitude: aircraft.geoPosition.latitude,
        longitude: aircraft.geoPosition.longitude,
        altitude: aircraft.position.altitude,
      },
    };
  }
  return {
    callsign: aircraft.callsign,
    speedMode: "GS",
    instructedMach: null,
    instructedVector: {
      altitude: Math.round(aircraft.instructedVector.altitude),
      groundSpeed: Math.round(aircraft.instructedVector.groundSpeed),
      heading: Math.round(aircraft.instructedVector.heading),
    },
    selectedGeo: {
      latitude: aircraft.geoPosition.latitude,
      longitude: aircraft.geoPosition.longitude,
      altitude: aircraft.position.altitude,
    },
  };
}
