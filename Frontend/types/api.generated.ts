export interface paths {
  "/aircraft/location": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAircraftLocation"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/aircraft/location/all": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAllAircraftLocation"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/control/{callsign}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["controlAircraft"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/control/{callsign}/direct/{fixName}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["directAircraftToFix"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/create-haneda-samples": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create sample aircraft for T09 sector conflict testing
     * @description This API creates sample aircraft around T09 sector center (34.482, 138.614) for testing conflict detection system with various conflict scenarios.
     */
    post: operations["createHanedaSampleAircraft"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/create-multiple": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create multiple new aircraft
     * @description This API creates multiple aircraft based on the provided DTO array. Aircraft that already exist are skipped.
     */
    post: operations["createMultipleAircraft"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/spawn-with-flightplan": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Spawn aircraft with flight plan
     * @description Creates a new aircraft with initial position and flight plan. Fix names in route must exist in waypoints.json. T09 sector: KOITO, UNAGI, BOKJO, AOIKU.
     */
    post: operations["spawnWithFlightPlan"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/altitude-constraint": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Set or clear a crossing altitude restriction
     * @description Assigns, updates, or clears (constraint=NONE) an altitude restriction on the first remaining flight-plan waypoint matching fix (case-insensitive). Does not reset navigation mode or waypoint index.
     */
    post: operations["setAltitudeConstraint"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/assign-procedure": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Assign SID/STAR procedure
     * @description Maps an assignable RJTT RNAV STAR or VAMOS FOUR SID (optional enroute transition) onto the aircraft flight plan. VISIP and published holds are not flown. Path-table KIAS is not applied as ground speed.
     */
    post: operations["assignProcedure"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/atc-clearance": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["setAtcClearance"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/depart": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["depart"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/direct-to": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Direct aircraft to fix
     * @description Instructs aircraft to fly direct to the specified fix. Set resumeFlightPlan=true to resume flight plan after reaching the fix.
     */
    post: operations["directTo"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/emergency": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["setEmergency"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/final-approach": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["joinFinalApproach"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/flightplan": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getFlightPlan"];
    put?: never;
    post: operations["assignFlightPlan"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/go-around": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["goAround"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/hold": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Hold at fix
     * @description Instructs the aircraft to hold at the specified fix. Optional inboundCourseDeg (0 ≤ deg < 360), legMinutes or legNm (mutually exclusive; default 4.0 NM), turnDirection LEFT/RIGHT (default RIGHT), optional efcTime / eatTime as strict HHMM (0000–2359), and optional asPublished (when true, omitted inbound/turn/leg are filled from the published hold at fixName if present; otherwise historical defaults). Absent/null/false asPublished preserves historical RIGHT / 4.0 NM / fix-name-hash inbound without efcTime or eatTime.
     */
    post: operations["holdAtFix"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/resume-navigation": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["resumeNavigation"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/sector-handoff": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["setSectorHandoff"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/squawk": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["setSquawk"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/aircraft/{callsign}/tower-handoff": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["towerHandoff"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/atis": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAllAtis"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/atis/{airportIcao}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put: operations["updateAtis"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/aircraft/{callsign}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAircraftConflicts"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/all": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAllConflicts"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/critical": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getCriticalAlerts"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/filtered": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getFilteredConflicts"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/health": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getHealthStatus"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/statistics": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getConflictStatistics"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/conflict/violations": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getSeparationViolations"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/procedures": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["listProcedures"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/procedures/{id}": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getProcedure"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/auto-spawn": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["status"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/auto-spawn/start": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["start_1"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/auto-spawn/stop": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["stop"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/load": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["loadScenario"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/scheduled": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["scheduledSpawns"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/weather": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["weather"];
    put: operations["updateWeather"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/scenario/wind-profile": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["windProfile"];
    put: operations["updateWindProfile"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/session/events.jsonl": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["eventsJsonl"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/session/report": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["report"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/session/summary": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["summary"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/api/session/tracks.csv": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["tracksCsv"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/ats/airports": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAirports"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/ats/route/all": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getAtsRouteInfo"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/ats/route/suggest": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["suggestRoute"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/ats/runways": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getRunways"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/simulation/pause": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["pause"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/simulation/speed": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getSpeed"];
    put: operations["putSpeed"];
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/simulation/start": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post: operations["start"];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  "/simulation/status": {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get: operations["getStatus"];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    AircraftLocationDto: {
      atcClearance?: components["schemas"]["InstructedVectorDto"];
      callsign: string;
      destinationIata: string;
      destinationIcao: string;
      /** @enum {string} */
      emergency: "NONE" | "MAYDAY" | "PAN_PAN";
      eta: string;
      flightPlanRoute?: components["schemas"]["FlightPlanRoutePointDto"][];
      goAround: boolean;
      holding?: components["schemas"]["HoldingDto"];
      initialClimb: boolean;
      instructedVector: components["schemas"]["InstructedVectorDto"];
      model: string;
      msawAlert?: components["schemas"]["MsawAlertDto"];
      navigationMode: string;
      originIata: string;
      originIcao: string;
      position: components["schemas"]["PositionDto"];
      /** Format: double */
      riskLevel: number;
      sectorHandoff: boolean;
      squawk?: string | null;
      towerHandoff: boolean;
      type: string;
      unreachableAltitudeConstraints?: string[];
      vector: components["schemas"]["VectorDto"];
      weatherAlert?: components["schemas"]["WeatherAlertDto"];
    };
    AltitudeConstraintRequestDto: {
      /** Format: int32 */
      altitudeFt?: number | null;
      /** @enum {string} */
      constraint: "AT" | "AT_OR_ABOVE" | "AT_OR_BELOW" | "NONE";
      fix: string;
    };
    AltitudeConstraintResponseDto: {
      /** Format: int32 */
      altitudeFt?: number | null;
      callsign: string;
      /** @enum {string} */
      constraint: "AT" | "AT_OR_ABOVE" | "AT_OR_BELOW" | "NONE";
      fix: string;
      navigationMode: string;
      /** Format: int32 */
      previousAltitudeFt?: number | null;
      previousConstraint: string;
      success: boolean;
      unreachableAltitudeConstraints: string[];
      /** Format: int32 */
      waypointIndex: number;
    };
    AssignProcedureRequestDto: {
      /** Format: int32 */
      cruiseAltitude?: number;
      /** Format: int32 */
      cruiseSpeed?: number;
      procedureId: string;
      transitionId?: string;
    };
    AssignProcedureResponseDto: {
      callsign: string;
      navigationMode: string;
      procedureId: string;
      procedureVaActive: boolean;
      /** Format: double */
      procedureVaAltitudeFt?: number;
      /** Format: double */
      procedureVaCourseTrueDeg?: number;
      success: boolean;
      transitionId?: string;
      waypoints: string[];
    };
    AtisStateDto: {
      airportIcao: string;
      airportName: string;
      availableRunways: string[];
      informationIdent: string;
      qnhAvailable: boolean;
      /** Format: int32 */
      qnhHpa?: number;
      /** Format: int32 */
      revision: number;
      runwayInUse: string;
      text: string;
      windAvailable: boolean;
      /** Format: int32 */
      windDirectionDeg?: number;
      /** Format: int32 */
      windSpeedKt?: number;
    };
    AutoSpawnStartRequestDto: {
      /**
       * Format: int32
       * @description Simulation-second interval between auto-spawn attempts
       */
      intervalSeconds: number;
      /**
       * Format: int32
       * @description Maximum live aircraft count (all aircraft in the repository)
       */
      maxAircraft: number;
      /**
       * Format: int32
       * @description Optional RNG seed for the shuffled template cycle. When omitted, a fixed default seed is used (deterministic).
       */
      seed?: number | null;
      templateWeights?: number[] | null;
      /** @description Spawn templates (SpawnWithFlightPlanDto shape; spawnTime ignored). Each entry requires non-null initialPosition. */
      templates: components["schemas"]["SpawnWithFlightPlanDto"][];
    };
    AutoSpawnStatusDto: {
      enabled: boolean;
      /** Format: int32 */
      intervalSeconds?: number | null;
      /** Format: int32 */
      maxAircraft?: number | null;
      /** Format: int64 */
      nextSpawnSimTimeSeconds?: number | null;
      /** Format: int32 */
      seed?: number | null;
      /** Format: int64 */
      simTimeSeconds: number;
      /** Format: int32 */
      skippedCount: number;
      /** Format: int32 */
      spawnedCount: number;
      /** Format: int32 */
      templateCount: number;
      templateWeights?: number[] | null;
    };
    ConflictAlertDto: {
      alertLevel: string;
      callsignA: string;
      callsignB: string;
      /** Format: double */
      closestHorizontalDistance: number;
      /** Format: double */
      closestVerticalDistance: number;
      conflictPredicted: boolean;
      /** Format: double */
      currentHorizontalDistance: number;
      currentSeparationViolation: boolean;
      /** Format: double */
      currentVerticalDistance: number;
      /** @enum {string} */
      horizontalMinimumKind: "TERMINAL" | "ENROUTE" | "WAKE";
      /** Format: double */
      requiredHorizontalSeparationNm: number;
      /** Format: double */
      riskLevel: number;
      /** Format: double */
      timeToClosest: number;
      /** @enum {string} */
      wakeFollowerCategory?: "J" | "H" | "M" | "L";
      /** @enum {string} */
      wakeLeaderCategory?: "J" | "H" | "M" | "L";
    };
    ConflictStatisticsDto: {
      /** Format: double */
      avgRiskLevel: number;
      /** Format: double */
      maxRiskLevel: number;
      /** Format: int64 */
      redConflictCount: number;
      /** Format: int64 */
      safeCount: number;
      /** Format: int64 */
      separationViolationCount: number;
      /** Format: int64 */
      totalConflicts: number;
      /** Format: int64 */
      whiteConflictCount: number;
    };
    ControlAircraftDto: {
      /** Format: int32 */
      instructedAltitude: number;
      /** Format: int32 */
      instructedGroundSpeed: number;
      /** Format: int32 */
      instructedHeading: number;
      /** Format: int32 */
      instructedIndicatedAirspeed?: number;
      /**
       * Format: double
       * @description Optional Mach instruction; mutually exclusive with instructedIndicatedAirspeed. Null/omit keeps GS or IAS mode.
       */
      instructedMach?: number | null;
    };
    CreateAircraftDto: {
      /** Format: int32 */
      altitude: number;
      callsign: string;
      destinationIata: string;
      destinationIcao: string;
      eta: string;
      /** Format: int32 */
      groundSpeed: number;
      /** Format: int32 */
      heading: number;
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
      originIata: string;
      originIcao: string;
      type: string;
      /** Format: int32 */
      verticalSpeed: number;
    };
    DepartRequestDto: {
      airportIcao: string;
      /** Format: int32 */
      climbAltitudeFt: number;
      /** Format: double */
      initialHeadingDeg?: number;
      runwayDesignator: string;
    };
    DirectToRequestDto: {
      fixName: string;
      resumeFlightPlan: boolean;
    };
    EmergencyAssignmentDto: {
      emergency: string;
    };
    EmergencyResponseDto: {
      callsign: string;
      /** @enum {string} */
      emergency: "NONE" | "MAYDAY" | "PAN_PAN";
      success: boolean;
    };
    FinalApproachRequestDto: {
      airportIcao: string;
      runwayDesignator: string;
    };
    FlightPlanDto: {
      aircraftType?: string;
      arrivalAirport: string;
      callsign: string;
      /** Format: int32 */
      cruiseAltitude: number;
      /** Format: int32 */
      cruiseSpeed: number;
      departureAirport: string;
      route: components["schemas"]["FlightPlanWaypointDto"][];
    };
    FlightPlanRoutePointDto: {
      fix: string;
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
    };
    FlightPlanStatusDto: {
      arrivalAirport?: string;
      callsign: string;
      currentWaypoint?: string | null;
      /** Format: int32 */
      currentWaypointIndex?: number;
      departureAirport?: string;
      hasFlightPlan: boolean;
      navigationMode: string;
      procedureVaActive?: boolean;
      remainingWaypoints?: string[];
      route?: components["schemas"]["RoutePointDto"][];
    };
    FlightPlanWaypointDto: {
      action?: string;
      /** Format: int32 */
      altitude?: number;
      constraint?: string;
      fix: string;
      /** Format: int32 */
      speed?: number;
    };
    GoAroundRequestDto: {
      airportIcao: string;
      /** Format: int32 */
      climbAltitudeFt: number;
      runwayDesignator: string;
    };
    HealthStatusDto: {
      /** Format: int64 */
      criticalConflicts: number;
      status?: string;
      /** Format: int64 */
      timestamp: number;
      /** Format: int64 */
      totalConflicts: number;
    };
    HoldRequestDto: {
      asPublished?: boolean;
      eatTime?: string;
      efcTime?: string;
      fixName: string;
      /** Format: double */
      inboundCourseDeg?: number;
      /** Format: double */
      legMinutes?: number;
      /** Format: double */
      legNm?: number;
      turnDirection?: string;
    };
    HoldingDto: {
      /** @example 1445 */
      eatTime?: string;
      /** @example 1430 */
      efcTime?: string;
      /** @enum {string} */
      entryProcedure?: "DIRECT" | "TEARDROP" | "PARALLEL";
      /** Format: double */
      fixLatitude: number;
      /** Format: double */
      fixLongitude: number;
      fixName: string;
      /** Format: double */
      inboundCourseDeg: number;
      /** Format: double */
      legMinutes?: number;
      /** Format: double */
      legNm?: number;
      /** Format: double */
      outboundLegNm: number;
      pattern: components["schemas"]["PatternPointDto"][];
      /** @enum {string} */
      turnDirection: "LEFT" | "RIGHT";
      /** Format: double */
      turnRadiusNm: number;
      /** Format: double */
      turnRateDegPerSec: number;
    };
    InitialPositionDto: {
      /** Format: int32 */
      altitude: number;
      /** Format: int32 */
      groundSpeed: number;
      /** Format: int32 */
      heading: number;
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
      /** Format: int32 */
      verticalSpeed: number;
    };
    InstructedVectorDto: {
      /** Format: double */
      altitude: number;
      /** Format: double */
      groundSpeed: number;
      /** Format: double */
      heading: number;
      /** Format: int32 */
      indicatedAirspeed?: number | null;
      /** Format: double */
      mach?: number | null;
    };
    MsawAircraftDto: {
      activeAtEnd: boolean;
      callsign: string;
      /** Format: int64 */
      episodeCount: number;
      /** Format: int64 */
      firstSimTimeSeconds: number;
      /** Format: int64 */
      lastSimTimeSeconds: number;
      /** Format: int64 */
      lowSeconds: number;
      /** Format: int64 */
      msaSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
    };
    MsawAlertDto: {
      /** Format: double */
      msaFt: number;
      /** @enum {string} */
      trigger: "CURRENT" | "PREDICTED";
      /** @enum {string} */
      type: "MSA" | "LOW";
    };
    MsawDto: {
      aircraft: components["schemas"]["MsawAircraftDto"][];
      /** Format: int64 */
      episodeCount: number;
      /** Format: int64 */
      lowSeconds: number;
      /** Format: int64 */
      msaSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
    };
    OperatorInputsDto: {
      byPathPattern: components["schemas"]["PathPatternCountDto"][];
      /** Format: int64 */
      failed: number;
      /** Format: int64 */
      succeeded: number;
      /** Format: int64 */
      total: number;
    };
    PathPatternCountDto: {
      /** Format: int64 */
      count: number;
      /** Format: int64 */
      failed: number;
      pathPattern: string;
      /** Format: int64 */
      succeeded: number;
    };
    PatternPointDto: {
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
    };
    PositionDto: {
      /** Format: double */
      altitude: number;
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
    };
    ProcedureListResponseDto: {
      procedures: components["schemas"]["ProcedureSummaryDto"][];
      sourceNotice: string;
    };
    ProcedureSummaryDto: {
      airportIcao: string;
      applicableRunways: string[];
      assignable: boolean;
      enrouteTransitions: string[];
      family: string;
      id: string;
      /** Format: int32 */
      legCount: number;
      name: string;
      rnav: boolean;
      /** @enum {string} */
      type: "SID" | "STAR" | "SID_TRANSITION";
      variant: string;
    };
    RoutePointDto: {
      /** Format: int32 */
      altitude?: number;
      /** @enum {string} */
      constraint?: "AT" | "AT_OR_ABOVE" | "AT_OR_BELOW" | "BETWEEN" | "NONE";
      fix: string;
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
    };
    ScenarioAtisSeedDto: {
      icao: string;
      runwayInUse: string;
    };
    ScenarioDepartDto: {
      airportIcao: string;
      /** Format: int32 */
      climbAltitudeFt: number;
      /** Format: double */
      initialHeadingDeg?: number;
      runwayDesignator: string;
    };
    ScenarioLoadDto: {
      aircraft: components["schemas"]["SpawnWithFlightPlanDto"][];
      atis?: components["schemas"]["ScenarioAtisSeedDto"][];
      autoSpawn?: components["schemas"]["AutoSpawnStartRequestDto"];
      createdAt?: string;
      description?: string;
      scenarioName?: string;
      weather?: components["schemas"]["ScenarioWeatherBlockDto"];
    };
    ScenarioWeatherBlockDto: {
      cells: components["schemas"]["WeatherCellDto"][];
      windProfile?: components["schemas"]["WindProfileLevelDto"][] | null;
    };
    ScenarioWeatherResponseDto: {
      /** Format: int32 */
      cellCount: number;
      cells: components["schemas"]["WeatherCellDto"][];
      windProfile?: components["schemas"]["WindProfileLevelDto"][] | null;
    };
    ScenarioWeatherUpdateRequestDto: {
      cells: components["schemas"]["WeatherCellDto"][];
    };
    ScenarioWindProfileResponseDto: {
      levels: components["schemas"]["WindProfileLevelDto"][];
    };
    ScenarioWindProfileUpdateRequestDto: {
      levels: components["schemas"]["WindProfileLevelDto"][];
    };
    ScheduledSpawnItemDto: {
      aircraftType?: string | null;
      callsign: string;
      destination?: string | null;
      origin?: string | null;
      procedureId?: string | null;
      /** Format: int64 */
      remainingSeconds: number;
      /** Format: int32 */
      spawnTime: number;
    };
    ScheduledSpawnsResponseDto: {
      scheduled: components["schemas"]["ScheduledSpawnItemDto"][];
      /** Format: int32 */
      scheduledCount: number;
      /** Format: int64 */
      simTimeSeconds: number;
    };
    ScoringDeductionDto: {
      /** @enum {string} */
      category:
        | "STCA_WHITE_ALERT"
        | "STCA_RED_ALERT"
        | "STCA_SEPARATION_VIOLATION"
        | "MSAW_MSA"
        | "MSAW_LOW";
      /** Format: int64 */
      count: number;
      /** Format: int64 */
      points: number;
      /** Format: int64 */
      pointsPerOccurrence: number;
      /** Format: int64 */
      pointsPerSecond: number;
      /** Format: int64 */
      seconds: number;
    };
    ScoringDto: {
      /** Format: int64 */
      baseScore: number;
      deductions: components["schemas"]["ScoringDeductionDto"][];
      /** @enum {string} */
      grade: "A" | "B" | "C" | "D" | "F";
      rulesVersion: string;
      /** Format: int64 */
      score: number;
      /** Format: int64 */
      totalDeduction: number;
      truncated: boolean;
    };
    SectorHandoffRequestDto: {
      handedOff: boolean;
    };
    SectorHandoffResponseDto: {
      callsign: string;
      sectorHandoff: boolean;
      success: boolean;
    };
    SessionLimits: {
      /** Format: int32 */
      maxBodyBytes: number;
      /** Format: int32 */
      maxEvents: number;
      /** Format: int32 */
      maxTrackSamples: number;
    };
    SessionReportDto: {
      /** Format: int64 */
      distinctAircraftCount: number;
      /** Format: int64 */
      droppedEvents: number;
      /** Format: int64 */
      droppedTrackSamples: number;
      /** Format: int64 */
      eventCount: number;
      msaw: components["schemas"]["MsawDto"];
      operatorInputs: components["schemas"]["OperatorInputsDto"];
      scenarioName?: string | null;
      scoring: components["schemas"]["ScoringDto"];
      /** Format: int64 */
      simTimeSeconds: number;
      /** Format: date-time */
      startedAtUtc?: string | null;
      stca: components["schemas"]["StcaDto"];
      /** Format: int64 */
      trackSampleCount: number;
      truncated: boolean;
      weather?: components["schemas"]["WeatherDto"];
    };
    SessionSummary: {
      /** Format: int64 */
      droppedEvents: number;
      /** Format: int64 */
      droppedTrackSamples: number;
      /** Format: int64 */
      eventCount: number;
      limits?: components["schemas"]["SessionLimits"];
      scenarioName?: string;
      /** Format: int64 */
      simTimeSeconds: number;
      /** Format: date-time */
      startedAtUtc?: string;
      /** Format: int64 */
      trackSampleCount: number;
    };
    SimulationSpeedRequest: {
      /** Format: double */
      speedMultiplier: number;
    };
    SimulationSpeedResponse: {
      /** Format: double */
      speedMultiplier: number;
      /** Format: int32 */
      tickIntervalWallMs: number;
    };
    SimulationStatusDto: {
      isSimulationRunning: boolean;
      /** Format: double */
      speedMultiplier: number;
      /** Format: int32 */
      tickIntervalWallMs: number;
    };
    SpawnWithFlightPlanDto: {
      depart?: components["schemas"]["ScenarioDepartDto"];
      flightPlan: components["schemas"]["FlightPlanDto"];
      initialPosition: components["schemas"]["InitialPositionDto"];
      procedureId?: string;
      /**
       * Format: int32
       * @description Simulation seconds from session start. null or 0 = immediate; 1..86400 = scheduled (scenario load only; ignored by spawn-with-flightplan)
       */
      spawnTime?: number | null;
      transitionId?: string;
    };
    SquawkAssignmentDto: {
      squawk: string;
    };
    StcaDto: {
      /** Format: int64 */
      episodeCount: number;
      pairs: components["schemas"]["StcaPairDto"][];
      /** Format: int64 */
      redAlertSeconds: number;
      /** Format: int64 */
      separationViolationSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
      /** Format: int64 */
      whiteAlertSeconds: number;
    };
    StcaPairDto: {
      activeAtEnd: boolean;
      callsignA: string;
      callsignB: string;
      /** Format: int64 */
      episodeCount: number;
      /** Format: int64 */
      firstSimTimeSeconds: number;
      /** Format: int64 */
      lastSimTimeSeconds: number;
      /** @enum {string} */
      maxAlertLevel: "WHITE_CONFLICT" | "RED_CONFLICT";
      /** Format: int64 */
      redAlertSeconds: number;
      /** Format: int64 */
      separationViolationSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
      /** Format: int64 */
      whiteAlertSeconds: number;
    };
    TowerHandoffRequestDto: {
      airportIcao: string;
      runwayDesignator: string;
    };
    UpdateAtisRequestDto: {
      /** Format: int32 */
      expectedRevision?: number;
      informationIdent?: string;
      /** Format: int32 */
      qnhHpa?: number | null;
      runwayInUse: string;
      wind?: components["schemas"]["WindDto"];
    };
    VectorDto: {
      /** Format: double */
      groundSpeed: number;
      /** Format: double */
      heading: number;
      /** Format: double */
      track: number;
      /** Format: double */
      verticalSpeed: number;
    };
    WeatherAircraftDto: {
      activeAtEnd: boolean;
      callsign: string;
      /** Format: int64 */
      episodeCount: number;
      /** Format: int64 */
      firstSimTimeSeconds: number;
      /** Format: int64 */
      insideEpisodeCount: number;
      /** Format: int64 */
      insideSeconds: number;
      /** Format: int64 */
      lastSimTimeSeconds: number;
      /** @enum {string} */
      peakIntensity: "MODERATE" | "HEAVY" | "EXTREME";
      /** Format: int64 */
      predictedOnlyEpisodeCount: number;
      /** Format: int64 */
      predictedSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
    };
    WeatherAlertDto: {
      /** @enum {string} */
      intensity: "MODERATE" | "HEAVY" | "EXTREME";
      /** @enum {string} */
      trigger: "INSIDE" | "PREDICTED";
    };
    WeatherCellDto: {
      /** Format: int32 */
      baseAltitudeFt?: number | null;
      /** Format: double */
      driftHeadingDeg?: number | null;
      /** Format: double */
      driftSpeedKt?: number | null;
      /** @enum {string} */
      intensity: "LIGHT" | "MODERATE" | "HEAVY" | "EXTREME";
      /** Format: double */
      latitude: number;
      /** Format: double */
      longitude: number;
      /** Format: double */
      radiusNm: number;
      /** Format: int32 */
      topAltitudeFt?: number | null;
    };
    WeatherDto: {
      aircraft: components["schemas"]["WeatherAircraftDto"][];
      /** Format: int64 */
      episodeCount: number;
      /** Format: int64 */
      insideEpisodeCount: number;
      /** Format: int64 */
      insideSeconds: number;
      /** @enum {string|null} */
      peakIntensity?: "MODERATE" | "HEAVY" | "EXTREME" | null;
      /** Format: int64 */
      predictedOnlyEpisodeCount: number;
      /** Format: int64 */
      predictedSeconds: number;
      /** Format: int64 */
      totalAlertSeconds: number;
    };
    WindDto: {
      /** Format: int32 */
      directionDeg?: number;
      /** Format: int32 */
      speedKt: number;
    };
    WindProfileLevelDto: {
      /** Format: int32 */
      altitudeFt: number;
      /** Format: int32 */
      directionDeg: number;
      /** Format: int32 */
      speedKt: number;
    };
  };
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  getAircraftLocation: {
    parameters: {
      query: {
        callsign: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AircraftLocationDto"];
        };
      };
    };
  };
  getAllAircraftLocation: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AircraftLocationDto"][];
        };
      };
    };
  };
  controlAircraft: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ControlAircraftDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": string;
        };
      };
    };
  };
  directAircraftToFix: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
        fixName: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": string;
        };
      };
    };
  };
  createHanedaSampleAircraft: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Sample aircraft created successfully */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          /**
           * @example [
           *       "Sample aircraft created: 28 aircraft around T09 sector"
           *     ]
           */
          "application/json": unknown;
        };
      };
    };
  };
  createMultipleAircraft: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        /**
         * @example [
         *       {
         *         "callsign": "SKY514",
         *         "latitude": 34.99,
         *         "longitude": 139.613,
         *         "altitude": 27050,
         *         "groundSpeed": 400,
         *         "verticalSpeed": 0,
         *         "heading": 70,
         *         "type": "B738",
         *         "originIata": "OKA",
         *         "originIcao": "ROAH",
         *         "destinationIata": "HND",
         *         "destinationIcao": "RJTT",
         *         "eta": "2024-09-11T12:55:00Z"
         *       },
         *       {
         *         "callsign": "ANA123",
         *         "latitude": 34.86,
         *         "longitude": 139.764,
         *         "altitude": 30000,
         *         "groundSpeed": 450,
         *         "verticalSpeed": 0,
         *         "heading": 60,
         *         "type": "B777",
         *         "originIata": "ITM",
         *         "originIcao": "RJOO",
         *         "destinationIata": "NRT",
         *         "destinationIcao": "RJAA",
         *         "eta": "2024-09-11T14:10:00Z"
         *       }
         *     ]
         */
        "application/json": components["schemas"]["CreateAircraftDto"][];
      };
    };
    responses: {
      /** @description Aircraft created successfully */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          /**
           * @example [
           *       "Aircraft created: SKY514",
           *       "Aircraft created: JAL512"
           *     ]
           */
          "application/json": unknown;
        };
      };
      /** @description All aircraft already exist */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          /** @example All aircraft already exist. */
          "application/json": unknown;
        };
      };
    };
  };
  spawnWithFlightPlan: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SpawnWithFlightPlanDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  setAltitudeConstraint: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["AltitudeConstraintRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["AltitudeConstraintResponseDto"];
        };
      };
    };
  };
  assignProcedure: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["AssignProcedureRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AssignProcedureResponseDto"];
        };
      };
    };
  };
  setAtcClearance: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ControlAircraftDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": string;
        };
      };
    };
  };
  depart: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["DepartRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  directTo: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        /**
         * @example {
         *       "fixName": "UNAGI",
         *       "resumeFlightPlan": true
         *     }
         */
        "application/json": components["schemas"]["DirectToRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  setEmergency: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["EmergencyAssignmentDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["EmergencyResponseDto"];
        };
      };
    };
  };
  joinFinalApproach: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["FinalApproachRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  getFlightPlan: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["FlightPlanStatusDto"];
        };
      };
    };
  };
  assignFlightPlan: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["FlightPlanDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  goAround: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["GoAroundRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  holdAtFix: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["HoldRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  resumeNavigation: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  setSectorHandoff: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SectorHandoffRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["SectorHandoffResponseDto"];
        };
      };
    };
  };
  setSquawk: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SquawkAssignmentDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": string;
        };
      };
    };
  };
  towerHandoff: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["TowerHandoffRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  getAllAtis: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AtisStateDto"][];
        };
      };
    };
  };
  updateAtis: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        airportIcao: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["UpdateAtisRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AtisStateDto"];
        };
      };
    };
  };
  getAircraftConflicts: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        callsign: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictAlertDto"][];
        };
      };
    };
  };
  getAllConflicts: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictAlertDto"][];
        };
      };
    };
  };
  getCriticalAlerts: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictAlertDto"][];
        };
      };
    };
  };
  getFilteredConflicts: {
    parameters: {
      query?: {
        level?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictAlertDto"][];
        };
      };
    };
  };
  getHealthStatus: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["HealthStatusDto"];
        };
      };
    };
  };
  getConflictStatistics: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictStatisticsDto"];
        };
      };
    };
  };
  getSeparationViolations: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["ConflictAlertDto"][];
        };
      };
    };
  };
  listProcedures: {
    parameters: {
      query?: {
        airport?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ProcedureListResponseDto"];
        };
      };
    };
  };
  getProcedure: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  status: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AutoSpawnStatusDto"];
        };
      };
    };
  };
  start_1: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["AutoSpawnStartRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": Record<string, never>;
        };
      };
    };
  };
  stop: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["AutoSpawnStatusDto"];
        };
      };
    };
  };
  loadScenario: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ScenarioLoadDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": {
            [key: string]: unknown;
          };
        };
      };
    };
  };
  scheduledSpawns: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ScheduledSpawnsResponseDto"];
        };
      };
    };
  };
  weather: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ScenarioWeatherResponseDto"];
        };
      };
    };
  };
  updateWeather: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ScenarioWeatherUpdateRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": Record<string, never>;
        };
      };
    };
  };
  windProfile: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["ScenarioWindProfileResponseDto"];
        };
      };
    };
  };
  updateWindProfile: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["ScenarioWindProfileUpdateRequestDto"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": Record<string, never>;
        };
      };
    };
  };
  eventsJsonl: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/x-ndjson": string;
        };
      };
    };
  };
  report: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["SessionReportDto"];
        };
      };
    };
  };
  summary: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": components["schemas"]["SessionSummary"];
        };
      };
    };
  };
  tracksCsv: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "text/csv;charset=UTF-8": string;
        };
      };
    };
  };
  getAirports: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            [key: string]: unknown;
          }[];
        };
      };
    };
  };
  getAtsRouteInfo: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": string;
        };
      };
    };
  };
  suggestRoute: {
    parameters: {
      query: {
        origin: string;
        destination: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": Record<string, never>;
        };
      };
    };
  };
  getRunways: {
    parameters: {
      query?: {
        airport?: string;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "application/json": {
            [key: string]: unknown;
          }[];
        };
      };
    };
  };
  pause: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  getSpeed: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["SimulationSpeedResponse"];
        };
      };
    };
  };
  putSpeed: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        "application/json": components["schemas"]["SimulationSpeedRequest"];
      };
    };
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": Record<string, never>;
        };
      };
    };
  };
  start: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
    };
  };
  getStatus: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description OK */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          "*/*": components["schemas"]["SimulationStatusDto"];
        };
      };
    };
  };
}
