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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.OperatorInput;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionEvent;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindTriangle;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWindProfileStore;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioWindProfileUpdateIntegrationTest {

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
    @DisplayName("PUT replaces levels and GET /wind-profile and GET /weather reflect them")
    void putReplacesLevelsAndGetsReflect() {
        seedAircraft();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of(
                        "levels", List.of(level(0, 90, 10), level(10000, 270, 40)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> putLevels =
                (List<Map<String, Object>>) updated.getBody().get("levels");
        assertThat(putLevels).hasSize(2);
        assertThat(putLevels.get(0)).containsEntry("altitudeFt", 0);
        assertThat(putLevels.get(1)).containsEntry("speedKt", 40);

        ResponseEntity<Map> dedicated =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/wind-profile", Map.class);
        assertThat(dedicated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(dedicated.getBody().get("levels")).isEqualTo(putLevels);

        Map weather = snapshotWeather();
        assertThat(weather.get("windProfile")).isEqualTo(putLevels);
    }

    @Test
    @DisplayName("PUT with empty levels clears the profile")
    void putEmptyLevelsClears() {
        seedProfile(List.of(level(0, 90, 10), level(10000, 270, 40)));

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> cleared = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", List.of())),
                Map.class);
        assertThat(cleared.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cleared.getBody().get("levels")).isEqualTo(List.of());
        assertThat(snapshotWindProfile().get("levels")).isEqualTo(List.of());
        assertThat(snapshotWeather()).doesNotContainKey("windProfile");
    }

    @Test
    @DisplayName("missing levels returns VALIDATION_ERROR with instance uri=/api/scenario/wind-profile")
    void missingLevelsValidationError() {
        seedProfile(List.of(level(0, 90, 10)));
        Map before = snapshotWindProfile();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of()),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("instance", "uri=/api/scenario/wind-profile");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("levels")).isTrue();
        assertThat(snapshotWindProfile()).isEqualTo(before);
    }

    @Test
    @DisplayName("more than 10 levels returns load-format business error")
    void moreThanTenLevelsRejected() {
        seedProfile(List.of(level(0, 90, 10)));
        Map before = snapshotWindProfile();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", manyLevels(11))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("levels must contain at most 10 elements");
        assertThat(snapshotWindProfile()).isEqualTo(before);
    }

    @Test
    @DisplayName("non-ascending altitudes returns load-format business error")
    void nonAscendingRejected() {
        seedProfile(List.of(level(0, 90, 10)));
        Map before = snapshotWindProfile();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of(
                        "levels", List.of(level(10000, 90, 10), level(5000, 270, 20)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("levels altitudes must be strictly ascending");
        assertThat(snapshotWindProfile()).isEqualTo(before);
    }

    @Test
    @DisplayName("out-of-range speedKt returns VALIDATION_ERROR keyed like load with wind-profile instance")
    void badSpeedValidationError() {
        seedProfile(List.of(level(0, 90, 10)));
        Map before = snapshotWindProfile();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", List.of(level(0, 90, 100)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("instance", "uri=/api/scenario/wind-profile");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("levels[0].speedKt")).isTrue();
        assertThat(snapshotWindProfile()).isEqualTo(before);
    }

    @Test
    @DisplayName("out-of-range directionDeg returns VALIDATION_ERROR")
    void badDirectionValidationError() {
        seedAircraft();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", List.of(level(0, 0, 10)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(((Map<?, ?>) errorsObj).containsKey("levels[0].directionDeg")).isTrue();
    }

    @Test
    @DisplayName("out-of-range altitudeFt returns VALIDATION_ERROR")
    void badAltitudeValidationError() {
        seedAircraft();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> response = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", List.of(level(60001, 90, 10)))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(((Map<?, ?>) errorsObj).containsKey("levels[0].altitudeFt")).isTrue();
    }

    @Test
    @DisplayName("PUT /api/scenario/weather still leaves windProfile unchanged")
    void weatherPutStillLeavesProfileUnchanged() {
        List<Map<String, Object>> profile = List.of(level(0, 90, 10), level(10000, 270, 40));
        seedProfile(profile);
        Map beforeWeather = snapshotWeather();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/weather",
                put,
                new HttpEntity<>(Map.of(
                        "cells", List.of(cell(36.0, 140.0, 8.0, "HEAVY", 1000, 20000)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(updated.getBody().get("windProfile")).isEqualTo(profile);
        assertThat(snapshotWeather().get("windProfile")).isEqualTo(beforeWeather.get("windProfile"));
        assertThat(scenarioWindProfileStore.currentLevels()).hasSize(2);
    }

    @Test
    @DisplayName("scenario load without weather still clears a live-updated profile")
    void subsequentLoadClearsLiveProfile() {
        seedProfile(List.of(level(0, 90, 10), level(10000, 270, 40)));

        ResponseEntity<Map> reload = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "reset-wind", "aircraft", List.of(aircraft("RST0", 34.0, 138.0, 10000))),
                Map.class);
        assertThat(reload.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWindProfile().get("levels")).isEqualTo(List.of());
        assertThat(snapshotWeather()).doesNotContainKey("windProfile");
    }

    @Test
    @DisplayName("next tick after PUT uses the new profile for ground speed")
    void nextTickAfterPutAffectsGroundSpeed() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "live-gs",
                        aircraft("LIVE1", 35.0, 139.0, 10000),
                        List.of(),
                        List.of(level(0, 270, 10), level(20000, 270, 10))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        aircraftRepository.nextStep(1.0);
        AircraftBase before = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("LIVE1"));
        double beforeGs = before.getAircraftVector().groundSpeed.toDouble();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of(
                        "levels", List.of(level(0, 270, 50), level(20000, 270, 50)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        aircraftRepository.nextStep(1.0);
        AircraftBase after = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("LIVE1"));
        double heading = after.getAircraftVector().heading.toDouble();
        double tas = after.getAircraftVector().trueAirspeedKnots;
        WindTriangle.GroundVelocity strong =
                WindTriangle.groundVelocity(heading, tas, HorizontalWind.measured(270, 50));
        assertThat(after.getAircraftVector().groundSpeed.toDouble())
                .isCloseTo(strong.groundSpeedKt(), org.assertj.core.data.Offset.offset(1e-6));
        assertThat(after.getAircraftVector().groundSpeed.toDouble()).isGreaterThan(beforeGs + 20.0);
    }

    @Test
    @DisplayName("PUT /api/scenario/wind-profile is recorded as OPERATOR_INPUT")
    void putIsRecordedAsOperatorInput() {
        seedAircraft();
        int before = sessionRecorder.eventsSnapshot().size();

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> updated = restTemplate.exchange(
                baseUrl() + "/api/scenario/wind-profile",
                put,
                new HttpEntity<>(Map.of("levels", List.of(level(0, 90, 10)))),
                Map.class);
        assertThat(updated.getStatusCode()).isEqualTo(HttpStatus.OK);

        awaitEventCountAtLeast(before + 1);
        List<SessionEvent> events = sessionRecorder.eventsSnapshot();
        OperatorInput input = null;
        for (int i = events.size() - 1; i >= 0; i--) {
            if (events.get(i) instanceof OperatorInput candidate
                    && "/api/scenario/wind-profile".equals(candidate.pathPattern())) {
                input = candidate;
                break;
            }
        }
        assertThat(input).isNotNull();
        assertThat(input.method()).isEqualTo(HttpVerb.PUT);
        assertThat(input.status()).isEqualTo(200);
        assertThat(input.path()).isEqualTo("/api/scenario/wind-profile");
    }

    @Test
    @DisplayName("GET /api/scenario/wind-profile returns empty levels when none loaded")
    void getEmptyWhenNoneLoaded() {
        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/scenario/wind-profile", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().get("levels")).isEqualTo(List.of());
    }

    private void seedAircraft() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "seed", "aircraft", List.of(aircraft("KEEP0", 34.0, 138.0, 10000))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void seedProfile(List<Map<String, Object>> profile) {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "seed-profile",
                        aircraft("KEEP0", 34.0, 138.0, 10000),
                        List.of(cell(35.0, 139.0, 5.0, "LIGHT", null, null)),
                        profile),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private Map snapshotWeather() {
        return restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class).getBody();
    }

    private Map snapshotWindProfile() {
        return restTemplate
                .getForEntity(baseUrl() + "/api/scenario/wind-profile", Map.class)
                .getBody();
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

    private static List<Map<String, Object>> manyLevels(int count) {
        List<Map<String, Object>> levels = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            levels.add(level(i * 1000, 90, 10));
        }
        return levels;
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

    private static Map<String, Object> aircraft(String callsign, double lat, double lon, int altitude) {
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
