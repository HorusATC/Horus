import { formatSimTime } from "@/utility/session/sessionRecording";

export type SessionActionCategory = "instruction" | "alert";

export type SessionActionEvent = {
  simTimeSeconds: number;
  wallTime: string;
  callsign: string;
  category: SessionActionCategory;
  failed: boolean;
  summary: string;
};

type SessionActionCounts = {
  instructions: number;
  failed: number;
  alerts: number;
};

const OPERATOR_INPUT_KIND = "OPERATOR_INPUT";
const CONFLICT_ALERT_CHANGE_KIND = "CONFLICT_ALERT_CHANGE";
const MSAW_ALERT_CHANGE_KIND = "MSAW_ALERT_CHANGE";

const CONTROL_PATH = "/api/aircraft/control/{callsign}";
const CONTROL_DIRECT_PATH = "/api/aircraft/control/{callsign}/direct/{fixName}";
const DIRECT_TO_PATH = "/api/aircraft/{callsign}/direct-to";
const HOLD_PATH = "/api/aircraft/{callsign}/hold";
const FINAL_APPROACH_PATH = "/api/aircraft/{callsign}/final-approach";
const GO_AROUND_PATH = "/api/aircraft/{callsign}/go-around";
const DEPART_PATH = "/api/aircraft/{callsign}/depart";
const TOWER_HANDOFF_PATH = "/api/aircraft/{callsign}/tower-handoff";
const ALTITUDE_CONSTRAINT_PATH = "/api/aircraft/{callsign}/altitude-constraint";
const ASSIGN_PROCEDURE_PATH = "/api/aircraft/{callsign}/assign-procedure";
const FLIGHTPLAN_PATH = "/api/aircraft/{callsign}/flightplan";
const ATC_CLEARANCE_PATH = "/api/aircraft/{callsign}/atc-clearance";
const SQUAWK_PATH = "/api/aircraft/{callsign}/squawk";
const EMERGENCY_PATH = "/api/aircraft/{callsign}/emergency";
const SECTOR_HANDOFF_PATH = "/api/aircraft/{callsign}/sector-handoff";
const ATIS_PATH = "/api/atis/{airportIcao}";
const AUTO_SPAWN_START_PATH = "/api/scenario/auto-spawn/start";
const AUTO_SPAWN_STOP_PATH = "/api/scenario/auto-spawn/stop";
const SIM_START_PATH = "/simulation/start";
const SIM_PAUSE_PATH = "/simulation/pause";
const SIM_SPEED_PATH = "/simulation/speed";

const EXCLUDED_WEATHER_CELLS_PATH = "/api/scenario/weather";
const EXCLUDED_WIND_PROFILE_PATH = "/api/scenario/wind-profile";
const EXCLUDED_SCENARIO_LOAD_PATH = "/api/scenario/load";

const MISSING_CALLSIGN = "—";
const MISSING_SIDE = "—";

type InstructionRoute = {
  actionName: string;
  fixedSummary?: string;
  summarizePath?: (path: string) => string | null;
  summarizeParsed?: (
    parsed: Record<string, unknown>,
    path: string
  ) => string | null;
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null) {
    return false;
  }
  if (typeof value !== "object") {
    return false;
  }
  if (Array.isArray(value)) {
    return false;
  }
  return true;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return isPlainRecord(value) ? value : null;
}

function normalizeWallTime(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

function isRecordedSimTimeSeconds(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  return Number.isSafeInteger(value) && value >= 0;
}

function isHttpStatus(value: unknown): value is number {
  if (typeof value !== "number") {
    return false;
  }
  return Number.isSafeInteger(value);
}

function isSuccessfulStatus(status: number): boolean {
  return status >= 200 && status < 300;
}

function parseJsonObject(bodyText: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return null;
  }
  return asRecord(parsed);
}

function readFiniteNumber(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string" || value.length === 0) {
    return null;
  }
  return value;
}

function pathSegmentAfter(path: string, marker: string): string | null {
  const index = path.lastIndexOf(marker);
  if (index < 0) {
    return null;
  }
  const rest = path.slice(index + marker.length);
  if (rest.length === 0) {
    return null;
  }
  const segment = rest.split("/")[0] ?? "";
  return segment.length > 0 ? segment : null;
}

function holdTurnLetter(turnDirection: unknown): "L" | "R" {
  if (turnDirection === "LEFT") {
    return "L";
  }
  return "R";
}

function airportFromAtisPath(path: string): string | null {
  return pathSegmentAfter(path, "/api/atis/");
}

function fixNameFromControlDirectPath(path: string): string | null {
  return pathSegmentAfter(path, "/direct/");
}

function summarizeControlParsed(
  parsed: Record<string, unknown>
): string | null {
  const heading = readFiniteNumber(parsed.instructedHeading);
  if (heading === null) {
    return null;
  }
  const altitude = readFiniteNumber(parsed.instructedAltitude);
  if (altitude === null) {
    return null;
  }
  const groundSpeed = readFiniteNumber(parsed.instructedGroundSpeed);
  if (groundSpeed === null) {
    return null;
  }
  const ias = readFiniteNumber(parsed.instructedIndicatedAirspeed);
  const mach = readFiniteNumber(parsed.instructedMach);
  if (ias !== null) {
    return `HDG ${heading} ALT ${altitude} IAS ${ias}`;
  }
  if (mach !== null) {
    return `HDG ${heading} ALT ${altitude} M${mach}`;
  }
  return `HDG ${heading} ALT ${altitude} GS ${groundSpeed}`;
}

function summarizeDirectToParsed(
  parsed: Record<string, unknown>
): string | null {
  const fixName = readNonEmptyString(parsed.fixName);
  if (fixName === null) {
    return null;
  }
  if (parsed.resumeFlightPlan === true) {
    return `DIRECT TO ${fixName} RESUME`;
  }
  return `DIRECT TO ${fixName}`;
}

function summarizeHoldParsed(parsed: Record<string, unknown>): string | null {
  const fixName = readNonEmptyString(parsed.fixName);
  if (fixName === null) {
    return null;
  }
  if (parsed.asPublished === true) {
    let summary = `HOLD ${fixName} AS PUBLISHED`;
    const efc = readNonEmptyString(parsed.efcTime);
    const eat = readNonEmptyString(parsed.eatTime);
    if (efc !== null) {
      summary = `${summary} EFC ${efc}`;
    }
    if (eat !== null) {
      summary = `${summary} EAT ${eat}`;
    }
    return summary;
  }
  const turn = holdTurnLetter(parsed.turnDirection);
  const parts = [`HOLD ${fixName} ${turn}`];
  const inbound = readFiniteNumber(parsed.inboundCourseDeg);
  if (inbound !== null) {
    parts.push(`INB ${inbound}`);
  }
  const legMinutes = readFiniteNumber(parsed.legMinutes);
  const legNm = readFiniteNumber(parsed.legNm);
  if (legMinutes !== null) {
    parts.push(`LEG ${legMinutes}MIN`);
  } else if (legNm !== null) {
    parts.push(`LEG ${legNm}NM`);
  }
  const efc = readNonEmptyString(parsed.efcTime);
  const eat = readNonEmptyString(parsed.eatTime);
  if (efc !== null) {
    parts.push(`EFC ${efc}`);
  }
  if (eat !== null) {
    parts.push(`EAT ${eat}`);
  }
  return parts.join(" ");
}

function summarizeFinalApproachParsed(
  parsed: Record<string, unknown>
): string | null {
  const airport = readNonEmptyString(parsed.airportIcao);
  if (airport === null) {
    return null;
  }
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (runway === null) {
    return null;
  }
  return `FINAL ${airport} ${runway}`;
}

function summarizeGoAroundParsed(
  parsed: Record<string, unknown>
): string | null {
  const airport = readNonEmptyString(parsed.airportIcao);
  if (airport === null) {
    return null;
  }
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (runway === null) {
    return null;
  }
  const climb = readFiniteNumber(parsed.climbAltitudeFt);
  if (climb === null) {
    return null;
  }
  return `GA ${airport} ${runway} CLB ${climb}`;
}

function summarizeDepartParsed(parsed: Record<string, unknown>): string | null {
  const airport = readNonEmptyString(parsed.airportIcao);
  if (airport === null) {
    return null;
  }
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (runway === null) {
    return null;
  }
  const climb = readFiniteNumber(parsed.climbAltitudeFt);
  if (climb === null) {
    return null;
  }
  const heading = readFiniteNumber(parsed.initialHeadingDeg);
  if (heading !== null) {
    return `DEP ${airport} ${runway} CLB ${climb} HDG ${heading}`;
  }
  return `DEP ${airport} ${runway} CLB ${climb}`;
}

function summarizeTowerHandoffParsed(
  parsed: Record<string, unknown>
): string | null {
  const airport = readNonEmptyString(parsed.airportIcao);
  if (airport === null) {
    return null;
  }
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (runway === null) {
    return null;
  }
  return `TOWER ${airport} ${runway}`;
}

function summarizeAltitudeConstraintParsed(
  parsed: Record<string, unknown>
): string | null {
  const fix = readNonEmptyString(parsed.fix);
  if (fix === null) {
    return null;
  }
  const constraint = readNonEmptyString(parsed.constraint);
  if (constraint === null) {
    return null;
  }
  if (constraint === "NONE") {
    return `ALT NONE ${fix}`;
  }
  const altitude = readFiniteNumber(parsed.altitudeFt);
  if (altitude === null) {
    return null;
  }
  return `ALT ${constraint} ${fix} ${altitude}`;
}

function summarizeAssignProcedureParsed(
  parsed: Record<string, unknown>
): string | null {
  const procedureId = readNonEmptyString(parsed.procedureId);
  if (procedureId === null) {
    return null;
  }
  const parts = [`PROC ${procedureId}`];
  const transitionId = readNonEmptyString(parsed.transitionId);
  if (transitionId !== null) {
    parts.push(`VIA ${transitionId}`);
  }
  const cruiseAltitude = readFiniteNumber(parsed.cruiseAltitude);
  const cruiseSpeed = readFiniteNumber(parsed.cruiseSpeed);
  if (cruiseAltitude !== null && cruiseSpeed !== null) {
    parts.push(`CRZ ${cruiseAltitude}/${cruiseSpeed}`);
  }
  return parts.join(" ");
}

function summarizeFlightPlanParsed(
  parsed: Record<string, unknown>
): string | null {
  const departure = readNonEmptyString(parsed.departureAirport);
  if (departure === null) {
    return null;
  }
  const arrival = readNonEmptyString(parsed.arrivalAirport);
  if (arrival === null) {
    return null;
  }
  const cruiseAltitude = readFiniteNumber(parsed.cruiseAltitude);
  if (cruiseAltitude === null) {
    return null;
  }
  const cruiseSpeed = readFiniteNumber(parsed.cruiseSpeed);
  if (cruiseSpeed === null) {
    return null;
  }
  const route = parsed.route;
  if (!Array.isArray(route)) {
    return null;
  }
  return `FPL ${departure}-${arrival} CRZ ${cruiseAltitude}/${cruiseSpeed} RTE ${route.length}`;
}

function summarizeClearanceParsed(
  parsed: Record<string, unknown>
): string | null {
  const control = summarizeControlParsed(parsed);
  if (control === null) {
    return null;
  }
  return `CLR ${control}`;
}

function summarizeSquawkParsed(parsed: Record<string, unknown>): string | null {
  const squawk = readNonEmptyString(parsed.squawk);
  if (squawk === null) {
    return null;
  }
  return `SQUAWK ${squawk}`;
}

function summarizeEmergencyParsed(
  parsed: Record<string, unknown>
): string | null {
  const emergency = readNonEmptyString(parsed.emergency);
  if (emergency === null) {
    return null;
  }
  return `EMERG ${emergency}`;
}

function summarizeSectorHandoffParsed(
  parsed: Record<string, unknown>
): string | null {
  if (parsed.handedOff === true) {
    return "SECTOR HO";
  }
  if (parsed.handedOff === false) {
    return "SECTOR HO CLR";
  }
  return null;
}

function summarizeAtisParsed(
  parsed: Record<string, unknown>,
  path: string
): string | null {
  const airport = airportFromAtisPath(path);
  if (airport === null) {
    return null;
  }
  const runway = readNonEmptyString(parsed.runwayInUse);
  if (runway === null) {
    return null;
  }
  const parts = [`ATIS ${airport} RWY ${runway}`];
  const info = readNonEmptyString(parsed.informationIdent);
  if (info !== null) {
    parts.push(`INFO ${info}`);
  }
  if (Object.prototype.hasOwnProperty.call(parsed, "wind")) {
    const wind = parsed.wind;
    if (wind === null) {
      parts.push("WIND —");
    } else {
      const windRecord = asRecord(wind);
      if (windRecord === null) {
        return null;
      }
      const direction = readFiniteNumber(windRecord.directionDeg);
      const speed = readFiniteNumber(windRecord.speedKt);
      if (speed === null) {
        return null;
      }
      if (direction === null) {
        parts.push(`WIND VRB/${speed}`);
      } else {
        parts.push(`WIND ${direction}/${speed}`);
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(parsed, "qnhHpa")) {
    const qnh = parsed.qnhHpa;
    if (qnh === null) {
      parts.push("QNH —");
    } else {
      const qnhValue = readFiniteNumber(qnh);
      if (qnhValue === null) {
        return null;
      }
      parts.push(`QNH ${qnhValue}`);
    }
  }
  return parts.join(" ");
}

function summarizeAutoSpawnStartParsed(
  parsed: Record<string, unknown>
): string | null {
  const interval = readFiniteNumber(parsed.intervalSeconds);
  if (interval === null) {
    return null;
  }
  const maxAircraft = readFiniteNumber(parsed.maxAircraft);
  if (maxAircraft === null) {
    return null;
  }
  const templates = parsed.templates;
  if (!Array.isArray(templates)) {
    return null;
  }
  return `AUTO-SPAWN START INT ${interval} MAX ${maxAircraft} TPL ${templates.length}`;
}

function summarizeSimSpeedParsed(
  parsed: Record<string, unknown>
): string | null {
  const speed = readFiniteNumber(parsed.speedMultiplier);
  if (speed === null) {
    return null;
  }
  return `SIM SPEED ${speed}x`;
}

function instructionRouteKey(method: string, pathPattern: string): string {
  return `${method}\u0000${pathPattern}`;
}

const INSTRUCTION_ROUTES = new Map<string, InstructionRoute>([
  [
    instructionRouteKey("POST", CONTROL_PATH),
    {
      actionName: "CONTROL",
      summarizeParsed: (parsed) => summarizeControlParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", CONTROL_DIRECT_PATH),
    {
      actionName: "DIRECT TO",
      summarizePath: (path) => {
        const fixName = fixNameFromControlDirectPath(path);
        return fixName === null ? null : `DIRECT TO ${fixName}`;
      },
    },
  ],
  [
    instructionRouteKey("POST", DIRECT_TO_PATH),
    {
      actionName: "DIRECT TO",
      summarizeParsed: (parsed) => summarizeDirectToParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", HOLD_PATH),
    {
      actionName: "HOLD",
      summarizeParsed: (parsed) => summarizeHoldParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", FINAL_APPROACH_PATH),
    {
      actionName: "FINAL",
      summarizeParsed: (parsed) => summarizeFinalApproachParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", GO_AROUND_PATH),
    {
      actionName: "GA",
      summarizeParsed: (parsed) => summarizeGoAroundParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", DEPART_PATH),
    {
      actionName: "DEP",
      summarizeParsed: (parsed) => summarizeDepartParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", TOWER_HANDOFF_PATH),
    {
      actionName: "TOWER",
      summarizeParsed: (parsed) => summarizeTowerHandoffParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", ALTITUDE_CONSTRAINT_PATH),
    {
      actionName: "ALT",
      summarizeParsed: (parsed) => summarizeAltitudeConstraintParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", ASSIGN_PROCEDURE_PATH),
    {
      actionName: "PROC",
      summarizeParsed: (parsed) => summarizeAssignProcedureParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", FLIGHTPLAN_PATH),
    {
      actionName: "FPL",
      summarizeParsed: (parsed) => summarizeFlightPlanParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", ATC_CLEARANCE_PATH),
    {
      actionName: "CLR",
      summarizeParsed: (parsed) => summarizeClearanceParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", SQUAWK_PATH),
    {
      actionName: "SQUAWK",
      summarizeParsed: (parsed) => summarizeSquawkParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", EMERGENCY_PATH),
    {
      actionName: "EMERG",
      summarizeParsed: (parsed) => summarizeEmergencyParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", SECTOR_HANDOFF_PATH),
    {
      actionName: "SECTOR",
      summarizeParsed: (parsed) => summarizeSectorHandoffParsed(parsed),
    },
  ],
  [
    instructionRouteKey("PUT", ATIS_PATH),
    {
      actionName: "ATIS",
      summarizeParsed: (parsed, path) => summarizeAtisParsed(parsed, path),
    },
  ],
  [
    instructionRouteKey("POST", AUTO_SPAWN_START_PATH),
    {
      actionName: "AUTO-SPAWN START",
      summarizeParsed: (parsed) => summarizeAutoSpawnStartParsed(parsed),
    },
  ],
  [
    instructionRouteKey("POST", AUTO_SPAWN_STOP_PATH),
    {
      actionName: "AUTO-SPAWN STOP",
      fixedSummary: "AUTO-SPAWN STOP",
    },
  ],
  [
    instructionRouteKey("POST", SIM_START_PATH),
    {
      actionName: "SIM START",
      fixedSummary: "SIM START",
    },
  ],
  [
    instructionRouteKey("POST", SIM_PAUSE_PATH),
    {
      actionName: "SIM PAUSE",
      fixedSummary: "SIM PAUSE",
    },
  ],
  [
    instructionRouteKey("PUT", SIM_SPEED_PATH),
    {
      actionName: "SIM SPEED",
      summarizeParsed: (parsed) => summarizeSimSpeedParsed(parsed),
    },
  ],
]);

function matchInstructionRoute(
  method: unknown,
  pathPattern: unknown
): InstructionRoute | null {
  if (typeof method !== "string") {
    return null;
  }
  if (typeof pathPattern !== "string") {
    return null;
  }
  return (
    INSTRUCTION_ROUTES.get(instructionRouteKey(method, pathPattern)) ?? null
  );
}

const EXCLUDED_OPERATOR_INPUT_KEYS = new Set<string>([
  instructionRouteKey("PUT", EXCLUDED_WEATHER_CELLS_PATH),
  instructionRouteKey("PUT", EXCLUDED_WIND_PROFILE_PATH),
  instructionRouteKey("POST", EXCLUDED_SCENARIO_LOAD_PATH),
]);

function isExcludedWeatherOperatorInput(
  method: unknown,
  pathPattern: unknown
): boolean {
  if (typeof method !== "string") {
    return false;
  }
  if (typeof pathPattern !== "string") {
    return false;
  }
  return EXCLUDED_OPERATOR_INPUT_KEYS.has(
    instructionRouteKey(method, pathPattern)
  );
}

function resolveInstructionSummary(
  route: InstructionRoute,
  body: unknown,
  bodyTruncated: unknown,
  path: unknown,
  _pathPattern: string
): string {
  if (bodyTruncated === true) {
    return route.actionName;
  }
  const pathText = typeof path === "string" ? path : "";
  if (route.fixedSummary !== undefined) {
    return route.fixedSummary;
  }
  if (route.summarizePath !== undefined) {
    return route.summarizePath(pathText) ?? route.actionName;
  }
  if (typeof body !== "string") {
    return route.actionName;
  }
  if (body.length === 0) {
    return route.actionName;
  }
  const parsed = parseJsonObject(body);
  if (parsed === null) {
    return route.actionName;
  }
  if (route.summarizeParsed === undefined) {
    return route.actionName;
  }
  return route.summarizeParsed(parsed, pathText) ?? route.actionName;
}

function formatInstructionSummary(status: number, detail: string): string {
  if (isSuccessfulStatus(status)) {
    return detail;
  }
  return `FAILED ${status} ${detail}`;
}

function coerceOperatorInput(value: unknown): SessionActionEvent | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  if (record.kind !== OPERATOR_INPUT_KIND) {
    return null;
  }
  if (isExcludedWeatherOperatorInput(record.method, record.pathPattern)) {
    return null;
  }
  if (typeof record.pathPattern !== "string") {
    return null;
  }
  const route = matchInstructionRoute(record.method, record.pathPattern);
  if (route === null) {
    return null;
  }
  const simTimeSeconds = record.simTimeSeconds;
  if (!isRecordedSimTimeSeconds(simTimeSeconds)) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  if (!isHttpStatus(record.status)) {
    return null;
  }
  const status = record.status;
  const callsign =
    typeof record.callsign === "string" && record.callsign.length > 0
      ? record.callsign
      : MISSING_CALLSIGN;
  const detail = resolveInstructionSummary(
    route,
    record.body,
    record.bodyTruncated,
    record.path,
    record.pathPattern
  );
  return {
    simTimeSeconds,
    wallTime,
    callsign,
    category: "instruction",
    failed: !isSuccessfulStatus(status),
    summary: formatInstructionSummary(status, detail),
  };
}

function isAlertLevel(value: unknown): value is string {
  if (value === "SAFE") {
    return true;
  }
  if (value === "WHITE_CONFLICT") {
    return true;
  }
  return value === "RED_CONFLICT";
}

function formatMsawSide(value: unknown): string | null {
  if (value === null) {
    return MISSING_SIDE;
  }
  if (value === "MSA" || value === "LOW") {
    return value;
  }
  return null;
}

function coerceConflictAlertChange(value: unknown): SessionActionEvent | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  if (record.kind !== CONFLICT_ALERT_CHANGE_KIND) {
    return null;
  }
  const simTimeSeconds = record.simTimeSeconds;
  if (!isRecordedSimTimeSeconds(simTimeSeconds)) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  const callsignA = readNonEmptyString(record.callsignA);
  if (callsignA === null) {
    return null;
  }
  const callsignB = readNonEmptyString(record.callsignB);
  if (callsignB === null) {
    return null;
  }
  if (!isAlertLevel(record.from)) {
    return null;
  }
  if (!isAlertLevel(record.to)) {
    return null;
  }
  return {
    simTimeSeconds,
    wallTime,
    callsign: MISSING_CALLSIGN,
    category: "alert",
    failed: false,
    summary: `STCA ${callsignA}/${callsignB} ${record.from} → ${record.to}`,
  };
}

function coerceMsawAlertChange(value: unknown): SessionActionEvent | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  if (record.kind !== MSAW_ALERT_CHANGE_KIND) {
    return null;
  }
  const simTimeSeconds = record.simTimeSeconds;
  if (!isRecordedSimTimeSeconds(simTimeSeconds)) {
    return null;
  }
  const wallTime = normalizeWallTime(record.wallTime);
  if (wallTime === null) {
    return null;
  }
  const callsign = readNonEmptyString(record.callsign);
  if (callsign === null) {
    return null;
  }
  const from = formatMsawSide(record.from);
  if (from === null) {
    return null;
  }
  const to = formatMsawSide(record.to);
  if (to === null) {
    return null;
  }
  return {
    simTimeSeconds,
    wallTime,
    callsign,
    category: "alert",
    failed: false,
    summary: `MSAW ${from} → ${to}`,
  };
}

function coerceSessionAction(value: unknown): SessionActionEvent | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  if (record.kind === OPERATOR_INPUT_KIND) {
    return coerceOperatorInput(value);
  }
  if (record.kind === CONFLICT_ALERT_CHANGE_KIND) {
    return coerceConflictAlertChange(value);
  }
  if (record.kind === MSAW_ALERT_CHANGE_KIND) {
    return coerceMsawAlertChange(value);
  }
  return null;
}

function parseSessionActionLine(line: string): SessionActionEvent | null {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    return null;
  }
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    return null;
  }
  return coerceSessionAction(value);
}

export function parseSessionActions(jsonlText: string): SessionActionEvent[] {
  const events: SessionActionEvent[] = [];
  for (const rawLine of jsonlText.split("\n")) {
    const parsed = parseSessionActionLine(rawLine);
    if (parsed !== null) {
      events.push(parsed);
    }
  }
  return events;
}

export function countSessionActions(
  events: SessionActionEvent[]
): SessionActionCounts {
  let instructions = 0;
  let failed = 0;
  let alerts = 0;
  for (const event of events) {
    if (event.category === "instruction") {
      instructions += 1;
      if (event.failed) {
        failed += 1;
      }
    } else {
      alerts += 1;
    }
  }
  return { instructions, failed, alerts };
}

export function formatSessionActionCountSummary(
  counts: SessionActionCounts
): string {
  const instructionLabel =
    counts.instructions === 1 ? "instruction" : "instructions";
  const alertLabel = counts.alerts === 1 ? "alert" : "alerts";
  return `${counts.instructions} ${instructionLabel} / ${counts.failed} failed / ${counts.alerts} ${alertLabel}`;
}

export function formatSessionActionRow(event: SessionActionEvent): string {
  return `${formatSimTime(event.simTimeSeconds)} ${event.callsign} ${event.summary}`;
}
