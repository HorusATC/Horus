package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWindProfileStore;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioWeatherLoadIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ScenarioSpawnScheduler scenarioSpawnScheduler;

    @Autowired
    private AutoSpawnScheduler autoSpawnScheduler;

    @Autowired
    private ScenarioWeatherStore scenarioWeatherStore;

    @Autowired
    private ScenarioWindProfileStore scenarioWindProfileStore;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @BeforeEach
    void setUp() {
        simulationState.pause();
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        scenarioWeatherStore.replaceAll(List.of());
        scenarioWindProfileStore.replaceAll(List.of());
    }

    @AfterEach
    void tearDown() {
        simulationState.pause();
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        scenarioWeatherStore.replaceAll(List.of());
        scenarioWindProfileStore.replaceAll(List.of());
    }

    @Test
    @DisplayName("GET weather with no cells returns empty shape")
    void getWeatherEmpty() {
        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("cellCount", 0);
        assertThat(response.getBody().get("cells")).isEqualTo(List.of());
    }

    @Test
    @DisplayName("load without weather clears cells")
    void loadWithoutWeatherClearsCells() {
        seedWeatherCells();
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "no-weather", "aircraft", List.of(aircraft("BASE0", 34.0, 138.0))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
        assertThat(snapshotWeather().get("cells")).isEqualTo(List.of());
    }

    @Test
    @DisplayName("load with null weather clears cells")
    void loadWithNullWeatherClearsCells() {
        seedWeatherCells();
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "null-weather");
        body.put("aircraft", List.of(aircraft("BASE0", 34.0, 138.0)));
        body.put("weather", null);
        ResponseEntity<Map> load = restTemplate.postForEntity(baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
    }

    @Test
    @DisplayName("valid weather block stores cells in scenario order; GET omits null altitudes")
    void validWeatherStoredAndGetShape() {
        Map<String, Object> withAltitudes = cell(35.5, 139.8, 10.0, "MODERATE", 1000, 20000);
        Map<String, Object> withoutAltitudes = cell(34.0, 138.0, 5.0, "LIGHT", null, null);
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("with-cells", aircraft("BASE0", 34.0, 138.0), List.of(withAltitudes, withoutAltitudes)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(simulationState.isRunning()).isFalse();

        ResponseEntity<Map> weather =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class);
        assertThat(weather.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(weather.getBody()).containsEntry("cellCount", 2);
        List<Map<String, Object>> cells = (List<Map<String, Object>>) weather.getBody().get("cells");
        assertThat(cells).hasSize(2);
        assertThat(cells.get(0)).containsEntry("latitude", 35.5);
        assertThat(cells.get(0)).containsEntry("longitude", 139.8);
        assertThat(cells.get(0)).containsEntry("radiusNm", 10.0);
        assertThat(cells.get(0)).containsEntry("intensity", "MODERATE");
        assertThat(cells.get(0)).containsEntry("baseAltitudeFt", 1000);
        assertThat(cells.get(0)).containsEntry("topAltitudeFt", 20000);
        assertThat(cells.get(1)).containsEntry("latitude", 34.0);
        assertThat(cells.get(1)).containsEntry("intensity", "LIGHT");
        assertThat(cells.get(1)).doesNotContainKey("baseAltitudeFt");
        assertThat(cells.get(1)).doesNotContainKey("topAltitudeFt");
    }

    @Test
    @DisplayName("second load replaces previous cells")
    void secondLoadReplacesCells() {
        seedWeatherCells();
        ResponseEntity<Map> second = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "replace",
                        aircraft("NEW0", 35.4, 139.4),
                        List.of(cell(36.0, 140.0, 8.0, "HEAVY", 500, 15000))),
                Map.class);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map weather = snapshotWeather();
        assertThat(weather).containsEntry("cellCount", 1);
        List<Map<String, Object>> cells = (List<Map<String, Object>>) weather.get("cells");
        assertThat(cells.get(0)).containsEntry("intensity", "HEAVY");
        assertThat(cells.get(0)).containsEntry("radiusNm", 8.0);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NEW0"))).isTrue();
    }

    @Test
    @DisplayName("pause keeps stored weather cells")
    void pauseKeepsCells() {
        seedWeatherCells();
        ResponseEntity<Void> start =
                restTemplate.postForEntity(baseUrl() + "/simulation/start", null, Void.class);
        assertThat(start.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(simulationState.isRunning()).isTrue();
        assertThat(snapshotWeather()).containsEntry("cellCount", 1);

        ResponseEntity<Void> pause =
                restTemplate.postForEntity(baseUrl() + "/simulation/pause", null, Void.class);
        assertThat(pause.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(simulationState.isRunning()).isFalse();
        assertThat(snapshotWeather()).containsEntry("cellCount", 1);
    }

    @Test
    @DisplayName("boundary radiusNm 0.5 and 200, 20 cells, altitude 0/60000, base==top are accepted")
    void acceptedBoundariesStored() {
        ResponseEntity<Map> minRadius = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "min-radius",
                        aircraft("BASE0", 34.0, 138.0),
                        List.of(cell(35.0, 139.0, 0.5, "LIGHT", null, null))),
                Map.class);
        assertThat(minRadius.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map minWeather = snapshotWeather();
        assertThat(minWeather).containsEntry("cellCount", 1);
        List<Map<String, Object>> minCells = (List<Map<String, Object>>) minWeather.get("cells");
        assertThat(((Number) minCells.get(0).get("radiusNm")).doubleValue()).isEqualTo(0.5);

        ResponseEntity<Map> maxRadius = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "max-radius",
                        aircraft("BASE1", 34.0, 138.0),
                        List.of(cell(35.0, 139.0, 200.0, "LIGHT", null, null))),
                Map.class);
        assertThat(maxRadius.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map maxWeather = snapshotWeather();
        List<Map<String, Object>> maxCells = (List<Map<String, Object>>) maxWeather.get("cells");
        assertThat(((Number) maxCells.get(0).get("radiusNm")).doubleValue()).isEqualTo(200.0);

        ResponseEntity<Map> twenty = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("twenty", aircraft("BASE2", 34.0, 138.0), manyCells(20)),
                Map.class);
        assertThat(twenty.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 20);

        ResponseEntity<Map> altitudes = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "alt-bounds",
                        aircraft("BASE3", 34.0, 138.0),
                        List.of(
                                cell(35.0, 139.0, 5.0, "MODERATE", 0, 0),
                                cell(36.0, 140.0, 5.0, "HEAVY", 60000, 60000))),
                Map.class);
        assertThat(altitudes.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map altWeather = snapshotWeather();
        assertThat(altWeather).containsEntry("cellCount", 2);
        List<Map<String, Object>> altCells = (List<Map<String, Object>>) altWeather.get("cells");
        assertThat(altCells.get(0)).containsEntry("baseAltitudeFt", 0);
        assertThat(altCells.get(0)).containsEntry("topAltitudeFt", 0);
        assertThat(altCells.get(1)).containsEntry("baseAltitudeFt", 60000);
        assertThat(altCells.get(1)).containsEntry("topAltitudeFt", 60000);
    }

    @Test
    @DisplayName("radiusNm 0.49 and 200.01 are rejected as VALIDATION_ERROR")
    void rejectedRadiusJustOutsideBounds() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        assertRejectedConstraint(
                List.of(cell(35.0, 139.0, 0.49, "LIGHT", null, null)),
                "weather.cells[0].radiusNm",
                beforeWeather);
        assertRejectedConstraint(
                List.of(cell(35.0, 139.0, 200.01, "LIGHT", null, null)),
                "weather.cells[0].radiusNm",
                beforeWeather);
    }

    @Test
    @DisplayName("baseAltitudeFt or topAltitudeFt -1 and 60001 are rejected as VALIDATION_ERROR")
    void rejectedAltitudeJustOutsideBounds() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        assertRejectedConstraint(
                List.of(cell(35.0, 139.0, 5.0, "LIGHT", -1, 1000)),
                "weather.cells[0].baseAltitudeFt",
                beforeWeather);
        assertRejectedConstraint(
                List.of(cell(35.0, 139.0, 5.0, "LIGHT", 0, 60001)),
                "weather.cells[0].topAltitudeFt",
                beforeWeather);
    }

    @Test
    @DisplayName("nested weather bean-validation error shape matches VALIDATION_ERROR")
    void nestedBlockBeanValidationErrorShape() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Set<String> beforeCallsigns = liveCallsigns();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "bad-radius",
                        aircraft("OTHER", 34.1, 138.1),
                        List.of(cell(35.0, 139.0, 0.4, "LIGHT", null, null))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("title", "Validation Failed");
        assertThat(response.getBody()).containsEntry("status", 400);
        assertThat(response.getBody()).containsEntry("detail", "入力データの検証に失敗しました");
        assertThat(response.getBody().get("type")).isEqualTo("urn:problem-type:atc-simulator:validation-error");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("weather.cells[0].radiusNm")).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(liveCallsigns()).isEqualTo(beforeCallsigns);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    @Test
    @DisplayName("more than 20 cells returns success false without VALIDATION_ERROR")
    void moreThanTwentyCellsBusinessError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Set<String> beforeCallsigns = liveCallsigns();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("too-many", aircraft("OTHER", 34.1, 138.1), manyCells(21)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells must contain at most 20 elements");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(liveCallsigns()).isEqualTo(beforeCallsigns);
    }

    @Test
    @DisplayName("baseAltitudeFt greater than topAltitudeFt returns success false")
    void baseAboveTopBusinessError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "base-top",
                        aircraft("OTHER", 34.1, 138.1),
                        List.of(cell(35.0, 139.0, 5.0, "LIGHT", 10000, 5000))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: baseAltitudeFt must be less than or equal to topAltitudeFt");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("existing load rule violation wins over bad weather block")
    void existingRuleTakesPriorityOverBadWeather() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "priority",
                        List.of(),
                        List.of(cell(35.0, 139.0, 0.4, "LIGHT", null, null))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("aircraft array is required and must not be empty");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP0"))).isTrue();
    }

    @Test
    @DisplayName("weather type mismatch returns JSON_PARSE_ERROR")
    void typeMismatchReturnsJsonParseError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();

        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "type-mismatch");
        body.put("aircraft", List.of(aircraft("KEEP1", 34.0, 138.0)));
        body.put("weather", "not-an-object");
        ResponseEntity<Map> response = restTemplate.postForEntity(baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "JSON_PARSE_ERROR");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP0"))).isTrue();
    }

    @Test
    @DisplayName("failed load keeps previous weather cells")
    void failedLoadKeepsPreviousCells() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Set<String> beforeCallsigns = liveCallsigns();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "fail",
                        aircraft("OTHER", 34.1, 138.1),
                        List.of(cell(35.0, 139.0, 250.0, "EXTREME", null, null))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(liveCallsigns()).isEqualTo(beforeCallsigns);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    @Test
    @DisplayName("empty weather.cells clears stored cells")
    void emptyCellsClearsWeather() {
        seedWeatherCells();
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("empty-cells", aircraft("BASE1", 34.0, 138.0), List.of()),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
        assertThat(snapshotWeather().get("cells")).isEqualTo(List.of());
    }

    @Test
    @DisplayName("valid drift fields round-trip on load and GET omits null drift keys")
    void validDriftFieldsRoundTripAndOmittedStayOmitted() {
        Map<String, Object> drifting = cell(35.5, 139.8, 10.0, "MODERATE", 1000, 20000);
        drifting.put("driftSpeedKt", 45.0);
        drifting.put("driftHeadingDeg", 270.0);
        Map<String, Object> stationary = cell(34.0, 138.0, 5.0, "LIGHT", null, null);
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("drift-load", aircraft("DRIFT0", 34.0, 138.0), List.of(drifting, stationary)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> weather =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class);
        assertThat(weather.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> cells = (List<Map<String, Object>>) weather.getBody().get("cells");
        assertThat(cells.get(0)).containsEntry("driftSpeedKt", 45.0);
        assertThat(cells.get(0)).containsEntry("driftHeadingDeg", 270.0);
        assertThat(cells.get(1)).doesNotContainKey("driftSpeedKt");
        assertThat(cells.get(1)).doesNotContainKey("driftHeadingDeg");
    }

    @Test
    @DisplayName("driftSpeedKt out of range returns VALIDATION_ERROR")
    void driftSpeedOutOfRangeValidationError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", 150.1);
        bad.put("driftHeadingDeg", 90.0);
        assertRejectedConstraint(List.of(bad), "weather.cells[0].driftSpeedKt", beforeWeather);
    }

    @Test
    @DisplayName("driftHeadingDeg out of range returns VALIDATION_ERROR")
    void driftHeadingOutOfRangeValidationError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", 10.0);
        bad.put("driftHeadingDeg", 360.1);
        assertRejectedConstraint(List.of(bad), "weather.cells[0].driftHeadingDeg", beforeWeather);
    }

    @Test
    @DisplayName("driftSpeedKt greater than 0 without driftHeadingDeg returns success false")
    void driftSpeedWithoutHeadingBusinessError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", 12.0);
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("drift-no-hdg", aircraft("OTHER", 34.1, 138.1), List.of(bad)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: driftHeadingDeg is required when driftSpeedKt is greater than 0");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("driftHeadingDeg without driftSpeedKt returns success false")
    void driftHeadingWithoutSpeedBusinessError() {
        seedWeatherCells();
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftHeadingDeg", 180.0);
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("drift-no-spd", aircraft("OTHER", 34.1, 138.1), List.of(bad)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: driftSpeedKt is required when driftHeadingDeg is set");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("driftSpeedKt zero with heading is accepted as stationary metadata")
    void zeroDriftSpeedWithHeadingAccepted() {
        Map<String, Object> zero = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        zero.put("driftSpeedKt", 0.0);
        zero.put("driftHeadingDeg", 45.0);
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("zero-drift", aircraft("ZERO0", 34.0, 138.0), List.of(zero)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> cells = (List<Map<String, Object>>) snapshotWeather().get("cells");
        assertThat(cells.get(0)).containsEntry("driftSpeedKt", 0.0);
        assertThat(cells.get(0)).containsEntry("driftHeadingDeg", 45.0);
    }

    private void assertRejectedConstraint(
            List<Map<String, Object>> cells, String errorKey, Map beforeWeather) {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("boundary-reject", aircraft("OTHER", 34.1, 138.1), cells),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey(errorKey)).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    private void seedWeatherCells() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "seed",
                        aircraft("KEEP0", 34.0, 138.0),
                        List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 1);
    }

    private Map snapshotWeather() {
        return restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class).getBody();
    }

    private Set<String> liveCallsigns() {
        return aircraftRepository.findAll().stream()
                .map(Aircraft::getCallsign)
                .map(Callsign::toString)
                .collect(Collectors.toCollection(HashSet::new));
    }

    private static Map<String, Object> loadWithWeather(
            String name, Map<String, Object> aircraft, List<Map<String, Object>> cells) {
        return loadWithWeather(name, List.of(aircraft), cells);
    }

    private static Map<String, Object> loadWithWeather(
            String name, List<Map<String, Object>> aircraft, List<Map<String, Object>> cells) {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", aircraft);
        body.put("weather", Map.of("cells", cells));
        return body;
    }

    private static List<Map<String, Object>> manyCells(int count) {
        List<Map<String, Object>> cells = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            cells.add(cell(35.0 + i * 0.01, 139.0, 5.0, "LIGHT", null, null));
        }
        return cells;
    }

    private static Map<String, Object> cell(
            double lat, double lon, double radiusNm, String intensity, Integer base, Integer top) {
        Map<String, Object> cell = new HashMap<>();
        cell.put("latitude", lat);
        cell.put("longitude", lon);
        cell.put("radiusNm", radiusNm);
        cell.put("intensity", intensity);
        if (base != null) {
            cell.put("baseAltitudeFt", base);
        }
        if (top != null) {
            cell.put("topAltitudeFt", top);
        }
        return cell;
    }

    private static Map<String, Object> aircraft(String callsign, double lat, double lon) {
        Map<String, Object> ac = new HashMap<>();
        ac.put(
                "flightPlan",
                Map.of(
                        "callsign",
                        callsign,
                        "aircraftType",
                        "B738",
                        "departureAirport",
                        "RJTT",
                        "arrivalAirport",
                        "RJAA",
                        "cruiseAltitude",
                        10000,
                        "cruiseSpeed",
                        300,
                        "route",
                        List.of()));
        ac.put(
                "initialPosition",
                Map.of(
                        "latitude",
                        lat,
                        "longitude",
                        lon,
                        "altitude",
                        10000,
                        "heading",
                        90,
                        "groundSpeed",
                        300,
                        "verticalSpeed",
                        0));
        return ac;
    }
}
