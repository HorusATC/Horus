package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler.TemplateSlot;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.FlightPlanFromDtoConverter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureSpawnSupport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AutoSpawnStartRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SpawnWithFlightPlanDto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

@Component
public class AutoSpawnRequestSupport {

    private static final String VALIDATION_ERROR_TYPE = "urn:problem-type:atc-simulator:validation-error";

    private final FlightPlanFromDtoConverter flightPlanConverter;
    private final ProcedureSpawnSupport procedureSpawnSupport;
    private final ScenarioAircraftSpawnSupport spawnSupport;
    private final Validator validator;

    public AutoSpawnRequestSupport(
            FlightPlanFromDtoConverter flightPlanConverter,
            ProcedureSpawnSupport procedureSpawnSupport,
            ScenarioAircraftSpawnSupport spawnSupport,
            Validator validator) {
        this.flightPlanConverter = flightPlanConverter;
        this.procedureSpawnSupport = procedureSpawnSupport;
        this.spawnSupport = spawnSupport;
        this.validator = validator;
    }

    public record PrepareOutcome(ResponseEntity<Map<String, Object>> error, List<TemplateSlot> slots) {
        static PrepareOutcome fail(ResponseEntity<Map<String, Object>> error) {
            return new PrepareOutcome(error, List.of());
        }

        static PrepareOutcome ok(List<TemplateSlot> slots) {
            return new PrepareOutcome(null, slots);
        }

        boolean failed() {
            return error != null;
        }
    }

    public ResponseEntity<Map<String, Object>> constraintViolations(
            AutoSpawnStartRequestDto request, String fieldPrefix, String instance) {
        Set<ConstraintViolation<AutoSpawnStartRequestDto>> violations = validator.validate(request);
        if (violations.isEmpty()) {
            return null;
        }
        Map<String, Object> validationErrors = new HashMap<>();
        for (ConstraintViolation<AutoSpawnStartRequestDto> violation : violations) {
            validationErrors.put(fieldPrefix + violation.getPropertyPath(), violation.getMessage());
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("type", VALIDATION_ERROR_TYPE);
        body.put("title", "Validation Failed");
        body.put("status", HttpStatus.BAD_REQUEST.value());
        body.put("detail", "入力データの検証に失敗しました");
        body.put("instance", instance);
        body.put("errorCode", "VALIDATION_ERROR");
        body.put("errors", validationErrors);
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(body);
    }

    public PrepareOutcome prepare(AutoSpawnStartRequestDto request) {
        List<SpawnWithFlightPlanDto> templates = request.templates();
        List<Integer> templateWeights = request.templateWeights();
        if (templateWeights != null && templateWeights.size() != templates.size()) {
            return PrepareOutcome.fail(ResponseEntity.badRequest()
                    .body(Map.of(
                            "success",
                            false,
                            "message",
                            "templateWeights length must match templates length")));
        }

        for (SpawnWithFlightPlanDto ac : templates) {
            if (ac.initialPosition() == null) {
                return PrepareOutcome.fail(ResponseEntity.badRequest()
                        .body(Map.of(
                                "success", false, "message", "initialPosition is required for every template")));
            }
        }

        for (SpawnWithFlightPlanDto ac : templates) {
            if (ac.procedureId() == null || ac.procedureId().isBlank()) {
                try {
                    flightPlanConverter.toDomain(ac.flightPlan());
                } catch (IllegalArgumentException e) {
                    return PrepareOutcome.fail(ResponseEntity.badRequest()
                            .body(Map.of("success", false, "message", e.getMessage())));
                }
            }
        }

        ProcedureSpawnSupport.ResolveResult[] resolved = new ProcedureSpawnSupport.ResolveResult[templates.size()];
        for (int i = 0; i < templates.size(); i++) {
            SpawnWithFlightPlanDto ac = templates.get(i);
            ProcedureSpawnSupport.ResolveResult result = procedureSpawnSupport.resolve(ac);
            if (result.kind() == ProcedureSpawnSupport.ResolveKind.NOT_FOUND) {
                return PrepareOutcome.fail(ResponseEntity.notFound().build());
            }
            if (result.kind() == ProcedureSpawnSupport.ResolveKind.BAD_REQUEST) {
                return PrepareOutcome.fail(ResponseEntity.badRequest()
                        .body(Map.of("success", false, "message", result.message())));
            }
            resolved[i] = result;
        }

        ResponseEntity<Map<String, Object>> departError = spawnSupport.validateDepartSeeds(templates);
        if (departError != null) {
            return PrepareOutcome.fail(departError);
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
        return PrepareOutcome.ok(slots);
    }
}
