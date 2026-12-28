package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AtisService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler.TemplateSlot;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler.PendingSpawn;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WindProfileLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWindProfileStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStartRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioLoadDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWeatherBlockDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWeatherResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWeatherUpdateRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWindProfileResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWindProfileUpdateRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScheduledSpawnItemDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScheduledSpawnsResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.WeatherCellDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.WindProfileLevelDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.FlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.SpawnWithFlightPlanDto;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/scenario")
public class ScenarioController {

    private static final Logger logger = LoggerFactory.getLogger(ScenarioController.class);
    private static final int MAX_SPAWN_TIME_SECONDS = 86400;
    private static final String LOAD_INSTANCE = "uri=/api/scenario/load";
    private static final String WEATHER_INSTANCE = "uri=/api/scenario/weather";
    private static final String WIND_PROFILE_INSTANCE = "uri=/api/scenario/wind-profile";

    private final AircraftRepository aircraftRepository;
    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final AtisService atisService;
    private final ProcedureSpawnSupport procedureSpawnSupport;
    private final SessionRecorder sessionRecorder;
    private final ScenarioSpawnScheduler scenarioSpawnScheduler;
    private final AutoSpawnScheduler autoSpawnScheduler;
    private final ScenarioAircraftSpawnSupport spawnSupport;
    private final AutoSpawnRequestSupport autoSpawnRequestSupport;
    private final WeatherRequestSupport weatherRequestSupport;
    private final ScenarioWeatherStore scenarioWeatherStore;
    private final ScenarioWindProfileStore scenarioWindProfileStore;
    private final SimulationState simulationState;

    public ScenarioController(
            AircraftRepository aircraftRepository,
            FlightPlanFromDtoConverter flightPlanConverter,
            AtisService atisService,
            ProcedureSpawnSupport procedureSpawnSupport,
            SessionRecorder sessionRecorder,
            ScenarioSpawnScheduler scenarioSpawnScheduler,
            AutoSpawnScheduler autoSpawnScheduler,
            ScenarioAircraftSpawnSupport spawnSupport,
            AutoSpawnRequestSupport autoSpawnRequestSupport,
            WeatherRequestSupport weatherRequestSupport,
            ScenarioWeatherStore scenarioWeatherStore,
            ScenarioWindProfileStore scenarioWindProfileStore,
            SimulationState simulationState) {
        this.aircraftRepository = aircraftRepository;
        this.flightPlanConverter = flightPlanConverter;
        this.atisService = atisService;
        this.procedureSpawnSupport = procedureSpawnSupport;
        this.sessionRecorder = sessionRecorder;
        this.scenarioSpawnScheduler = scenarioSpawnScheduler;
        this.autoSpawnScheduler = autoSpawnScheduler;
        this.spawnSupport = spawnSupport;
        this.autoSpawnRequestSupport = autoSpawnRequestSupport;
        this.weatherRequestSupport = weatherRequestSupport;
        this.scenarioWeatherStore = scenarioWeatherStore;
        this.scenarioWindProfileStore = scenarioWindProfileStore;
        this.simulationState = simulationState;
    }

    @PostMapping(path = "/load", consumes = "application/json")
    public ResponseEntity<Map<String, Object>> loadScenario(@Valid @RequestBody ScenarioLoadDto dto) {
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

        ResponseEntity<Map<String, Object>> atisError = spawnSupport.validateAtisSeeds(dto.atis());
        if (atisError != null) {
            return atisError;
        }

        ResponseEntity<Map<String, Object>> departError = spawnSupport.validateDepartSeeds(dto.aircraft());
        if (departError != null) {
            return departError;
        }

        AutoSpawnStartRequestDto autoSpawn = dto.autoSpawn();
        Integer autoIntervalSeconds = null;
        Integer autoMaxAircraft = null;
        Integer autoSeed = null;
        List<Integer> autoTemplateWeights = null;
        List<TemplateSlot> autoSlots = null;
        if (autoSpawn != null) {
            ResponseEntity<Map<String, Object>> constraintError =
                    autoSpawnRequestSupport.constraintViolations(autoSpawn, "autoSpawn.", LOAD_INSTANCE);
            if (constraintError != null) {
                return constraintError;
            }
            AutoSpawnRequestSupport.PrepareOutcome autoSpawnPrepare = autoSpawnRequestSupport.prepare(autoSpawn);
            if (autoSpawnPrepare.failed()) {
                return autoSpawnPrepare.error();
            }
            autoIntervalSeconds = autoSpawn.intervalSeconds();
            autoMaxAircraft = autoSpawn.maxAircraft();
            autoSeed = autoSpawn.seed();
            autoTemplateWeights = autoSpawn.templateWeights();
            autoSlots = autoSpawnPrepare.slots();
        }

        ScenarioWeatherBlockDto weather = dto.weather();
        List<WeatherCell> weatherCells = List.of();
        List<WindProfileLevel> windProfileLevels = List.of();
        if (weather != null) {
            WeatherRequestSupport.PrepareOutcome weatherPrepare =
                    weatherRequestSupport.prepare(weather, LOAD_INSTANCE);
            if (weatherPrepare.failed()) {
                return weatherPrepare.error();
            }
            weatherCells = weatherPrepare.cells();
            windProfileLevels = weatherPrepare.windProfile();
        }

        simulationState.pause();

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

        AtomicInteger spawnedCount = new AtomicInteger();
        AtomicReference<ResponseEntity<Map<String, Object>>> spawnError = new AtomicReference<>();
        List<WeatherCell> cellsToStore = weatherCells;
        List<WindProfileLevel> windProfileToStore = windProfileLevels;
        try {
            scenarioSpawnScheduler.replacePendingDuringReset(scheduled, () -> {
                aircraftRepository.clear();
                atisService.resetToDefaults();
                spawnSupport.applyAtisSeeds(dto.atis());
                autoSpawnScheduler.disableAndReset();
                scenarioWeatherStore.replaceAll(cellsToStore);
                scenarioWindProfileStore.replaceAll(windProfileToStore);
                for (ImmediateSpawn immediate : immediates) {
                    ResponseEntity<Map<String, Object>> error =
                            spawnSupport.spawnAircraftNow(immediate.aircraft(), immediate.result());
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

        if (autoSlots != null) {
            autoSpawnScheduler.start(
                    autoIntervalSeconds,
                    autoMaxAircraft,
                    autoSlots,
                    autoSeed,
                    autoTemplateWeights,
                    sessionRecorder::currentSimTimeSeconds);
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

    @GetMapping(path = "/weather", produces = "application/json")
    public ScenarioWeatherResponseDto weather() {
        return buildWeatherResponse();
    }

    @PutMapping(path = "/weather", consumes = "application/json", produces = "application/json")
    public ResponseEntity<?> updateWeather(@Valid @RequestBody ScenarioWeatherUpdateRequestDto request) {
        WeatherRequestSupport.PrepareOutcome weatherPrepare = weatherRequestSupport.prepare(
                new ScenarioWeatherBlockDto(request.cells(), null), WEATHER_INSTANCE);
        if (weatherPrepare.failed()) {
            return weatherPrepare.error();
        }
        scenarioWeatherStore.replaceAll(weatherPrepare.cells());
        return ResponseEntity.ok(buildWeatherResponse());
    }

    @GetMapping(path = "/wind-profile", produces = "application/json")
    public ScenarioWindProfileResponseDto windProfile() {
        return buildWindProfileResponse();
    }

    @PutMapping(path = "/wind-profile", consumes = "application/json", produces = "application/json")
    public ResponseEntity<?> updateWindProfile(@Valid @RequestBody ScenarioWindProfileUpdateRequestDto request) {
        WeatherRequestSupport.PrepareOutcome profilePrepare =
                weatherRequestSupport.prepareWindProfileLevels(request.levels(), "levels", WIND_PROFILE_INSTANCE);
        if (profilePrepare.failed()) {
            return profilePrepare.error();
        }
        scenarioWindProfileStore.replaceAll(profilePrepare.windProfile());
        return ResponseEntity.ok(buildWindProfileResponse());
    }

    private ScenarioWeatherResponseDto buildWeatherResponse() {
        List<WeatherCell> cells = scenarioWeatherStore.currentCells();
        List<WeatherCellDto> items = new ArrayList<>(cells.size());
        for (WeatherCell cell : cells) {
            items.add(new WeatherCellDto(
                    cell.latitude(),
                    cell.longitude(),
                    cell.radiusNm(),
                    cell.intensity(),
                    cell.baseAltitudeFt(),
                    cell.topAltitudeFt(),
                    cell.driftSpeedKt(),
                    cell.driftHeadingDeg()));
        }
        List<WindProfileLevelDto> profileItems = toWindProfileLevelDtos(scenarioWindProfileStore.currentLevels());
        if (profileItems.isEmpty()) {
            profileItems = null;
        }
        return new ScenarioWeatherResponseDto(items.size(), items, profileItems);
    }

    private ScenarioWindProfileResponseDto buildWindProfileResponse() {
        return new ScenarioWindProfileResponseDto(toWindProfileLevelDtos(scenarioWindProfileStore.currentLevels()));
    }

    private static List<WindProfileLevelDto> toWindProfileLevelDtos(List<WindProfileLevel> profileLevels) {
        List<WindProfileLevelDto> profileItems = new ArrayList<>(profileLevels.size());
        for (WindProfileLevel level : profileLevels) {
            profileItems.add(new WindProfileLevelDto(
                    level.altitudeFt(), level.directionDeg(), level.speedKt()));
        }
        return profileItems;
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
                    ResponseEntity<Map<String, Object>> error = spawnSupport.spawnAircraftNow(ac, result);
                    if (error != null) {
                        throw new IllegalStateException(String.valueOf(error.getBody()));
                    }
                });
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
}
