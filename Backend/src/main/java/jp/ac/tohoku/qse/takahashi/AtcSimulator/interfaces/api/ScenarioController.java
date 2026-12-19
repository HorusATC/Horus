package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.DEFAULT_SIMULATION_ETA;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AirportCodeParsing;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AtisService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler.PendingSpawn;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.departure.InitialClimbGeometry;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AirportCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.CreateAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.FlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.InitialPositionDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioAtisSeedDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioDepartDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioLoadDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScheduledSpawnItemDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScheduledSpawnsResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SpawnWithFlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.DefaultAirports;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/scenario")
public class ScenarioController {

    private static final Logger logger = LoggerFactory.getLogger(ScenarioController.class);
    private static final int MAX_SPAWN_TIME_SECONDS = 86400;

    private final ScenarioService scenarioService;
    private final AircraftRepository aircraftRepository;
    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final AirportCatalog airportCatalog;
    private final AtisService atisService;
    private final ProcedureSpawnSupport procedureSpawnSupport;
    private final RunwayCatalog runwayCatalog;
    private final SessionRecorder sessionRecorder;
    private final ScenarioSpawnScheduler scenarioSpawnScheduler;

    public ScenarioController(
            ScenarioService scenarioService,
            AircraftRepository aircraftRepository,
            FlightPlanFromDtoConverter flightPlanConverter,
            AirportCatalog airportCatalog,
            AtisService atisService,
            ProcedureSpawnSupport procedureSpawnSupport,
            RunwayCatalog runwayCatalog,
            SessionRecorder sessionRecorder,
            ScenarioSpawnScheduler scenarioSpawnScheduler) {
        this.scenarioService = scenarioService;
        this.aircraftRepository = aircraftRepository;
        this.flightPlanConverter = flightPlanConverter;
        this.airportCatalog = airportCatalog;
        this.atisService = atisService;
        this.procedureSpawnSupport = procedureSpawnSupport;
        this.runwayCatalog = runwayCatalog;
        this.sessionRecorder = sessionRecorder;
        this.scenarioSpawnScheduler = scenarioSpawnScheduler;
    }

    @PostMapping(path = "/load", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> loadScenario(
            @Valid @RequestBody ScenarioLoadDto dto) {
        if (dto.aircraft() == null || dto.aircraft().isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "message", "aircraft array is required and must not be empty"));
        }

        Set<String> seenCallsigns = new HashSet<>();
        for (SpawnWithFlightPlanDto ac : dto.aircraft()) {
            String cs = ac.flightPlan().callsign();
            if (!seenCallsigns.add(cs)) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", "Duplicate callsign: " + cs));
            }
        }

        for (SpawnWithFlightPlanDto ac : dto.aircraft()) {
            Integer spawnTime = ac.spawnTime();
            if (spawnTime != null && (spawnTime < 0 || spawnTime > MAX_SPAWN_TIME_SECONDS)) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "spawnTime must be between 0 and " + MAX_SPAWN_TIME_SECONDS + " (inclusive)"));
            }
        }

        // Validate FlightPlan of aircraft that will be spawned; skip those without initialPosition
        for (SpawnWithFlightPlanDto ac : dto.aircraft()) {
            if (ac.initialPosition() == null) continue;
            if (ac.procedureId() == null || ac.procedureId().isBlank()) {
                try {
                    flightPlanConverter.toDomain(ac.flightPlan());
                } catch (IllegalArgumentException e) {
                    return ResponseEntity.badRequest()
                            .body(Map.of("success", false, "message", e.getMessage()));
                }
            }
        }

        ProcedureSpawnSupport.ResolveResult[] resolved = new ProcedureSpawnSupport.ResolveResult[dto.aircraft().size()];
        for (int i = 0; i < dto.aircraft().size(); i++) {
            SpawnWithFlightPlanDto ac = dto.aircraft().get(i);
            if (ac.initialPosition() == null) {
                resolved[i] = ProcedureSpawnSupport.ResolveResult.none();
                continue;
            }
            ProcedureSpawnSupport.ResolveResult result = procedureSpawnSupport.resolve(ac);
            if (result.kind() == ProcedureSpawnSupport.ResolveKind.NOT_FOUND) {
                return ResponseEntity.notFound().build();
            }
            if (result.kind() == ProcedureSpawnSupport.ResolveKind.BAD_REQUEST) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", result.message()));
            }
            resolved[i] = result;
        }

        ResponseEntity<Map<String, Object>> atisError = validateAtisSeeds(dto.atis());
        if (atisError != null) {
            return atisError;
        }

        ResponseEntity<Map<String, Object>> departError = validateDepartSeeds(dto.aircraft());
        if (departError != null) {
            return departError;
        }

        GlobalVariables.isSimulationRunning = false;

        record ImmediateSpawn(SpawnWithFlightPlanDto aircraft, ProcedureSpawnSupport.ResolveResult result) {}
        List<ImmediateSpawn> immediates = new ArrayList<>();
        List<PendingSpawn> scheduled = new ArrayList<>();
        for (int i = 0; i < dto.aircraft().size(); i++) {
            SpawnWithFlightPlanDto ac = dto.aircraft().get(i);
            if (ac.initialPosition() == null) {
                logger.warn("Skipping aircraft {}: missing initialPosition", ac.flightPlan().callsign());
                continue;
            }
            ProcedureSpawnSupport.ResolveResult result = resolved[i];
            if (isImmediate(ac.spawnTime())) {
                immediates.add(new ImmediateSpawn(ac, result));
            } else {
                scheduled.add(toPendingSpawn(ac, result, i));
            }
        }

        // Hold the scheduler lock across clearing the old queue, resetting airspace/ATIS,
        // spawning immediates, starting the session, and installing the new queue so an
        // in-flight tick cannot leak an old-scenario aircraft into the cleared airspace.
        AtomicInteger spawnedCount = new AtomicInteger();
        AtomicReference<ResponseEntity<Map<String, Object>>> spawnError = new AtomicReference<>();
        try {
            scenarioSpawnScheduler.replacePendingDuringReset(scheduled, () -> {
                aircraftRepository.clear();
                atisService.resetToDefaults();
                applyAtisSeeds(dto.atis());
                for (ImmediateSpawn immediate : immediates) {
                    ResponseEntity<Map<String, Object>> error =
                            spawnAircraftNow(immediate.aircraft(), immediate.result());
                    if (error != null) {
                        spawnError.set(error);
                        throw new IllegalStateException("immediate spawn rejected");
                    }
                    spawnedCount.incrementAndGet();
                }
                sessionRecorder.startSession(dto.scenarioName());
            });
        } catch (IllegalStateException ex) {
            if (spawnError.get() != null) {
                return spawnError.get();
            }
            throw ex;
        }

        int aircraftCount = spawnedCount.get() + scheduled.size();
        logger.info(
                "Scenario loaded: {} aircraft ({} immediate, {} scheduled), scenarioName={}",
                aircraftCount,
                spawnedCount.get(),
                scheduled.size(),
                dto.scenarioName());
        Map<String, Object> body = new HashMap<>();
        body.put("success", true);
        body.put("scenarioName", dto.scenarioName());
        body.put("aircraftCount", aircraftCount);
        body.put("spawnedCount", spawnedCount.get());
        body.put("scheduledCount", scheduled.size());
        body.put("message", "Scenario loaded successfully");
        return ResponseEntity.ok(body);
    }

    @GetMapping(path = "/scheduled", produces = "application/json")
    public ScheduledSpawnsResponseDto scheduledSpawns() {
        long simTimeSeconds = sessionRecorder.currentSimTimeSeconds();
        List<PendingSpawn> pending = scenarioSpawnScheduler.snapshot();
        List<ScheduledSpawnItemDto> items = new ArrayList<>(pending.size());
        for (PendingSpawn entry : pending) {
            items.add(new ScheduledSpawnItemDto(
                    entry.callsign(),
                    entry.spawnTime(),
                    Math.max(0L, entry.spawnTime() - simTimeSeconds),
                    entry.procedureId(),
                    entry.aircraftType(),
                    entry.from(),
                    entry.to()));
        }
        return new ScheduledSpawnsResponseDto(simTimeSeconds, items.size(), items);
    }

    private PendingSpawn toPendingSpawn(
            SpawnWithFlightPlanDto ac, ProcedureSpawnSupport.ResolveResult result, int scenarioOrder) {
        FlightPlanDto fp = ac.flightPlan();
        return new PendingSpawn(
                ac.spawnTime(),
                scenarioOrder,
                fp.callsign(),
                blankToNull(ac.procedureId()),
                fp.aircraftType(),
                fp.departureAirport(),
                fp.arrivalAirport(),
                () -> {
                    ResponseEntity<Map<String, Object>> error = spawnAircraftNow(ac, result);
                    if (error != null) {
                        throw new IllegalStateException(String.valueOf(error.getBody()));
                    }
                });
    }

    private ResponseEntity<Map<String, Object>> spawnAircraftNow(
            SpawnWithFlightPlanDto ac, ProcedureSpawnSupport.ResolveResult result) {
        CommercialAircraft aircraft = createAircraftFromSpawn(ac.flightPlan(), ac.initialPosition());
        if (result.kind() == ProcedureSpawnSupport.ResolveKind.OK) {
            procedureSpawnSupport.apply((AircraftBase) aircraft, result.mapped());
        } else {
            FlightPlan fp = flightPlanConverter.toDomain(ac.flightPlan());
            aircraft.setFlightPlan(fp);
        }
        ResponseEntity<Map<String, Object>> appliedDepart = applyDepartSeed((AircraftBase) aircraft, ac, result);
        if (appliedDepart != null) {
            return appliedDepart;
        }
        scenarioService.spawnAircraft(aircraft);
        return null;
    }

    private static boolean isImmediate(Integer spawnTime) {
        return spawnTime == null || spawnTime == 0;
    }

    private static String blankToNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value;
    }

    private ResponseEntity<Map<String, Object>> validateAtisSeeds(List<ScenarioAtisSeedDto> seeds) {
        if (seeds == null || seeds.isEmpty()) {
            return null;
        }
        for (ScenarioAtisSeedDto seed : seeds) {
            String runway = seed.runwayInUse() == null
                    ? ""
                    : seed.runwayInUse().trim().toUpperCase(Locale.ROOT);
            var parsed = AirportIcao.parse(seed.icao());
            if (parsed.isEmpty()
                    || airportCatalog.find(parsed.get()).filter(a -> !a.runways().isEmpty()).isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", "Unknown airport: " + seed.icao()));
            }
            AirportIcao icao = parsed.get();
            if (runwayCatalog.findRunway(icao, runway).isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Unknown runway: " + runway + " at " + icao.value()));
            }
        }
        return null;
    }

    private void applyAtisSeeds(List<ScenarioAtisSeedDto> seeds) {
        if (seeds == null || seeds.isEmpty()) {
            return;
        }
        for (ScenarioAtisSeedDto seed : seeds) {
            AirportIcao.parse(seed.icao()).ifPresent(code ->
                    atisService.updateAtis(code, seed.runwayInUse(), null));
        }
    }

    private ResponseEntity<Map<String, Object>> validateDepartSeeds(List<SpawnWithFlightPlanDto> aircraft) {
        for (SpawnWithFlightPlanDto ac : aircraft) {
            ScenarioDepartDto depart = ac.depart();
            if (depart == null) {
                continue;
            }
            var runway = AirportIcao.parse(depart.airportIcao())
                    .flatMap(code -> runwayCatalog.findRunway(code, depart.runwayDesignator()));
            if (runway.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Runway not found: "
                                        + depart.airportIcao()
                                        + " "
                                        + depart.runwayDesignator()));
            }
            var endpoints = runwayCatalog.resolveDepartureEndpoints(runway.get());
            if (endpoints.isEmpty()) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Runway not found: "
                                        + depart.airportIcao()
                                        + " "
                                        + depart.runwayDesignator()));
            }
            double startAltitudeFt = InitialClimbGeometry.startAltitudeFt(endpoints.get().startElevationFt());
            if (!InitialClimbGeometry.climbAltitudeValid(depart.climbAltitudeFt(), startAltitudeFt)) {
                return ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "Departure climb altitude must be at least 500 ft above the start altitude"));
            }
        }
        return null;
    }

    /**
     * Applies optional scenario {@code depart} via the same catalog DEPART placement as
     * {@code POST /api/aircraft/{callsign}/depart}, then arms SID VA handback when mapped.
     */
    private ResponseEntity<Map<String, Object>> applyDepartSeed(
            AircraftBase aircraft,
            SpawnWithFlightPlanDto ac,
            ProcedureSpawnSupport.ResolveResult result) {
        ScenarioDepartDto depart = ac.depart();
        if (depart == null) {
            return null;
        }
        var runway = AirportIcao.parse(depart.airportIcao())
                .flatMap(code -> runwayCatalog.findRunway(code, depart.runwayDesignator()))
                .orElseThrow();
        var dep = runwayCatalog.resolveDepartureEndpoints(runway).orElseThrow();
        try {
            aircraft.beginInitialClimb(
                    dep.startLatitude(),
                    dep.startLongitude(),
                    dep.startElevationFt(),
                    dep.runwayHeadingDeg(),
                    dep.derElevationFt(),
                    depart.initialHeadingDeg(),
                    depart.climbAltitudeFt());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "message", ex.getMessage()));
        }
        if (result.kind() == ProcedureSpawnSupport.ResolveKind.OK
                && result.mapped() != null
                && result.mapped().vaConstraint() != null) {
            aircraft.armSidHandbackAfterInitialClimb(result.mapped().vaConstraint());
        }
        return null;
    }

    private CommercialAircraft createAircraftFromSpawn(FlightPlanDto fpDto, InitialPositionDto pos) {
        // null defaults to RJTT/RJAA; blank/empty stay empty (main parity).
        String depRaw = fpDto.departureAirport() != null
                ? fpDto.departureAirport()
                : DefaultAirports.DEPARTURE.value();
        String arrRaw = fpDto.arrivalAirport() != null
                ? fpDto.arrivalAirport()
                : DefaultAirports.ARRIVAL.value();
        var dep = AirportCodeParsing.requireIcaoOrEmpty(depRaw, "departureAirport");
        var arr = AirportCodeParsing.requireIcaoOrEmpty(arrRaw, "arrivalAirport");
        String originIata = dep.flatMap(airportCatalog::find)
                .flatMap(Airport::iata)
                .map(Object::toString)
                .orElse("");
        String destIata = arr.flatMap(airportCatalog::find)
                .flatMap(Airport::iata)
                .map(Object::toString)
                .orElse("");
        return AircraftFactory.createCommercialAircraft(
                new CreateAircraftDto(
                        fpDto.callsign(),
                        pos.latitude(),
                        pos.longitude(),
                        pos.altitude(),
                        pos.groundSpeed(),
                        pos.verticalSpeed(),
                        pos.heading(),
                        fpDto.aircraftType() != null ? fpDto.aircraftType() : "B738",
                        originIata,
                        dep.map(AirportIcao::value).orElse(""),
                        destIata,
                        arr.map(AirportIcao::value).orElse(""),
                        DEFAULT_SIMULATION_ETA.toString()));
    }
}
