package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler.TemplateSlot;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStartRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStatusDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SpawnWithFlightPlanDto;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/scenario/auto-spawn")
public class AutoSpawnController {

    private final AutoSpawnScheduler autoSpawnScheduler;
    private final SessionRecorder sessionRecorder;
    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final ProcedureSpawnSupport procedureSpawnSupport;
    private final ScenarioAircraftSpawnSupport spawnSupport;

    public AutoSpawnController(
            AutoSpawnScheduler autoSpawnScheduler,
            SessionRecorder sessionRecorder,
            FlightPlanFromDtoConverter flightPlanConverter,
            ProcedureSpawnSupport procedureSpawnSupport,
            ScenarioAircraftSpawnSupport spawnSupport) {
        this.autoSpawnScheduler = autoSpawnScheduler;
        this.sessionRecorder = sessionRecorder;
        this.flightPlanConverter = flightPlanConverter;
        this.procedureSpawnSupport = procedureSpawnSupport;
        this.spawnSupport = spawnSupport;
    }

    @GetMapping(produces = "application/json")
    public AutoSpawnStatusDto status() {
        long simTimeSeconds = sessionRecorder.currentSimTimeSeconds();
        AutoSpawnScheduler.StatusSnapshot snap = autoSpawnScheduler.snapshot();
        return new AutoSpawnStatusDto(
                snap.enabled(),
                snap.intervalSeconds(),
                snap.maxAircraft(),
                snap.templateCount(),
                snap.spawnedCount(),
                snap.skippedCount(),
                snap.nextSpawnSimTimeSeconds(),
                simTimeSeconds,
                snap.seed());
    }

    @PostMapping(path = "/start", consumes = "application/json", produces = "application/json")
    public ResponseEntity<?> start(@Valid @RequestBody AutoSpawnStartRequestDto request) {
        List<SpawnWithFlightPlanDto> templates = request.templates();
        for (SpawnWithFlightPlanDto ac : templates) {
            if (ac.initialPosition() == null) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", "initialPosition is required for every template"));
            }
        }

        for (SpawnWithFlightPlanDto ac : templates) {
            if (ac.procedureId() == null || ac.procedureId().isBlank()) {
                try {
                    flightPlanConverter.toDomain(ac.flightPlan());
                } catch (IllegalArgumentException e) {
                    return ResponseEntity.badRequest()
                            .body(Map.of("success", false, "message", e.getMessage()));
                }
            }
        }

        ProcedureSpawnSupport.ResolveResult[] resolved = new ProcedureSpawnSupport.ResolveResult[templates.size()];
        for (int i = 0; i < templates.size(); i++) {
            SpawnWithFlightPlanDto ac = templates.get(i);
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

        ResponseEntity<Map<String, Object>> departError = spawnSupport.validateDepartSeeds(templates);
        if (departError != null) {
            return departError;
        }

        List<TemplateSlot> slots = new ArrayList<>(templates.size());
        for (int i = 0; i < templates.size(); i++) {
            SpawnWithFlightPlanDto template = templates.get(i);
            ProcedureSpawnSupport.ResolveResult result = resolved[i];
            slots.add(new TemplateSlot(template.flightPlan().callsign(), callsign -> {
                SpawnWithFlightPlanDto withCs = ScenarioAircraftSpawnSupport.withCallsign(template, callsign);
                ResponseEntity<Map<String, Object>> error = spawnSupport.spawnAircraftNow(withCs, result);
                if (error != null) {
                    throw new IllegalStateException(String.valueOf(error.getBody()));
                }
            }));
        }

        long simTime = sessionRecorder.currentSimTimeSeconds();
        autoSpawnScheduler.start(
                request.intervalSeconds(),
                request.maxAircraft(),
                slots,
                request.seed(),
                simTime);
        return ResponseEntity.ok(status());
    }

    @PostMapping(path = "/stop", produces = "application/json")
    public AutoSpawnStatusDto stop() {
        autoSpawnScheduler.stop();
        return status();
    }
}
