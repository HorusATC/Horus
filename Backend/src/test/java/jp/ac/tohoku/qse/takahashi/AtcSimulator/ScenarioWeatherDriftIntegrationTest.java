package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTickScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWindProfileStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioWeatherDriftIntegrationTest {

    private static final double ANCHOR_LAT = 35.0;
    private static final double ANCHOR_LON = 139.0;
    private static final double DRIFT_SPEED_KT = 60.0;
    private static final double DRIFT_HEADING_DEG = 90.0;

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private SimulationState simulationState;

    @Autowired
    private SimulationTiming simulationTiming;

    @Autowired
    private SimulationTickScheduler simulationTickScheduler;

    @Autowired
    private ThreadPoolTaskScheduler simulationTaskScheduler;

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
        BackgroundSimulationTickIsolation.stopAndDrainInFlightTick(
                simulationTickScheduler, simulationTaskScheduler);
        simulationTiming.setSpeedMultiplier(1.0);
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        scenarioWeatherStore.replaceAll(List.of());
        scenarioWindProfileStore.replaceAll(List.of());
    }

    @AfterEach
    void tearDown() {
        simulationState.pause();
        simulationTiming.setSpeedMultiplier(1.0);
        simulationTickScheduler.reschedule();
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        scenarioWeatherStore.replaceAll(List.of());
        scenarioWindProfileStore.replaceAll(List.of());
    }

    @Test
    @DisplayName("GET weather advects after N ticks; pause freezes; resume continues; speed keeps 1s delta")
    void tickAdvancesPauseFreezesResumeContinuesAndSpeedKeepsDelta() {
        Map<String, Object> drifting = driftingCell(ANCHOR_LAT, ANCHOR_LON, 10.0, "MODERATE");
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("drift-ticks", aircraft("TCK0", 34.0, 138.0), List.of(drifting)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        simulationState.start();
        for (int i = 0; i < 60; i++) {
            simulationTickScheduler.tick();
        }

        double[] expected60 = GeodeticUtils.offsetPointNm(ANCHOR_LAT, ANCHOR_LON, DRIFT_HEADING_DEG, 1.0);
        Map<String, Object> after60 = firstWeatherCell();
        assertThat(((Number) after60.get("latitude")).doubleValue()).isCloseTo(expected60[0], within(1e-6));
        assertThat(((Number) after60.get("longitude")).doubleValue()).isCloseTo(expected60[1], within(1e-6));
        assertThat(after60).containsEntry("driftSpeedKt", DRIFT_SPEED_KT);
        assertThat(after60).containsEntry("driftHeadingDeg", DRIFT_HEADING_DEG);

        simulationState.pause();
        Map<String, Object> pausedSnapshot = firstWeatherCell();
        for (int i = 0; i < 30; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(firstWeatherCell()).isEqualTo(pausedSnapshot);

        simulationState.start();
        for (int i = 0; i < 60; i++) {
            simulationTickScheduler.tick();
        }
        double[] expected120 = GeodeticUtils.offsetPointNm(ANCHOR_LAT, ANCHOR_LON, DRIFT_HEADING_DEG, 2.0);
        Map<String, Object> after120 = firstWeatherCell();
        assertThat(((Number) after120.get("latitude")).doubleValue()).isCloseTo(expected120[0], within(1e-6));
        assertThat(((Number) after120.get("longitude")).doubleValue()).isCloseTo(expected120[1], within(1e-6));

        simulationTiming.setSpeedMultiplier(4.0);
        for (int i = 0; i < 60; i++) {
            simulationTickScheduler.tick();
        }
        double[] expected180 = GeodeticUtils.offsetPointNm(ANCHOR_LAT, ANCHOR_LON, DRIFT_HEADING_DEG, 3.0);
        Map<String, Object> after180 = firstWeatherCell();
        assertThat(((Number) after180.get("latitude")).doubleValue()).isCloseTo(expected180[0], within(1e-6));
        assertThat(((Number) after180.get("longitude")).doubleValue()).isCloseTo(expected180[1], within(1e-6));
    }

    @Test
    @DisplayName("PUT and load re-anchor cells and reset elapsed drift time")
    void putAndLoadReAnchorElapsed() {
        Map<String, Object> drifting = driftingCell(ANCHOR_LAT, ANCHOR_LON, 10.0, "HEAVY");
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("drift-reanchor", aircraft("ANC0", 34.0, 138.0), List.of(drifting)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        simulationState.start();
        for (int i = 0; i < 120; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(((Number) firstWeatherCell().get("longitude")).doubleValue()).isNotEqualTo(ANCHOR_LON);

        Map<String, Object> putCell = driftingCell(36.0, 140.0, 8.0, "MODERATE");
        ResponseEntity<Map> put = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("cells", List.of(putCell))),
                Map.class);
        assertThat(put.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> afterPut = firstWeatherCell();
        assertThat(afterPut).containsEntry("latitude", 36.0);
        assertThat(afterPut).containsEntry("longitude", 140.0);

        for (int i = 0; i < 60; i++) {
            simulationTickScheduler.tick();
        }
        double[] expectedFromPut = GeodeticUtils.offsetPointNm(36.0, 140.0, DRIFT_HEADING_DEG, 1.0);
        Map<String, Object> afterPutTicks = firstWeatherCell();
        assertThat(((Number) afterPutTicks.get("latitude")).doubleValue())
                .isCloseTo(expectedFromPut[0], within(1e-6));
        assertThat(((Number) afterPutTicks.get("longitude")).doubleValue())
                .isCloseTo(expectedFromPut[1], within(1e-6));

        ResponseEntity<Map> reload = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "drift-reload",
                        aircraft("ANC1", 34.0, 138.0),
                        List.of(driftingCell(ANCHOR_LAT, ANCHOR_LON, 10.0, "LIGHT"))),
                Map.class);
        assertThat(reload.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<String, Object> afterLoad = firstWeatherCell();
        assertThat(afterLoad).containsEntry("latitude", ANCHOR_LAT);
        assertThat(afterLoad).containsEntry("longitude", ANCHOR_LON);
    }

    @Test
    @DisplayName("drifting cell sweeping onto aircraft records WEATHER_ALERT_CHANGE via tick")
    void driftingSweepRecordsWeatherAlertChange() throws Exception {
        double aircraftLat = 35.0;
        double aircraftLon = 139.0;
        double radiusNm = 5.0;
        double[] cellAnchor = GeodeticUtils.offsetPointNm(aircraftLat, aircraftLon, 270.0, radiusNm + 2.0);
        Map<String, Object> drifting = driftingCell(cellAnchor[0], cellAnchor[1], radiusNm, "HEAVY");
        drifting.put("driftSpeedKt", 150.0);
        drifting.put("baseAltitudeFt", 0);
        drifting.put("topAltitudeFt", 60000);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather(
                        "drift-alert",
                        aircraftAt("SWP01", aircraftLat, aircraftLon, 10000, 0, 0),
                        List.of(drifting)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        simulationState.start();
        for (int i = 0; i < 120; i++) {
            simulationTickScheduler.tick();
        }

        ResponseEntity<String> events = restTemplate.getForEntity(
                baseUrl() + "/api/session/events.jsonl", String.class);
        assertThat(events.getStatusCode()).isEqualTo(HttpStatus.OK);
        String eventsBody = events.getBody();
        assertThat(eventsBody).isNotNull();

        JsonNode weatherOnset = null;
        for (String line : eventsBody.trim().split("\n")) {
            JsonNode node = objectMapper.readTree(line);
            if ("WEATHER_ALERT_CHANGE".equals(node.path("kind").asText())
                    && "SWP01".equals(node.path("callsign").asText())) {
                weatherOnset = node;
                break;
            }
        }
        assertThat(weatherOnset).isNotNull();
        assertThat(weatherOnset.get("toIntensity").asText()).isEqualTo("HEAVY");
        assertThat(weatherOnset.get("toTrigger").asText()).isIn("PREDICTED", "INSIDE");
    }

    private Map<String, Object> firstWeatherCell() {
        ResponseEntity<Map> weather =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class);
        assertThat(weather.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> cells = (List<Map<String, Object>>) weather.getBody().get("cells");
        assertThat(cells).isNotEmpty();
        return cells.get(0);
    }

    private static Map<String, Object> loadWithWeather(
            String name, Map<String, Object> aircraft, List<Map<String, Object>> cells) {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", List.of(aircraft));
        body.put("weather", Map.of("cells", cells));
        return body;
    }

    private static Map<String, Object> driftingCell(
            double lat, double lon, double radiusNm, String intensity) {
        Map<String, Object> cell = new HashMap<>();
        cell.put("latitude", lat);
        cell.put("longitude", lon);
        cell.put("radiusNm", radiusNm);
        cell.put("intensity", intensity);
        cell.put("driftSpeedKt", DRIFT_SPEED_KT);
        cell.put("driftHeadingDeg", DRIFT_HEADING_DEG);
        return cell;
    }

    private static Map<String, Object> aircraft(String callsign, double lat, double lon) {
        return aircraftAt(callsign, lat, lon, 10000, 90, 300);
    }

    private static Map<String, Object> aircraftAt(
            String callsign,
            double lat,
            double lon,
            int altitude,
            double heading,
            double groundSpeed) {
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
                        heading,
                        "groundSpeed",
                        groundSpeed,
                        "verticalSpeed",
                        0));
        return ac;
    }
}
