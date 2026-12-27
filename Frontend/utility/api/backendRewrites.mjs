import { getBackendBaseUrl } from "./backendBase.mjs";

const AIRCRAFT_ACTIONS = [
  "altitude-constraint",
  "assign-procedure",
  "atc-clearance",
  "depart",
  "direct-to",
  "emergency",
  "final-approach",
  "go-around",
  "hold",
  "resume-navigation",
  "sector-handoff",
  "tower-handoff",
];

/** Browser path -> Backend path; identical unless the second element is given. */
const PASS_THROUGH = [
  ...AIRCRAFT_ACTIONS.map((action) => [`/api/aircraft/:callsign/${action}`]),
  ["/api/aircraft/:callsign/flightplan"],
  ["/api/aircraft/control/:callsign"],
  ["/api/aircraft/spawn-with-flightplan"],
  ["/api/aircraft/create-haneda-samples"],
  ["/api/aircraft/location/all", "/aircraft/location/all"],
  ["/api/atis"],
  ["/api/atis/:airportIcao"],
  ["/api/ats/airports", "/ats/airports"],
  ["/api/ats/runways", "/ats/runways"],
  ["/api/ats/route/all", "/ats/route/all"],
  ["/api/ats/route/suggest", "/ats/route/suggest"],
  ["/api/conflict/all"],
  ["/api/conflict/critical"],
  ["/api/conflict/health"],
  ["/api/conflict/statistics"],
  ["/api/conflict/violations"],
  ["/api/conflict/aircraft/:callsign"],
  ["/api/procedures"],
  ["/api/procedures/:id"],
  ["/api/scenario/load"],
  ["/api/scenario/scheduled"],
  ["/api/scenario/weather"],
  ["/api/scenario/wind-profile"],
  ["/api/scenario/auto-spawn"],
  ["/api/scenario/auto-spawn/start"],
  ["/api/scenario/auto-spawn/stop"],
  ["/api/session/summary"],
  ["/api/session/tracks.csv"],
  ["/api/session/events.jsonl"],
  ["/api/session/report"],
  ["/api/simulation/speed", "/simulation/speed"],
];

export function backendRewrites() {
  const backend = getBackendBaseUrl();
  return [
    ...PASS_THROUGH.map(([source, destination = source]) => ({
      source,
      destination: `${backend}${destination}`,
    })),
    {
      source: "/api/conflict/filtered",
      has: [{ type: "query", key: "level" }],
      destination: `${backend}/api/conflict/filtered`,
    },
    {
      source: "/api/conflict/filtered",
      missing: [{ type: "query", key: "level" }],
      destination: `${backend}/api/conflict/filtered?level=WHITE_CONFLICT`,
    },
  ];
}
