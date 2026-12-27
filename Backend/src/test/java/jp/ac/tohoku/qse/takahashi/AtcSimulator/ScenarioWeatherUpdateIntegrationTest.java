package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.OperatorInput;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionEvent;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWindProfileStore;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioWeatherUpdateIntegrationTest {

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

    @Autowired
    private SessionRecorder sessionRecorder;

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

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
    @DisplayName("PUT replaces cells and GET reflects the new set")
    void putReplacesCellsAndGetReflects() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells",
                        List.of(
                                cell(36.0, 140.0, 8.0, "MODERATE", 500, 15000),
                                cell(34.0, 138.0, 5.0, "LIGHT", null, null)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody()).containsEntry("cellCount", 2);
        List<Map<String, Object>> putCells = (List<Map<String, Object>>) updated.getBody().get("cells");
        assertThat(putCells).hasSize(2);
        assertThat(putCells.get(0)).containsEntry("intensity", "MODERATE");
        assertThat(putCells.get(0)).containsEntry("radiusNm", 8.0);
        assertThat(putCells.get(1)).containsEntry("intensity", "LIGHT");
        assertThat(putCells.get(1)).doesNotContainKey("baseAltitudeFt");

        ResponseEntity<Map> weather =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class);
        assertThat(weather.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(weather.getBody()).containsEntry("cellCount", 2);
        List<Map<String, Object>> getCells = (List<Map<String, Object>>) weather.getBody().get("cells");
        assertThat(getCells.get(0)).containsEntry("latitude", 36.0);
        assertThat(getCells.get(1)).containsEntry("longitude", 138.0);
    }

    @Test
    @DisplayName("PUT with empty cells clears stored cells")
    void putEmptyCellsClears() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> cleared = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of())),
                Map.class);
        assertThat(cleared.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cleared.getBody()).containsEntry("cellCount", 0);
        assertThat(cleared.getBody().get("cells")).isEqualTo(List.of());
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
    }

    @Test
    @DisplayName("missing cells returns VALIDATION_ERROR with instance uri=/api/scenario/weather")
    void missingCellsValidationError() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of()),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("instance", "uri=/api/scenario/weather");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("weather.cells")).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("more than 20 cells returns load-format business error with weather.cells message")
    void moreThanTwentyCellsRejected() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", manyCells(21))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells must contain at most 20 elements");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("baseAltitudeFt greater than topAltitudeFt returns load-format business error")
    void baseAboveTopRejected() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells", List.of(cell(35.0, 139.0, 5.0, "LIGHT", 10000, 5000)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: baseAltitudeFt must be less than or equal to topAltitudeFt");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("bad radiusNm returns VALIDATION_ERROR keyed like load with weather instance")
    void badRadiusValidationError() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells", List.of(cell(35.0, 139.0, 0.49, "LIGHT", null, null)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("instance", "uri=/api/scenario/weather");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("weather.cells[0].radiusNm")).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("PUT leaves windProfile unchanged and ignores extra windProfile key")
    void windProfileUnchangedAndExtraKeyIgnored() {
        List<Map<String, Object>> profile = List.of(level(0, 90, 10), level(10000, 270, 40));
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "with-profile",
                        aircraft("WIND0", 34.0, 138.0),
                        List.of(cell(35.0, 139.0, 5.0, "LIGHT", null, null)),
                        profile),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map beforeWeather = snapshotWeather();
        assertThat(beforeWeather).containsKey("windProfile");
        List<Map<String, Object>> beforeProfile =
                (List<Map<String, Object>>) beforeWeather.get("windProfile");

        Map<String, Object> putBody = new HashMap<>();
        putBody.put("cells", List.of(cell(36.0, 140.0, 8.0, "HEAVY", 1000, 20000)));
        putBody.put("windProfile", List.of(level(5000, 180, 99)));

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather", put, new HttpEntity<>(putBody), Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody()).containsEntry("cellCount", 1);
        List<Map<String, Object>> afterProfile =
                (List<Map<String, Object>>) updated.getBody().get("windProfile");
        assertThat(afterProfile).isEqualTo(beforeProfile);
        assertThat(scenarioWindProfileStore.currentLevels()).hasSize(2);
        assertThat(snapshotWeather().get("windProfile")).isEqualTo(beforeProfile);
    }

    @Test
    @DisplayName("subsequent scenario load resets cells after PUT")
    void subsequentLoadResetsCells() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells", List.of(cell(36.0, 140.0, 8.0, "MODERATE", 500, 15000)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 1);

        ResponseEntity<Map> reload = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "reset-weather", "aircraft", List.of(aircraft("RST0", 34.0, 138.0))),
                Map.class);
        assertThat(reload.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
        assertThat(snapshotWeather().get("cells")).isEqualTo(List.of());
    }

    @Test
    @DisplayName("next tick after PUT records WEATHER_ALERT_CHANGE for newly covered aircraft")
    void nextTickAfterPutRecordsWeatherAlertChange() throws Exception {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName",
                        "put-alert",
                        "aircraft",
                        List.of(aircraftAt("JAL512", 34.4, 138.54, 31000))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<String, Object> heavyCell = cell(34.42, 138.52, 28.0, "HEAVY", 20000, 40000);
        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(heavyCell))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        sessionRecorder.recordTick();

        ResponseEntity<String> events = restTemplate.getForEntity(
                baseUrl() + "/api/session/events.jsonl", String.class);
        assertThat(events.getStatusCode()).isEqualTo(HttpStatus.OK);
        String eventsBody = events.getBody();
        assertThat(eventsBody).isNotNull();

        JsonNode weatherOnset = null;
        for (String line : eventsBody.trim().split("\n")) {
            JsonNode node = objectMapper.readTree(line);
            if ("WEATHER_ALERT_CHANGE".equals(node.path("kind").asText())
                    && "JAL512".equals(node.path("callsign").asText())) {
                weatherOnset = node;
                break;
            }
        }
        assertThat(weatherOnset).isNotNull();
        assertThat(weatherOnset.get("toIntensity").asText()).isEqualTo("HEAVY");
        assertThat(weatherOnset.get("toTrigger").asText()).isEqualTo("INSIDE");
    }

    @Test
    @DisplayName("PUT with drift fields round-trips; omitted drift keys stay omitted")
    void putDriftFieldsRoundTrip() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));

        Map<String, Object> drifting = cell(36.0, 140.0, 8.0, "MODERATE", 500, 15000);
        drifting.put("driftSpeedKt", 30.0);
        drifting.put("driftHeadingDeg", 45.0);
        Map<String, Object> stationary = cell(34.0, 138.0, 5.0, "LIGHT", null, null);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(drifting, stationary))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> putCells = (List<Map<String, Object>>) updated.getBody().get("cells");
        assertThat(putCells.get(0)).containsEntry("driftSpeedKt", 30.0);
        assertThat(putCells.get(0)).containsEntry("driftHeadingDeg", 45.0);
        assertThat(putCells.get(1)).doesNotContainKey("driftSpeedKt");
        assertThat(putCells.get(1)).doesNotContainKey("driftHeadingDeg");
    }

    @Test
    @DisplayName("PUT driftSpeedKt out of range returns VALIDATION_ERROR")
    void putDriftSpeedOutOfRange() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", -0.1);
        bad.put("driftHeadingDeg", 10.0);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(bad))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("weather.cells[0].driftSpeedKt")).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("PUT driftHeadingDeg out of range returns VALIDATION_ERROR like load")
    void putDriftHeadingOutOfRange() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();
        assertPutDriftHeadingRejected(360.5, beforeWeather);
        assertPutDriftHeadingRejected(-0.1, beforeWeather);
    }

    private void assertPutDriftHeadingRejected(double driftHeadingDeg, Map beforeWeather) {
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", 10.0);
        bad.put("driftHeadingDeg", driftHeadingDeg);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(bad))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("weather.cells[0].driftHeadingDeg")).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("PUT driftSpeedKt greater than 0 without heading returns success false")
    void putDriftSpeedWithoutHeading() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftSpeedKt", 20.0);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(bad))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: driftHeadingDeg is required when driftSpeedKt is greater than 0");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("PUT driftHeadingDeg without driftSpeedKt returns success false")
    void putDriftHeadingWithoutSpeed() {
        seedLoadWithCells(List.of(cell(35.0, 139.0, 12.0, "HEAVY", 2000, 18000)));
        Map beforeWeather = snapshotWeather();
        Map<String, Object> bad = cell(35.0, 139.0, 5.0, "LIGHT", null, null);
        bad.put("driftHeadingDeg", 90.0);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of("cells", List.of(bad))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("weather.cells[0]: driftSpeedKt is required when driftHeadingDeg is set");
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
    }

    @Test
    @DisplayName("PUT /api/scenario/weather is recorded as OPERATOR_INPUT")
    void putIsRecordedAsOperatorInput() {
        seedLoadWithCells(List.of());
        int before = sessionRecorder.eventsSnapshot().size();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells", List.of(cell(35.0, 139.0, 10.0, "LIGHT", null, null)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        awaitEventCountAtLeast(before + 1);
        List<SessionEvent> events = sessionRecorder.eventsSnapshot();
        OperatorInput input = null;
        for (int i = events.size() - 1; i >= 0; i--) {
            if (events.get(i) instanceof OperatorInput candidate
                    && "/api/scenario/weather".equals(candidate.pathPattern())) {
                input = candidate;
                break;
            }
        }
        assertThat(input).isNotNull();
        assertThat(input.method()).isEqualTo(HttpVerb.PUT);
        assertThat(input.status()).isEqualTo(200);
        assertThat(input.path()).isEqualTo("/api/scenario/weather");
    }

    private void seedLoadWithCells(List<Map<String, Object>> cells) {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("seed", aircraft("KEEP0", 34.0, 138.0), cells),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private Map snapshotWeather() {
        return restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class).getBody();
    }

    private void awaitEventCountAtLeast(int min) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        while (System.nanoTime() < deadline) {
            if (sessionRecorder.eventsSnapshot().size() >= min) {
                return;
            }
            Thread.onSpinWait();
        }
        throw new AssertionError(
                "timed out waiting for session events >= " + min + ", was "
                        + sessionRecorder.eventsSnapshot().size());
    }

    private static Map<String, Object> loadWithWeather(
            String name, Map<String, Object> aircraft, List<Map<String, Object>> cells) {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", List.of(aircraft));
        body.put("weather", Map.of("cells", cells));
        return body;
    }

    private static Map<String, Object> loadWithWeatherAndProfile(
            String name,
            Map<String, Object> aircraft,
            List<Map<String, Object>> cells,
            List<Map<String, Object>> windProfile) {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", List.of(aircraft));
        Map<String, Object> weather = new HashMap<>();
        weather.put("cells", cells);
        weather.put("windProfile", windProfile);
        body.put("weather", weather);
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

    private static Map<String, Object> level(int altitudeFt, int directionDeg, int speedKt) {
        return Map.of("altitudeFt", altitudeFt, "directionDeg", directionDeg, "speedKt", speedKt);
    }

    private static Map<String, Object> aircraft(String callsign, double lat, double lon) {
        return aircraftAt(callsign, lat, lon, 10000);
    }

    private static Map<String, Object> aircraftAt(
            String callsign, double lat, double lon, int altitude) {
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
                        altitude,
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
                        altitude,
                        "heading",
                        90,
                        "groundSpeed",
                        300,
                        "verticalSpeed",
                        0));
        return ac;
    }
}
