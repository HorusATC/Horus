import type { ScenarioAircraft } from "@/types/scenario";
import { MAX_SPAWN_TIME_SECONDS } from "@/utility/api/scenario";
import { formatSimTime } from "@/utility/scenario/scheduledSpawnFormat";

export type ScenarioRouteDef = {
  waypoints: string[];
  cruiseAltitude: number;
  cruiseSpeed: number;
};

function isImmediateSpawnTime(spawnTime: number | null | undefined): boolean {
  return spawnTime == null || spawnTime === 0;
}

export function formatSpawnTimeBadge(
  spawnTime: number | null | undefined
): string {
  if (isImmediateSpawnTime(spawnTime)) {
    return "IMMEDIATE";
  }
  return formatSimTime(spawnTime as number);
}

export function countSpawnSchedule(aircraft: ScenarioAircraft[]): {
  immediateCount: number;
  scheduledCount: number;
} {
  let immediateCount = 0;
  let scheduledCount = 0;
  for (const a of aircraft) {
    if (isImmediateSpawnTime(a.spawnTime)) {
      immediateCount += 1;
    } else {
      scheduledCount += 1;
    }
  }
  return { immediateCount, scheduledCount };
}

function isValidSpawnTime(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  // Number.isInteger rejects non-numbers; no separate typeof (equivalent under Stryker).
  return (
    Number.isInteger(value) &&
    (value as number) >= 0 &&
    (value as number) <= MAX_SPAWN_TIME_SECONDS
  );
}

export function groupByOd(aircraft: ScenarioAircraft[]): {
  origin: string;
  destination: string;
  aircraft: ScenarioAircraft[];
}[] {
  const byKey = new Map<string, ScenarioAircraft[]>();
  for (const a of aircraft) {
    const key = `${a.flightPlan.departureAirport}→${a.flightPlan.arrivalAirport}`;
    const list = byKey.get(key) ?? [];
    list.push(a);
    byKey.set(key, list);
  }
  return Array.from(byKey.entries()).map(([key, ac]) => {
    const arrow = "→";
    const sep = key.indexOf(arrow);
    const origin = sep >= 0 ? key.slice(0, sep) : key;
    const destination = sep >= 0 ? key.slice(sep + arrow.length) : "";
    return { origin, destination, aircraft: ac };
  });
}

export function deriveRouteByOd(
  aircraft: ScenarioAircraft[]
): Map<string, ScenarioRouteDef> {
  const m = new Map<string, ScenarioRouteDef>();
  for (const a of aircraft) {
    const key = `${a.flightPlan.departureAirport}→${a.flightPlan.arrivalAirport}`;
    if (m.has(key)) continue;
    m.set(key, {
      waypoints: a.flightPlan.route.map((wp) => wp.fix),
      cruiseAltitude: a.flightPlan.cruiseAltitude,
      cruiseSpeed: a.flightPlan.cruiseSpeed,
    });
  }
  return m;
}

export function validateScenarioForStart(
  aircraft: ScenarioAircraft[]
): string[] {
  const issues: string[] = [];
  const callsigns = aircraft.map((a) => a.flightPlan.callsign);
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const c of callsigns) {
    if (seen.has(c)) dups.add(c);
    seen.add(c);
  }
  if (dups.size > 0) {
    issues.push(`Duplicate callsigns: ${Array.from(dups).sort().join(", ")}`);
  }
  const emptyRoute = aircraft.filter((a) => a.flightPlan.route.length === 0);
  if (emptyRoute.length > 0) {
    issues.push(
      `Empty route: ${emptyRoute.map((a) => a.flightPlan.callsign).join(", ")}`
    );
  }
  const badSpawn = aircraft.filter((a) => !isValidSpawnTime(a.spawnTime));
  if (badSpawn.length > 0) {
    const labels = badSpawn.map((a) => a.flightPlan.callsign).join(", ");
    issues.push(
      `Invalid spawnTime: ${labels} (integer 0..${MAX_SPAWN_TIME_SECONDS})`
    );
  }
  return issues;
}
