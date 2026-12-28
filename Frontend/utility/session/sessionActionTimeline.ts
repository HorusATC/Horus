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
  summarize: (
    bodyText: string | null,
    path: string,
    pathPattern: string
  ) => string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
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
  const slash = rest.indexOf("/");
  if (slash === 0) {
    return null;
  }
  if (slash < 0) {
    return rest;
  }
  const segment = rest.slice(0, slash);
  return segment.length === 0 ? null : segment;
}

function airportFromAtisPath(path: string): string | null {
  return pathSegmentAfter(path, "/api/atis/");
}

function fixNameFromControlDirectPath(path: string): string | null {
  return pathSegmentAfter(path, "/direct/");
}

function summarizeControlBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const heading = readFiniteNumber(parsed.instructedHeading);
  const altitude = readFiniteNumber(parsed.instructedAltitude);
  const groundSpeed = readFiniteNumber(parsed.instructedGroundSpeed);
  if (heading === null || altitude === null || groundSpeed === null) {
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

function summarizeDirectToBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const fixName = readNonEmptyString(parsed.fixName);
  if (fixName === null) {
    return null;
  }
  if (parsed.resumeFlightPlan === true) {
    return `DIRECT TO ${fixName} RESUME`;
  }
  return `DIRECT TO ${fixName}`;
}

function summarizeHoldBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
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
  const turn =
    parsed.turnDirection === "LEFT"
      ? "L"
      : parsed.turnDirection === "RIGHT"
        ? "R"
        : "R";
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

function summarizeFinalApproachBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const airport = readNonEmptyString(parsed.airportIcao);
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (airport === null || runway === null) {
    return null;
  }
  return `FINAL ${airport} ${runway}`;
}

function summarizeGoAroundBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const airport = readNonEmptyString(parsed.airportIcao);
  const runway = readNonEmptyString(parsed.runwayDesignator);
  const climb = readFiniteNumber(parsed.climbAltitudeFt);
  if (airport === null || runway === null || climb === null) {
    return null;
  }
  return `GA ${airport} ${runway} CLB ${climb}`;
}

function summarizeDepartBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const airport = readNonEmptyString(parsed.airportIcao);
  const runway = readNonEmptyString(parsed.runwayDesignator);
  const climb = readFiniteNumber(parsed.climbAltitudeFt);
  if (airport === null || runway === null || climb === null) {
    return null;
  }
  const heading = readFiniteNumber(parsed.initialHeadingDeg);
  if (heading !== null) {
    return `DEP ${airport} ${runway} CLB ${climb} HDG ${heading}`;
  }
  return `DEP ${airport} ${runway} CLB ${climb}`;
}

function summarizeTowerHandoffBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const airport = readNonEmptyString(parsed.airportIcao);
  const runway = readNonEmptyString(parsed.runwayDesignator);
  if (airport === null || runway === null) {
    return null;
  }
  return `TOWER ${airport} ${runway}`;
}

function summarizeAltitudeConstraintBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const fix = readNonEmptyString(parsed.fix);
  const constraint = readNonEmptyString(parsed.constraint);
  if (fix === null || constraint === null) {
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

function summarizeAssignProcedureBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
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

function summarizeFlightPlanBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const departure = readNonEmptyString(parsed.departureAirport);
  const arrival = readNonEmptyString(parsed.arrivalAirport);
  const cruiseAltitude = readFiniteNumber(parsed.cruiseAltitude);
  const cruiseSpeed = readFiniteNumber(parsed.cruiseSpeed);
  const route = parsed.route;
  if (
    departure === null ||
    arrival === null ||
    cruiseAltitude === null ||
    cruiseSpeed === null ||
    !Array.isArray(route)
  ) {
    return null;
  }
  return `FPL ${departure}-${arrival} CRZ ${cruiseAltitude}/${cruiseSpeed} RTE ${route.length}`;
}

function summarizeClearanceBody(bodyText: string): string | null {
  const control = summarizeControlBody(bodyText);
  if (control === null) {
    return null;
  }
  return `CLR ${control}`;
}

function summarizeSquawkBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const squawk = readNonEmptyString(parsed.squawk);
  if (squawk === null) {
    return null;
  }
  return `SQUAWK ${squawk}`;
}

function summarizeEmergencyBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const emergency = readNonEmptyString(parsed.emergency);
  if (emergency === null) {
    return null;
  }
  return `EMERG ${emergency}`;
}

function summarizeSectorHandoffBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  if (parsed.handedOff === true) {
    return "SECTOR HO";
  }
  if (parsed.handedOff === false) {
    return "SECTOR HO CLR";
  }
  return null;
}

function summarizeAtisBody(bodyText: string, path: string): string | null {
  const airport = airportFromAtisPath(path);
  if (airport === null) {
    return null;
  }
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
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

function summarizeAutoSpawnStartBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const interval = readFiniteNumber(parsed.intervalSeconds);
  const maxAircraft = readFiniteNumber(parsed.maxAircraft);
  const templates = parsed.templates;
  if (interval === null || maxAircraft === null || !Array.isArray(templates)) {
    return null;
  }
  return `AUTO-SPAWN START INT ${interval} MAX ${maxAircraft} TPL ${templates.length}`;
}

function summarizeSimSpeedBody(bodyText: string): string | null {
  const parsed = parseJsonObject(bodyText);
  if (parsed === null) {
    return null;
  }
  const speed = readFiniteNumber(parsed.speedMultiplier);
  if (speed === null) {
    return null;
  }
  return `SIM SPEED ${speed}x`;
}

function matchInstructionRoute(
  method: unknown,
  pathPattern: unknown
): InstructionRoute | null {
  if (typeof pathPattern !== "string") {
    return null;
  }
  if (method === "POST" && pathPattern === CONTROL_PATH) {
    return {
      actionName: "CONTROL",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeControlBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === CONTROL_DIRECT_PATH) {
    return {
      actionName: "DIRECT TO",
      summarize: (_bodyText, path) => {
        const fixName = fixNameFromControlDirectPath(path);
        return fixName === null ? null : `DIRECT TO ${fixName}`;
      },
    };
  }
  if (method === "POST" && pathPattern === DIRECT_TO_PATH) {
    return {
      actionName: "DIRECT TO",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeDirectToBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === HOLD_PATH) {
    return {
      actionName: "HOLD",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeHoldBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === FINAL_APPROACH_PATH) {
    return {
      actionName: "FINAL",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeFinalApproachBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === GO_AROUND_PATH) {
    return {
      actionName: "GA",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeGoAroundBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === DEPART_PATH) {
    return {
      actionName: "DEP",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeDepartBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === TOWER_HANDOFF_PATH) {
    return {
      actionName: "TOWER",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeTowerHandoffBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === ALTITUDE_CONSTRAINT_PATH) {
    return {
      actionName: "ALT",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeAltitudeConstraintBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === ASSIGN_PROCEDURE_PATH) {
    return {
      actionName: "PROC",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeAssignProcedureBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === FLIGHTPLAN_PATH) {
    return {
      actionName: "FPL",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeFlightPlanBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === ATC_CLEARANCE_PATH) {
    return {
      actionName: "CLR",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeClearanceBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === SQUAWK_PATH) {
    return {
      actionName: "SQUAWK",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeSquawkBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === EMERGENCY_PATH) {
    return {
      actionName: "EMERG",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeEmergencyBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === SECTOR_HANDOFF_PATH) {
    return {
      actionName: "SECTOR",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeSectorHandoffBody(bodyText),
    };
  }
  if (method === "PUT" && pathPattern === ATIS_PATH) {
    return {
      actionName: "ATIS",
      summarize: (bodyText, path) =>
        bodyText === null ? null : summarizeAtisBody(bodyText, path),
    };
  }
  if (method === "POST" && pathPattern === AUTO_SPAWN_START_PATH) {
    return {
      actionName: "AUTO-SPAWN START",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeAutoSpawnStartBody(bodyText),
    };
  }
  if (method === "POST" && pathPattern === AUTO_SPAWN_STOP_PATH) {
    return {
      actionName: "AUTO-SPAWN STOP",
      summarize: () => "AUTO-SPAWN STOP",
    };
  }
  if (method === "POST" && pathPattern === SIM_START_PATH) {
    return {
      actionName: "SIM START",
      summarize: () => "SIM START",
    };
  }
  if (method === "POST" && pathPattern === SIM_PAUSE_PATH) {
    return {
      actionName: "SIM PAUSE",
      summarize: () => "SIM PAUSE",
    };
  }
  if (method === "PUT" && pathPattern === SIM_SPEED_PATH) {
    return {
      actionName: "SIM SPEED",
      summarize: (bodyText) =>
        bodyText === null ? null : summarizeSimSpeedBody(bodyText),
    };
  }
  return null;
}

function isExcludedWeatherOperatorInput(
  method: unknown,
  pathPattern: unknown
): boolean {
  if (typeof pathPattern !== "string") {
    return false;
  }
  if (method === "PUT" && pathPattern === EXCLUDED_WEATHER_CELLS_PATH) {
    return true;
  }
  if (method === "PUT" && pathPattern === EXCLUDED_WIND_PROFILE_PATH) {
    return true;
  }
  if (method === "POST" && pathPattern === EXCLUDED_SCENARIO_LOAD_PATH) {
    return true;
  }
  return false;
}

function resolveInstructionSummary(
  route: InstructionRoute,
  body: unknown,
  bodyTruncated: unknown,
  path: unknown,
  pathPattern: string
): string {
  if (bodyTruncated === true) {
    return route.actionName;
  }
  const pathText = typeof path === "string" ? path : "";
  if (typeof body !== "string") {
    const fromEmpty = route.summarize(null, pathText, pathPattern);
    return fromEmpty ?? route.actionName;
  }
  if (body.length === 0) {
    const fromEmpty = route.summarize(null, pathText, pathPattern);
    return fromEmpty ?? route.actionName;
  }
  return route.summarize(body, pathText, pathPattern) ?? route.actionName;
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
  return (
    value === "SAFE" || value === "WHITE_CONFLICT" || value === "RED_CONFLICT"
  );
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
  const callsignB = readNonEmptyString(record.callsignB);
  if (callsignA === null || callsignB === null) {
    return null;
  }
  if (!isAlertLevel(record.from) || !isAlertLevel(record.to)) {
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
  const to = formatMsawSide(record.to);
  if (from === null || to === null) {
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
