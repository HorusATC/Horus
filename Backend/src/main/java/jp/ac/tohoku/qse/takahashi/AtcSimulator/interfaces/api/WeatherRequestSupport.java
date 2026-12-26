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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ScenarioWeatherBlockDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.WeatherCellDto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;

@Component
public class WeatherRequestSupport {

    private static final String VALIDATION_ERROR_TYPE = "urn:problem-type:atc-simulator:validation-error";
    private static final int MAX_CELLS = 20;

    private final Validator validator;

    public WeatherRequestSupport(Validator validator) {
        this.validator = validator;
    }

    public record PrepareOutcome(ResponseEntity<Map<String, Object>> error, List<WeatherCell> cells) {
        static PrepareOutcome fail(ResponseEntity<Map<String, Object>> error) {
            return new PrepareOutcome(error, List.of());
        }

        static PrepareOutcome ok(List<WeatherCell> cells) {
            return new PrepareOutcome(null, cells);
        }

        boolean failed() {
            return error != null;
        }
    }

    public PrepareOutcome prepare(ScenarioWeatherBlockDto weather, String instance) {
        ResponseEntity<Map<String, Object>> blockConstraint =
                constraintViolations(weather, "weather.", instance);
        if (blockConstraint != null) {
            return PrepareOutcome.fail(blockConstraint);
        }

        List<WeatherCellDto> cellDtos = weather.cells();
        if (cellDtos.size() > MAX_CELLS) {
            return PrepareOutcome.fail(ResponseEntity.badRequest()
                    .body(Map.of(
                            "success",
                            false,
                            "message",
                            "weather.cells must contain at most " + MAX_CELLS + " elements")));
        }

        Map<String, Object> validationErrors = new HashMap<>();
        for (int i = 0; i < cellDtos.size(); i++) {
            WeatherCellDto cell = cellDtos.get(i);
            Set<ConstraintViolation<WeatherCellDto>> violations = validator.validate(cell);
            String prefix = "weather.cells[" + i + "].";
            for (ConstraintViolation<WeatherCellDto> violation : violations) {
                validationErrors.put(prefix + violation.getPropertyPath(), violation.getMessage());
            }
        }
        if (!validationErrors.isEmpty()) {
            return PrepareOutcome.fail(validationErrorBody(validationErrors, instance));
        }

        for (int i = 0; i < cellDtos.size(); i++) {
            WeatherCellDto cell = cellDtos.get(i);
            Integer base = cell.baseAltitudeFt();
            Integer top = cell.topAltitudeFt();
            if (base != null && top != null && base > top) {
                return PrepareOutcome.fail(ResponseEntity.badRequest()
                        .body(Map.of(
                                "success",
                                false,
                                "message",
                                "weather.cells["
                                        + i
                                        + "]: baseAltitudeFt must be less than or equal to topAltitudeFt")));
            }
        }

        List<WeatherCell> cells = new ArrayList<>(cellDtos.size());
        for (WeatherCellDto cell : cellDtos) {
            cells.add(new WeatherCell(
                    cell.latitude(),
                    cell.longitude(),
                    cell.radiusNm(),
                    cell.intensity(),
                    cell.baseAltitudeFt(),
                    cell.topAltitudeFt()));
        }
        return PrepareOutcome.ok(List.copyOf(cells));
    }

    public ResponseEntity<Map<String, Object>> constraintViolations(
            ScenarioWeatherBlockDto request, String fieldPrefix, String instance) {
        Set<ConstraintViolation<ScenarioWeatherBlockDto>> violations = validator.validate(request);
        if (violations.isEmpty()) {
            return null;
        }
        Map<String, Object> validationErrors = new HashMap<>();
        for (ConstraintViolation<ScenarioWeatherBlockDto> violation : violations) {
            validationErrors.put(fieldPrefix + violation.getPropertyPath(), violation.getMessage());
        }
        return validationErrorBody(validationErrors, instance);
    }

    private static ResponseEntity<Map<String, Object>> validationErrorBody(
            Map<String, Object> validationErrors, String instance) {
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
}
