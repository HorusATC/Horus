package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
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
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTickScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioAutoSpawnLoadIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ScenarioSpawnScheduler scenarioSpawnScheduler;

    @Autowired
    private AutoSpawnScheduler autoSpawnScheduler;

    @Autowired
    private SessionRecorder sessionRecorder;

    @Autowired
    private SimulationTickScheduler simulationTickScheduler;

    @Autowired
    private ThreadPoolTaskScheduler simulationTaskScheduler;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @BeforeEach
    void setUp() {
        GlobalVariables.isSimulationRunning = false;
        BackgroundSimulationTickIsolation.stopAndDrainInFlightTick(
                simulationTickScheduler, simulationTaskScheduler);
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        simulationTickScheduler.reschedule();
    }

    @Test
    @DisplayName("load without autoSpawn leaves auto-spawn off like today")
    void loadWithoutBlockLeavesAutoSpawnOff() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "no-block", "aircraft", List.of(aircraft("BASE0", 34.0, 138.0))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("success", true);
        assertThat(load.getBody()).containsEntry("aircraftCount", 1);
        assertThat(load.getBody()).doesNotContainKey("autoSpawn");
        assertThat(GlobalVariables.isSimulationRunning).isFalse();

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", false);
        assertThat(status.getBody()).containsEntry("templateCount", 0);
        assertThat(status.getBody().get("nextSpawnSimTimeSeconds")).isNull();
    }

    @Test
    @DisplayName("load with null autoSpawn leaves auto-spawn off")
    void loadWithNullBlockLeavesAutoSpawnOff() {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "null-block");
        body.put("aircraft", List.of(aircraft("BASE0", 34.0, 138.0)));
        body.put("autoSpawn", null);
        ResponseEntity<Map> load = restTemplate.postForEntity(baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("success", true);
        assertThat(GlobalVariables.isSimulationRunning).isFalse();

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", false);
        assertThat(status.getBody()).containsEntry("templateCount", 0);
    }

    @Test
    @DisplayName("valid autoSpawn block enables after load; first spawn at t=interval")
    void validBlockEnablesAndFirstSpawnAtInterval() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn(
                        "with-block",
                        aircraft("BASE0", 34.0, 138.0),
                        autoSpawn(5, 100, List.of(aircraft("TMP1", 35.0, 139.0)), 7)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("success", true);
        assertThat(load.getBody()).containsEntry("aircraftCount", 1);
        assertThat(load.getBody()).doesNotContainKey("enabled");
        assertThat(GlobalVariables.isSimulationRunning).isFalse();

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", true);
        assertThat(status.getBody()).containsEntry("intervalSeconds", 5);
        assertThat(status.getBody()).containsEntry("maxAircraft", 100);
        assertThat(status.getBody()).containsEntry("templateCount", 1);
        assertThat(status.getBody()).containsEntry("seed", 7);
        assertThat(((Number) status.getBody().get("nextSpawnSimTimeSeconds")).longValue()).isEqualTo(5L);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 5; i++) {
            simulationTickScheduler.tick();
            assertThat(autoCallsigns()).isEmpty();
        }
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("TMP900");
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(6);
    }

    @Test
    @DisplayName("second load without block turns auto-spawn off")
    void secondLoadWithoutBlockTurnsOff() {
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/load",
                                loadWithAutoSpawn(
                                        "on",
                                        aircraft("BASE0", 34.0, 138.0),
                                        autoSpawn(5, 10, List.of(aircraft("TMP1", 35.0, 139.0)), 1)),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(restTemplate
                        .getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class)
                        .getBody())
                .containsEntry("enabled", true);

        ResponseEntity<Map> second = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "off", "aircraft", List.of(aircraft("NEW0", 35.4, 139.4))),
                Map.class);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NEW0"))).isTrue();

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", false);
        assertThat(status.getBody()).containsEntry("templateCount", 0);
        assertThat(status.getBody().get("nextSpawnSimTimeSeconds")).isNull();
    }

    @Test
    @DisplayName("invalid autoSpawn bean constraints leave previous state untouched")
    void invalidBeanConstraintsLeaveStateUntouched() {
        seedEnabledAutoSpawn();
        Map beforeStatus = snapshotAutoSpawn();
        Set<String> beforeCallsigns = liveCallsigns();

        assertInvalidBlockLeavesState(
                autoSpawn(4, 10, List.of(aircraft("X", 35.0, 139.0)), null), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(3601, 10, List.of(aircraft("X", 35.0, 139.0)), null), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(5, 0, List.of(aircraft("X", 35.0, 139.0)), null), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(5, 101, List.of(aircraft("X", 35.0, 139.0)), null), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(autoSpawn(5, 10, List.of(), null), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(5, 10, manyTemplates(21), null), beforeStatus, beforeCallsigns);
    }

    @Test
    @DisplayName("nested autoSpawn bean-validation error shape matches VALIDATION_ERROR")
    void nestedBlockBeanValidationErrorShape() {
        seedEnabledAutoSpawn();
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn(
                        "bad-interval",
                        aircraft("KEEP1", 34.0, 138.0),
                        autoSpawn(4, 10, List.of(aircraft("X", 35.0, 139.0)), null)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(response.getBody()).containsEntry("title", "Validation Failed");
        assertThat(response.getBody()).containsEntry("status", 400);
        assertThat(response.getBody()).containsEntry("detail", "入力データの検証に失敗しました");
        assertThat(response.getBody().get("type")).isEqualTo("urn:problem-type:atc-simulator:validation-error");
        Object errorsObj = response.getBody().get("errors");
        assertThat(errorsObj).isInstanceOf(Map.class);
        assertThat(((Map<?, ?>) errorsObj).containsKey("autoSpawn.intervalSeconds")).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP0"))).isTrue();
        assertThat(snapshotAutoSpawn()).containsEntry("enabled", true);
        assertThat(GlobalVariables.isSimulationRunning).isFalse();
    }

    @Test
    @DisplayName("valid autoSpawn templateWeights enables and reports weights on status")
    void validBlockWithTemplateWeightsEnables() {
        Map<String, Object> block = autoSpawn(
                5,
                100,
                List.of(aircraft("TMP1", 35.0, 139.0), aircraft("TMP2", 35.1, 139.1)),
                7,
                List.of(2, 1));
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn("weighted-block", aircraft("BASE0", 34.0, 138.0), block),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", true);
        assertThat(status.getBody()).containsEntry("templateCount", 2);
        assertThat(status.getBody().get("templateWeights")).isEqualTo(List.of(2, 1));
        assertThat(status.getBody()).containsEntry("seed", 7);
    }

    @Test
    @DisplayName("invalid autoSpawn templateWeights leave previous state untouched")
    void invalidTemplateWeightsLeaveStateUntouched() {
        seedEnabledAutoSpawn();
        Map beforeStatus = snapshotAutoSpawn();
        Set<String> beforeCallsigns = liveCallsigns();

        List<Map<String, Object>> two = List.of(aircraft("X", 35.0, 139.0), aircraft("Y", 35.1, 139.1));
        assertBusinessErrorLeavesState(
                autoSpawn(5, 10, two, null, List.of(1)),
                HttpStatus.BAD_REQUEST,
                beforeStatus,
                beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(5, 10, two, null, List.of(0, 1)), beforeStatus, beforeCallsigns);
        assertInvalidBlockLeavesState(
                autoSpawn(5, 10, two, null, List.of(1, 11)), beforeStatus, beforeCallsigns);

        List<Integer> withNull = new ArrayList<>();
        withNull.add(1);
        withNull.add(null);
        assertInvalidBlockLeavesState(autoSpawn(5, 10, two, null, withNull), beforeStatus, beforeCallsigns);
    }

    @Test
    @DisplayName("invalid autoSpawn business rules leave previous state untouched")
    void invalidBusinessRulesLeaveStateUntouched() {
        seedEnabledAutoSpawn();
        Map beforeStatus = snapshotAutoSpawn();
        Set<String> beforeCallsigns = liveCallsigns();

        Map<String, Object> missingPos = aircraft("NOPOS", 35.0, 139.0);
        missingPos.remove("initialPosition");
        assertBusinessErrorLeavesState(
                autoSpawn(5, 10, List.of(missingPos), null), HttpStatus.BAD_REQUEST, beforeStatus, beforeCallsigns);

        Map<String, Object> badFix = aircraft("BADFIX", 35.0, 139.0);
        badFix.put(
                "flightPlan",
                Map.of(
                        "callsign",
                        "BADFIX",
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
                        List.of(Map.of("fix", "NONEXISTENT_WAYPOINT_XYZ", "action", "CONTINUE"))));
        assertBusinessErrorLeavesState(
                autoSpawn(5, 10, List.of(badFix), null), HttpStatus.BAD_REQUEST, beforeStatus, beforeCallsigns);

        Map<String, Object> badProc = aircraft("BADP", 35.0, 139.0);
        badProc.put("procedureId", "NOT_A_REAL_PROCEDURE");
        assertBusinessErrorLeavesState(
                autoSpawn(5, 10, List.of(badProc), null), HttpStatus.NOT_FOUND, beforeStatus, beforeCallsigns);

        Map<String, Object> badDepart = aircraft("BADD", 35.0, 139.0);
        badDepart.put(
                "depart",
                Map.of("airportIcao", "RJTT", "runwayDesignator", "99Z", "climbAltitudeFt", 9000));
        assertBusinessErrorLeavesState(
                autoSpawn(5, 10, List.of(badDepart), null), HttpStatus.BAD_REQUEST, beforeStatus, beforeCallsigns);
    }

    @Test
    @DisplayName("existing load rule violation wins over bad autoSpawn block")
    void existingRuleTakesPriorityOverBadBlock() {
        seedEnabledAutoSpawn();
        Map beforeStatus = snapshotAutoSpawn();

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn(
                        "priority",
                        List.of(),
                        autoSpawn(4, 10, List.of(aircraft("X", 35.0, 139.0)), null)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(response.getBody().get("message"))
                .isEqualTo("aircraft array is required and must not be empty");
        assertThat(response.getBody()).doesNotContainKey("errorCode");
        assertThat(snapshotAutoSpawn()).isEqualTo(beforeStatus);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP0"))).isTrue();
    }

    @Test
    @DisplayName("autoSpawn type mismatch returns JSON_PARSE_ERROR")
    void typeMismatchReturnsJsonParseError() {
        seedEnabledAutoSpawn();
        Map beforeStatus = snapshotAutoSpawn();

        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "type-mismatch");
        body.put("aircraft", List.of(aircraft("KEEP1", 34.0, 138.0)));
        body.put("autoSpawn", "not-an-object");
        ResponseEntity<Map> response = restTemplate.postForEntity(baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "JSON_PARSE_ERROR");
        assertThat(snapshotAutoSpawn()).isEqualTo(beforeStatus);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP0"))).isTrue();
    }

    @Test
    @DisplayName("start invalid requests still leave prior auto-spawn state unchanged")
    void startInvalidLeavesStateUnchangedRegression() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "start-base", "aircraft", List.of(aircraft("BASE0", 34.0, 138.0))),
                Map.class);
        ResponseEntity<Map> started = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/auto-spawn/start",
                autoSpawn(5, 10, List.of(aircraft("KEEP1", 35.0, 139.0)), 3),
                Map.class);
        assertThat(started.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map before = snapshotAutoSpawn();

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                autoSpawn(4, 10, List.of(aircraft("X", 35.0, 139.0)), null),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                autoSpawn(5, 0, List.of(aircraft("X", 35.0, 139.0)), null),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                autoSpawn(5, 10, List.of(), null),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> missingPos = aircraft("NOPOS", 35.0, 139.0);
        missingPos.remove("initialPosition");
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                autoSpawn(5, 10, List.of(missingPos), null),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> badProc = aircraft("BADP", 35.0, 139.0);
        badProc.put("procedureId", "NOT_A_REAL_PROCEDURE");
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                autoSpawn(5, 10, List.of(badProc), null),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        assertThat(snapshotAutoSpawn()).isEqualTo(before);
    }

    @Test
    @DisplayName("concurrent load-with-block and ticks complete without deadlock")
    void concurrentLoadWithBlockAndTicks() throws Exception {
        AtomicBoolean failed = new AtomicBoolean(false);
        CountDownLatch done = new CountDownLatch(2);
        int rounds = 40;

        Thread loader = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            ResponseEntity<Map> load = restTemplate.postForEntity(
                                    baseUrl() + "/api/scenario/load",
                                    loadWithAutoSpawn(
                                            "concurrent-" + i,
                                            aircraft("BASE0", 34.0, 138.0),
                                            autoSpawn(
                                                    5,
                                                    50,
                                                    List.of(aircraft("TMP" + (i % 3), 35.0, 139.0)),
                                                    i)),
                                    Map.class);
                            if (!load.getStatusCode().is2xxSuccessful()) {
                                failed.set(true);
                            }
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "load-with-block");
        Thread ticker = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds * 5; i++) {
                            GlobalVariables.isSimulationRunning = true;
                            simulationTickScheduler.tick();
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "tick");

        loader.start();
        ticker.start();
        assertThat(done.await(30, TimeUnit.SECONDS)).isTrue();
        assertThat(failed.get()).isFalse();
        loader.join(TimeUnit.SECONDS.toMillis(1));
        ticker.join(TimeUnit.SECONDS.toMillis(1));
        assertThat(loader.isAlive() || ticker.isAlive()).isFalse();
    }

    private void seedEnabledAutoSpawn() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn(
                        "seed",
                        aircraft("KEEP0", 34.0, 138.0),
                        autoSpawn(5, 10, List.of(aircraft("KEEP1", 35.0, 139.0)), 3)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(snapshotAutoSpawn()).containsEntry("enabled", true);
    }

    private void assertInvalidBlockLeavesState(
            Map<String, Object> autoSpawnBlock, Map beforeStatus, Set<String> beforeCallsigns) {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn("bad", aircraft("OTHER", 34.1, 138.1), autoSpawnBlock),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("errorCode", "VALIDATION_ERROR");
        assertThat(snapshotAutoSpawn()).isEqualTo(beforeStatus);
        assertThat(liveCallsigns()).isEqualTo(beforeCallsigns);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    private void assertBusinessErrorLeavesState(
            Map<String, Object> autoSpawnBlock,
            HttpStatus expected,
            Map beforeStatus,
            Set<String> beforeCallsigns) {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                loadWithAutoSpawn("bad-biz", aircraft("OTHER", 34.1, 138.1), autoSpawnBlock),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(expected);
        assertThat(snapshotAutoSpawn()).isEqualTo(beforeStatus);
        assertThat(liveCallsigns()).isEqualTo(beforeCallsigns);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OTHER"))).isFalse();
    }

    private Map snapshotAutoSpawn() {
        return restTemplate.getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class).getBody();
    }

    private Set<String> liveCallsigns() {
        return aircraftRepository.findAll().stream()
                .map(Aircraft::getCallsign)
                .map(Callsign::toString)
                .collect(Collectors.toCollection(HashSet::new));
    }

    private Set<String> autoCallsigns() {
        Set<String> ignore = Set.of("BASE0", "NEW0", "KEEP0", "KEEP1", "OTHER");
        return aircraftRepository.findAll().stream()
                .map(Aircraft::getCallsign)
                .map(Callsign::toString)
                .filter(cs -> !ignore.contains(cs))
                .collect(Collectors.toCollection(HashSet::new));
    }

    private static Map<String, Object> loadWithAutoSpawn(
            String name, Map<String, Object> aircraft, Map<String, Object> autoSpawn) {
        return loadWithAutoSpawn(name, List.of(aircraft), autoSpawn);
    }

    private static Map<String, Object> loadWithAutoSpawn(
            String name, List<Map<String, Object>> aircraft, Map<String, Object> autoSpawn) {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", name);
        body.put("aircraft", aircraft);
        body.put("autoSpawn", autoSpawn);
        return body;
    }

    private static Map<String, Object> autoSpawn(
            int intervalSeconds, int maxAircraft, List<Map<String, Object>> templates, Integer seed) {
        return autoSpawn(intervalSeconds, maxAircraft, templates, seed, null);
    }

    private static Map<String, Object> autoSpawn(
            int intervalSeconds,
            int maxAircraft,
            List<Map<String, Object>> templates,
            Integer seed,
            List<Integer> templateWeights) {
        Map<String, Object> body = new HashMap<>();
        body.put("intervalSeconds", intervalSeconds);
        body.put("maxAircraft", maxAircraft);
        body.put("templates", templates);
        if (seed != null) {
            body.put("seed", seed);
        }
        if (templateWeights != null) {
            body.put("templateWeights", templateWeights);
        }
        return body;
    }

    private static List<Map<String, Object>> manyTemplates(int count) {
        List<Map<String, Object>> templates = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            templates.add(aircraft("T" + i, 35.0 + i * 0.01, 139.0));
        }
        return templates;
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
