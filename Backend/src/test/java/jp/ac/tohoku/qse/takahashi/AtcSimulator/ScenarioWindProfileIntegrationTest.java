package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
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
class ScenarioWindProfileIntegrationTest {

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
    @DisplayName("valid windProfile is stored and returned on GET")
    void validProfileStoredAndGetShape() {
        List<Map<String, Object>> profile = List.of(level(0, 90, 10), level(10000, 270, 40));
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "profile",
                        aircraft("LOW0", 34.0, 138.0, 1000),
                        List.of(cell(35.0, 139.0, 5.0, "LIGHT")),
                        profile),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map weather = snapshotWeather();
        assertThat(weather).containsEntry("cellCount", 1);
        assertThat(weather).containsKey("windProfile");
        List<Map<String, Object>> returned = (List<Map<String, Object>>) weather.get("windProfile");
        assertThat(returned).hasSize(2);
        assertThat(returned.get(0)).containsEntry("altitudeFt", 0);
        assertThat(returned.get(0)).containsEntry("directionDeg", 90);
        assertThat(returned.get(0)).containsEntry("speedKt", 10);
        assertThat(returned.get(1)).containsEntry("altitudeFt", 10000);
        assertThat(returned.get(1)).containsEntry("directionDeg", 270);
        assertThat(returned.get(1)).containsEntry("speedKt", 40);
    }

    @Test
    @DisplayName("boundary altitudes directions speeds and ten levels are accepted")
    void acceptedProfileBoundaries() {
        ResponseEntity<Map> ok = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "bounds",
                        aircraft("BASE0", 34.0, 138.0, 10000),
                        List.of(),
                        List.of(
                                level(0, 1, 0),
                                level(60000, 360, 99))),
                Map.class);
        assertThat(ok.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> profile =
                (List<Map<String, Object>>) snapshotWeather().get("windProfile");
        assertThat(profile).hasSize(2);
        assertThat(profile.get(0)).containsEntry("altitudeFt", 0);
        assertThat(profile.get(0)).containsEntry("directionDeg", 1);
        assertThat(profile.get(0)).containsEntry("speedKt", 0);
        assertThat(profile.get(1)).containsEntry("altitudeFt", 60000);
        assertThat(profile.get(1)).containsEntry("directionDeg", 360);
        assertThat(profile.get(1)).containsEntry("speedKt", 99);

        ResponseEntity<Map> ten = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "ten",
                        aircraft("BASE1", 34.0, 138.0, 10000),
                        List.of(),
                        manyLevels(10)),
                Map.class);
        assertThat(ten.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((List<?>) snapshotWeather().get("windProfile")).hasSize(10);
    }

    @Test
    @DisplayName("eleven levels returns business error without touching previous profile")
    void moreThanTenLevelsBusinessError() {
        seedProfile();
        Map before = snapshotWeather();
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "eleven",
                        aircraft("OTHER", 34.1, 138.1, 10000),
                        List.of(),
                        manyLevels(11)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message").toString())
                .contains("weather.windProfile must contain at most 10");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(before);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    @Test
    @DisplayName("duplicate and descending altitudes return business error")
    void nonAscendingAltitudesBusinessError() {
        seedProfile();
        Map before = snapshotWeather();
        ResponseEntity<Map> duplicate = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "dup",
                        aircraft("OTHER", 34.1, 138.1, 10000),
                        List.of(),
                        List.of(level(1000, 90, 10), level(1000, 180, 20))),
                Map.class);
        assertThat(duplicate.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(duplicate.getBody()).containsEntry("success", false);
        assertThat(duplicate.getBody().get("message").toString())
                .contains("strictly ascending");
        assertThat(duplicate.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotWeather()).isEqualTo(before);

        ResponseEntity<Map> descending = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "desc",
                        aircraft("OTHER2", 34.1, 138.1, 10000),
                        List.of(),
                        List.of(level(5000, 90, 10), level(1000, 180, 20))),
                Map.class);
        assertThat(descending.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(descending.getBody()).containsEntry("success", false);
        assertThat(snapshotWeather()).isEqualTo(before);
    }

    @Test
    @DisplayName("constraint failures use VALIDATION_ERROR keys under weather.windProfile")
    void profileConstraintValidationErrorShape() {
        seedProfile();
        Map before = snapshotWeather();
        assertRejectedConstraint(List.of(level(-1, 90, 10)), "weather.windProfile[0].altitudeFt", before);
        assertRejectedConstraint(List.of(level(60001, 90, 10)), "weather.windProfile[0].altitudeFt", before);
        assertRejectedConstraint(List.of(level(0, 0, 10)), "weather.windProfile[0].directionDeg", before);
        assertRejectedConstraint(List.of(level(0, 361, 10)), "weather.windProfile[0].directionDeg", before);
        assertRejectedConstraint(List.of(level(0, 90, -1)), "weather.windProfile[0].speedKt", before);
        assertRejectedConstraint(List.of(level(0, 90, 100)), "weather.windProfile[0].speedKt", before);
        assertRejectedConstraint(
                List.of(level(0, 90, 10), Map.of("altitudeFt", 1000, "directionDeg", 90)),
                "weather.windProfile[1].speedKt",
                before);
    }

    @Test
    @DisplayName("wrong JSON types for windProfile yield JSON_PARSE_ERROR")
    void typeMismatchReturnsJsonParseError() {
        seedProfile();
        Map before = snapshotWeather();
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "bad-type");
        body.put("aircraft", List.of(aircraft("OTHER", 34.1, 138.1, 10000)));
        body.put("weather", Map.of("cells", List.of(), "windProfile", "not-an-array"));
        ResponseEntity<Map> response =
                restTemplate.postForEntity(baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "JSON_PARSE_ERROR");
        assertThat(snapshotWeather()).isEqualTo(before);
    }

    @Test
    @DisplayName("next load without windProfile clears previous profile")
    void loadWithoutProfileClears() {
        seedProfile();
        assertThat(snapshotWeather()).containsKey("windProfile");
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeather("clear-profile", aircraft("BASE0", 34.0, 138.0, 10000), List.of()),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).doesNotContainKey("windProfile");
        assertThat(scenarioWindProfileStore.currentLevels()).isEmpty();
    }

    @Test
    @DisplayName("next load without weather clears previous profile")
    void loadWithoutWeatherClearsProfile() {
        seedProfile();
        assertThat(snapshotWeather()).containsKey("windProfile");
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName",
                        "no-weather",
                        "aircraft",
                        List.of(aircraft("BASE0", 34.0, 138.0, 10000))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).doesNotContainKey("windProfile");
        assertThat(snapshotWeather()).containsEntry("cellCount", 0);
        assertThat(scenarioWindProfileStore.currentLevels()).isEmpty();
    }

    @Test
    @DisplayName("empty windProfile array clears profile")
    void emptyProfileClears() {
        seedProfile();
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "empty-profile",
                        aircraft("BASE0", 34.0, 138.0, 10000),
                        List.of(),
                        List.of()),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).doesNotContainKey("windProfile");
    }

    @Test
    @DisplayName("failed load keeps previous profile and cells")
    void failedLoadKeepsPreviousProfile() {
        seedProfile();
        Map before = snapshotWeather();
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "fail",
                        aircraft("OTHER", 34.1, 138.1, 10000),
                        List.of(),
                        List.of(level(0, 90, 200))),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(snapshotWeather()).isEqualTo(before);
    }

    @Test
    @DisplayName("pause keeps loaded wind profile")
    void pauseKeepsProfile() {
        seedProfile();
        ResponseEntity<Void> start =
                restTemplate.postForEntity(baseUrl() + "/simulation/start", null, Void.class);
        assertThat(start.getStatusCode()).isEqualTo(HttpStatus.OK);
        ResponseEntity<Void> pause =
                restTemplate.postForEntity(baseUrl() + "/simulation/pause", null, Void.class);
        assertThat(pause.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsKey("windProfile");
        assertThat(scenarioWindProfileStore.currentLevels()).hasSize(2);
    }

    @Test
    @DisplayName("aircraft at different altitudes get different ground speed under profile")
    void differentAltitudesDifferentMotion() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "motion",
                        List.of(
                                aircraft("LOW1", 35.0, 139.0, 1000),
                                aircraft("HIGH1", 35.0, 139.0, 30000)),
                        List.of(),
                        List.of(level(0, 270, 10), level(40000, 270, 60))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        aircraftRepository.nextStep(1.0);
        AircraftBase low = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("LOW1"));
        AircraftBase high = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("HIGH1"));
        double lowGs = low.getAircraftVector().groundSpeed.toDouble();
        double highGs = high.getAircraftVector().groundSpeed.toDouble();
        assertThat(highGs).isGreaterThan(lowGs + 20.0);
        assertThat(low.getAircraftVector().trackDeg).isEqualTo(90.0);
        assertThat(high.getAircraftVector().trackDeg).isEqualTo(90.0);
    }

    @Test
    @DisplayName("ATIS wind change while profile loaded does not change aircraft motion")
    void atisWindChangeDoesNotAffectMotionWithProfile() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "atis-indep",
                        aircraft("PROF1", 35.0, 139.0, 10000),
                        List.of(),
                        List.of(level(0, 270, 20), level(20000, 270, 20))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        aircraftRepository.nextStep(1.0);

        HttpMethod put = HttpMethod.PUT;
        ResponseEntity<Map> atis = restTemplate.exchange(
                baseUrl() + "/api/atis/RJTT",
                put,
                new HttpEntity<>(Map.of(
                        "runwayInUse", "16R", "wind", Map.of("directionDeg", 90, "speedKt", 50))),
                Map.class);
        assertThat(atis.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(atis.getBody()).containsEntry("windDirectionDeg", 90);
        assertThat(atis.getBody()).containsEntry("windSpeedKt", 50);

        aircraftRepository.nextStep(1.0);
        AircraftBase after = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("PROF1"));
        double heading = after.getAircraftVector().heading.toDouble();
        double tas = after.getAircraftVector().trueAirspeedKnots;
        WindTriangle.GroundVelocity fromProfile =
                WindTriangle.groundVelocity(heading, tas, HorizontalWind.measured(270, 20));
        WindTriangle.GroundVelocity fromAtis =
                WindTriangle.groundVelocity(heading, tas, HorizontalWind.measured(90, 50));
        assertThat(after.getAircraftVector().groundSpeed.toDouble())
                .isCloseTo(fromProfile.groundSpeedKt(), org.assertj.core.data.Offset.offset(1e-6));
        assertThat(after.getAircraftVector().trackDeg)
                .isCloseTo(fromProfile.trackDeg(), org.assertj.core.data.Offset.offset(1e-6));
        assertThat(after.getAircraftVector().groundSpeed.toDouble())
                .isNotCloseTo(fromAtis.groundSpeedKt(), org.assertj.core.data.Offset.offset(1.0));

        ResponseEntity<List> atisGet = restTemplate.getForEntity(baseUrl() + "/api/atis", List.class);
        assertThat(atisGet.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> rjtt = (Map<?, ?>) atisGet.getBody().stream()
                .filter(m -> "RJTT".equals(((Map<?, ?>) m).get("airportIcao")))
                .findFirst()
                .orElseThrow();
        assertThat(rjtt.get("windDirectionDeg")).isEqualTo(90);
        assertThat(rjtt.get("windSpeedKt")).isEqualTo(50);
        assertThat(rjtt.get("windAvailable")).isEqualTo(true);
    }

    private void assertRejectedConstraint(
            List<Map<String, Object>> profile, String errorKey, Map beforeWeather) {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "boundary-reject",
                        aircraft("OTHER", 34.1, 138.1, 10000),
                        List.of(),
                        profile),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey(errorKey)).isTrue();
        assertThat(snapshotWeather()).isEqualTo(beforeWeather);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    private void seedProfile() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithWeatherAndProfile(
                        "seed",
                        aircraft("KEEP0", 34.0, 138.0, 10000),
                        List.of(cell(35.0, 139.0, 12.0, "HEAVY")),
                        List.of(level(0, 160, 12), level(20000, 270, 30))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotWeather()).containsKey("windProfile");
    }

    private Map snapshotWeather() {
        return restTemplate.getForEntity(baseUrl() + "/api/scenario/weather", Map.class).getBody();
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
        return loadWithWeatherAndProfile(name, List.of(aircraft), cells, windProfile);
    }

    private static Map<String, Object> loadWithWeatherAndProfile(
            String name,
            List<Map<String, Object>> aircraft,
            List<Map<String, Object>> cells,
            List<Map<String, Object>> windProfile) {
        Map<String, Object> weather = new HashMap<>();
        weather.put("cells", cells);
        weather.put("windProfile", windProfile);
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", aircraft);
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

    private static Map<String, Object> level(int altitudeFt, int directionDeg, int speedKt) {
        Map<String, Object> level = new HashMap<>();
        level.put("altitudeFt", altitudeFt);
        level.put("directionDeg", directionDeg);
        level.put("speedKt", speedKt);
        return level;
    }

    private static Map<String, Object> cell(double lat, double lon, double radiusNm, String intensity) {
        Map<String, Object> cell = new HashMap<>();
        cell.put("latitude", lat);
        cell.put("longitude", lon);
        cell.put("radiusNm", radiusNm);
        cell.put("intensity", intensity);
        return cell;
    }

    private static Map<String, Object> aircraft(
            String callsign, double lat, double lon, double altitude) {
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
