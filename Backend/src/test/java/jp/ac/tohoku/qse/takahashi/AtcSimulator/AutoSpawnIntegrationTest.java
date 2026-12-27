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
class AutoSpawnIntegrationTest {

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
    @DisplayName("default disabled: GET shows off and ticks spawn nothing")
    void defaultDisabled_noSpawns() {
        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(status.getBody()).containsEntry("enabled", false);
        assertThat(status.getBody().get("nextSpawnSimTimeSeconds")).isNull();
        assertThat(status.getBody()).containsEntry("templateCount", 0);
        assertThat(status.getBody()).containsEntry("spawnedCount", 0);

        loadMinimalScenario();
        int before = aircraftRepository.findAll().size();
        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 20; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(aircraftRepository.findAll()).hasSize(before);
        assertThat(autoCallsigns()).isEmpty();
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(20);
        ResponseEntity<Map> after = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(after.getBody()).containsEntry("enabled", false);
        assertThat(after.getBody()).containsEntry("spawnedCount", 0);
    }

    @Test
    @DisplayName("first spawn at start+interval then every interval")
    void schedule_firstAtStartPlusIntervalThenEveryInterval() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("JAL1", 35.0, 139.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 5; i++) {
            simulationTickScheduler.tick();
            assertThat(autoCallsigns()).isEmpty();
        }
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("JAL900");
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(6);

        for (int i = 0; i < 4; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).containsExactly("JAL900");
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactlyInAnyOrder("JAL900", "JAL901");
    }

    @Test
    @DisplayName("pause holds auto-spawn; resume continues on schedule")
    void pauseHoldsAndResumeContinues() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("ANA1", 35.0, 139.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 5; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).isEmpty();

        GlobalVariables.isSimulationRunning = false;
        simulationTickScheduler.tick();
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(5);
        assertThat(autoCallsigns()).isEmpty();

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("ANA900");
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(6);
    }

    @Test
    @DisplayName("speed multiplier path still spaces by sim seconds (1 tick = 1 sim s)")
    void speedDoesNotChangeSimSpacing() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("SKY1", 35.0, 139.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 5; i++) {
            assertThat(autoCallsigns()).isEmpty();
            simulationTickScheduler.tick();
        }
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(5);
        assertThat(autoCallsigns()).isEmpty();
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("SKY900");
    }

    @Test
    @DisplayName("callsign generation skips live and pending collisions")
    void callsignSkipsLiveAndPendingCollisions() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName",
                        "collide",
                        "aircraft",
                        List.of(
                                template("BASE0", 34.0, 138.0),
                                aircraftWithSpawnTime("JAL900", 100, 35.5, 139.5))),
                Map.class);
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                template("JAL901", 35.6, 139.6),
                Map.class);

        startAutoSpawn(5, 100, List.of(template("JAL1", 36.0, 140.0)), 0);
        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 6; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).contains("JAL902");
        assertThat(aircraftRepository.isAircraftExist(new Callsign("JAL901"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("JAL900"))).isFalse();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);
    }

    @Test
    @DisplayName("exhausted 900-999 range skips the slot")
    void exhaustedCallsignRangeSkipsSlot() {
        loadMinimalScenario();
        Set<String> reserved = new HashSet<>();
        for (int n = 900; n <= 999; n++) {
            reserved.add("JAL" + n);
        }
        autoSpawnScheduler.start(
                5,
                200,
                List.of(new AutoSpawnScheduler.TemplateSlot("JALTMP", cs -> {
                    throw new IllegalStateException("should not spawn");
                })),
                0,
                () -> 0L);
        autoSpawnScheduler.releaseDue(() -> true, () -> 5L, () -> 0, () -> reserved);
        assertThat(autoSpawnScheduler.snapshot().skippedCount()).isEqualTo(1);
        assertThat(autoSpawnScheduler.snapshot().spawnedCount()).isZero();
        assertThat(autoSpawnScheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(10L);
    }

    @Test
    @DisplayName("cap skip does not burst when under cap again")
    void capSkipWithoutBurst() {
        loadMinimalScenario();
        startAutoSpawn(5, 1, List.of(template("CAP1", 35.0, 139.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 16; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).isEmpty();
        ResponseEntity<Map> mid = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(((Number) mid.getBody().get("skippedCount")).intValue()).isEqualTo(3);
        assertThat(((Number) mid.getBody().get("spawnedCount")).intValue()).isZero();
        assertThat(((Number) mid.getBody().get("nextSpawnSimTimeSeconds")).longValue()).isEqualTo(20L);

        Aircraft base = aircraftRepository.findByCallsign(new Callsign("BASE0"));
        aircraftRepository.remove(base);
        assertThat(aircraftRepository.findAll()).isEmpty();

        while (sessionRecorder.currentSimTimeSeconds() < 20) {
            simulationTickScheduler.tick();
        }
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("CAP900");
        assertThat(aircraftRepository.findAll()).hasSize(1);

        simulationTickScheduler.tick();
        assertThat(aircraftRepository.findAll()).hasSize(1);
    }

    @Test
    @DisplayName("same seed yields the same template cycle of callsign prefixes")
    void seededCycleReproducible() {
        List<Map<String, Object>> templates = List.of(
                template("AAA1", 35.0, 139.0),
                template("BBB1", 35.1, 139.1),
                template("CCC1", 35.2, 139.2));

        loadMinimalScenario();
        startAutoSpawn(5, 100, templates, 99, null);
        GlobalVariables.isSimulationRunning = true;
        List<String> firstRun = spawnOrderOverTicks(16);

        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        autoSpawnScheduler.disableAndReset();
        loadMinimalScenario();
        startAutoSpawn(5, 100, templates, 99, null);
        GlobalVariables.isSimulationRunning = true;
        List<String> secondRun = spawnOrderOverTicks(16);
        assertThat(secondRun).isEqualTo(firstRun);
        assertThat(firstRun).hasSize(3);
    }

    @Test
    @DisplayName("omitted templateWeights keeps legacy status keys and seeded sequence")
    void omittedWeightsKeepsLegacyStatusAndSequence() {
        List<Map<String, Object>> templates = List.of(
                template("AAA1", 35.0, 139.0),
                template("BBB1", 35.1, 139.1),
                template("CCC1", 35.2, 139.2),
                template("DDD1", 35.3, 139.3),
                template("EEE1", 35.4, 139.4));
        loadMinimalScenario();
        startAutoSpawn(5, 100, templates, 42, null);

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).doesNotContainKey("templateWeights");
        assertThat(status.getBody()).containsEntry("templateCount", 5);
        assertThat(status.getBody()).containsEntry("seed", 42);

        GlobalVariables.isSimulationRunning = true;
        List<String> order = spawnOrderOverTicks(26);
        assertThat(order).containsExactly("BBB900", "CCC900", "DDD900", "EEE900", "AAA900");
    }

    @Test
    @DisplayName("weighted templateWeights matches exact cycle distribution and appears in status")
    void weightedCycleMatchesWeightsExactly() {
        List<Map<String, Object>> templates = List.of(
                template("AAA1", 35.0, 139.0),
                template("BBB1", 35.1, 139.1),
                template("CCC1", 35.2, 139.2));
        loadMinimalScenario();
        startAutoSpawn(5, 100, templates, 11, List.of(3, 1, 2));

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("templateCount", 3);
        assertThat(status.getBody().get("templateWeights")).isEqualTo(List.of(3, 1, 2));

        GlobalVariables.isSimulationRunning = true;
        List<String> order = spawnOrderOverTicks(31);
        assertThat(order).hasSize(6);
        assertThat(order.stream().filter(cs -> cs.startsWith("AAA")).count()).isEqualTo(3);
        assertThat(order.stream().filter(cs -> cs.startsWith("BBB")).count()).isEqualTo(1);
        assertThat(order.stream().filter(cs -> cs.startsWith("CCC")).count()).isEqualTo(2);
    }

    @Test
    @DisplayName("templateWeights validation returns 400 for mismatch, 0, 11, and null element")
    void templateWeightsValidationReturns400() {
        loadMinimalScenario();
        startAutoSpawn(5, 10, List.of(template("KEEP1", 35.0, 139.0)), 3, null);
        Map before = restTemplate.getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class).getBody();

        List<Map<String, Object>> twoTemplates =
                List.of(template("A1", 35.0, 139.0), template("B1", 35.1, 139.1));

        assertThat(startAutoSpawnRaw(5, 10, twoTemplates, 1, List.of(1)).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(startAutoSpawnRaw(5, 10, twoTemplates, 1, List.of(0, 1)).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(startAutoSpawnRaw(5, 10, twoTemplates, 1, List.of(1, 11)).getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        List<Integer> withNull = new ArrayList<>();
        withNull.add(1);
        withNull.add(null);
        ResponseEntity<Map> nullElement = startAutoSpawnRaw(5, 10, twoTemplates, 1, withNull);
        assertThat(nullElement.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        Map after = restTemplate.getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class).getBody();
        assertThat(after).containsEntry("enabled", true);
        assertThat(after).containsEntry("seed", before.get("seed"));
        assertThat(after).containsEntry("templateCount", before.get("templateCount"));
        assertThat(after).doesNotContainKey("templateWeights");
    }

    @Test
    @DisplayName("invalid start leaves state unchanged")
    void invalidStartLeavesStateUnchanged() {
        loadMinimalScenario();
        startAutoSpawn(5, 10, List.of(template("KEEP1", 35.0, 139.0)), 3);
        Map before = restTemplate.getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class).getBody();

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                Map.of(
                                        "intervalSeconds",
                                        4,
                                        "maxAircraft",
                                        10,
                                        "templates",
                                        List.of(template("X", 35.0, 139.0))),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                Map.of(
                                        "intervalSeconds",
                                        5,
                                        "maxAircraft",
                                        0,
                                        "templates",
                                        List.of(template("X", 35.0, 139.0))),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                Map.of("intervalSeconds", 5, "maxAircraft", 10, "templates", List.of()),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> missingPos = template("NOPOS", 35.0, 139.0);
        missingPos.remove("initialPosition");
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                Map.of("intervalSeconds", 5, "maxAircraft", 10, "templates", List.of(missingPos)),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        Map<String, Object> badProc = template("BADP", 35.0, 139.0);
        badProc.put("procedureId", "NOT_A_REAL_PROCEDURE");
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/scenario/auto-spawn/start",
                                Map.of("intervalSeconds", 5, "maxAircraft", 10, "templates", List.of(badProc)),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        Map after = restTemplate.getForEntity(baseUrl() + "/api/scenario/auto-spawn", Map.class).getBody();
        assertThat(after).containsEntry("enabled", true);
        assertThat(after).containsEntry("intervalSeconds", before.get("intervalSeconds"));
        assertThat(after).containsEntry("maxAircraft", before.get("maxAircraft"));
        assertThat(after).containsEntry("seed", before.get("seed"));
        assertThat(after).containsEntry("templateCount", before.get("templateCount"));
    }

    @Test
    @DisplayName("template spawnTime is ignored; first spawn follows interval from start")
    void templateSpawnTimeIgnored() {
        loadMinimalScenario();
        Map<String, Object> delayedLooking = aircraftWithSpawnTime("IGN1", 2, 35.0, 139.0);
        startAutoSpawn(5, 100, List.of(delayedLooking), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 3; i++) {
            simulationTickScheduler.tick();
            assertThat(autoCallsigns()).isEmpty();
        }
        for (int i = 0; i < 2; i++) {
            simulationTickScheduler.tick();
            assertThat(autoCallsigns()).isEmpty();
        }
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).containsExactly("IGN900");
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(6);
    }

    @Test
    @DisplayName("template callsign with no leading letters uses AUT prefix")
    void noLeadingLettersUsesAutPrefix() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("9AIR", 35.0, 139.0)), 0);
        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 6; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).containsExactly("AUT900");
    }

    @Test
    @DisplayName("start while enabled replaces config and restarts schedule from current sim time")
    void startWhileEnabledReplacesConfig() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("OLD1", 35.0, 139.0)), 0);
        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 6; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).contains("OLD900");
        GlobalVariables.isSimulationRunning = false;
        long simAtReplace = sessionRecorder.currentSimTimeSeconds();

        startAutoSpawn(5, 40, List.of(template("NEW1", 35.2, 139.2)), 9);
        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", true);
        assertThat(status.getBody()).containsEntry("maxAircraft", 40);
        assertThat(status.getBody()).containsEntry("seed", 9);
        assertThat(status.getBody()).containsEntry("spawnedCount", 0);
        assertThat(status.getBody()).containsEntry("skippedCount", 0);
        assertThat(((Number) status.getBody().get("nextSpawnSimTimeSeconds")).longValue())
                .isEqualTo(simAtReplace + 5);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 5; i++) {
            simulationTickScheduler.tick();
            assertThat(autoCallsigns()).doesNotContain("NEW900");
        }
        simulationTickScheduler.tick();
        assertThat(autoCallsigns()).contains("NEW900");
    }

    @Test
    @DisplayName("stop is idempotent; restart replaces config from current sim time")
    void stopIdempotentAndRestartReplaces() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("STP1", 35.0, 139.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 6; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).contains("STP900");

        ResponseEntity<Map> stopped = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/auto-spawn/stop", null, Map.class);
        assertThat(stopped.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(stopped.getBody()).containsEntry("enabled", false);
        assertThat(stopped.getBody().get("nextSpawnSimTimeSeconds")).isNull();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("STP900"))).isTrue();

        ResponseEntity<Map> stoppedAgain = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/auto-spawn/stop", null, Map.class);
        assertThat(stoppedAgain.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(stoppedAgain.getBody()).containsEntry("enabled", false);

        long simAtRestart = sessionRecorder.currentSimTimeSeconds();
        startAutoSpawn(5, 50, List.of(template("RST1", 35.3, 139.3)), 1);
        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", true);
        assertThat(status.getBody()).containsEntry("maxAircraft", 50);
        assertThat(status.getBody()).containsEntry("seed", 1);
        assertThat(((Number) status.getBody().get("nextSpawnSimTimeSeconds")).longValue())
                .isEqualTo(simAtRestart + 5);
        assertThat(status.getBody()).containsEntry("spawnedCount", 0);
    }

    @Test
    @DisplayName("scenario load disables and resets auto-spawn")
    void loadDisablesAndResets() {
        loadMinimalScenario();
        startAutoSpawn(5, 100, List.of(template("LOD1", 35.0, 139.0)), 0);
        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 6; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(autoCallsigns()).isNotEmpty();

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName",
                        "reload",
                        "aircraft",
                        List.of(template("NEW0", 35.4, 139.4))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> status = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/auto-spawn", Map.class);
        assertThat(status.getBody()).containsEntry("enabled", false);
        assertThat(status.getBody()).containsEntry("templateCount", 0);
        assertThat(status.getBody()).containsEntry("spawnedCount", 0);
        assertThat(status.getBody()).containsEntry("skippedCount", 0);
        assertThat(status.getBody().get("nextSpawnSimTimeSeconds")).isNull();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NEW0"))).isTrue();
        assertThat(autoCallsigns()).isEmpty();
    }

    @Test
    @DisplayName("scheduled spawns still fire while auto-spawn is enabled")
    void scheduledSpawnsStillFireWithAutoSpawnOn() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName",
                        "sched-auto",
                        "aircraft",
                        List.of(
                                template("NOW", 35.0, 139.0),
                                aircraftWithSpawnTime("LATER", 8, 35.02, 139.02))),
                Map.class);
        startAutoSpawn(5, 100, List.of(template("AUT1", 36.0, 140.0)), 0);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 9; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(aircraftRepository.isAircraftExist(new Callsign("LATER"))).isTrue();
        assertThat(autoCallsigns()).isNotEmpty();
    }

    @Test
    @DisplayName("start while paused is allowed")
    void startAllowedWhilePaused() {
        loadMinimalScenario();
        GlobalVariables.isSimulationRunning = false;
        ResponseEntity<Map> started = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/auto-spawn/start",
                Map.of(
                        "intervalSeconds",
                        5,
                        "maxAircraft",
                        10,
                        "templates",
                        List.of(template("PAU1", 35.0, 139.0)),
                        "seed",
                        0),
                Map.class);
        assertThat(started.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(started.getBody()).containsEntry("enabled", true);
        assertThat(aircraftRepository.findAll()).hasSize(1);
    }

    private void loadMinimalScenario() {
        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "auto-base", "aircraft", List.of(template("BASE0", 34.0, 138.0))),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void startAutoSpawn(
            int intervalSeconds, int maxAircraft, List<Map<String, Object>> templates, Integer seed) {
        startAutoSpawn(intervalSeconds, maxAircraft, templates, seed, null);
    }

    private void startAutoSpawn(
            int intervalSeconds,
            int maxAircraft,
            List<Map<String, Object>> templates,
            Integer seed,
            List<Integer> templateWeights) {
        ResponseEntity<Map> response =
                startAutoSpawnRaw(intervalSeconds, maxAircraft, templates, seed, templateWeights);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("enabled", true);
    }

    private ResponseEntity<Map> startAutoSpawnRaw(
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
        return restTemplate.postForEntity(baseUrl() + "/api/scenario/auto-spawn/start", body, Map.class);
    }

    private List<String> spawnOrderOverTicks(int ticks) {
        List<String> order = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < ticks; i++) {
            simulationTickScheduler.tick();
            for (String cs : autoCallsigns()) {
                if (seen.add(cs)) {
                    order.add(cs);
                }
            }
        }
        return order;
    }

    private Set<String> autoCallsigns() {
        Set<String> ignore = Set.of("BASE0", "NOW", "LATER", "NEW0");
        return aircraftRepository.findAll().stream()
                .map(Aircraft::getCallsign)
                .map(Callsign::toString)
                .filter(cs -> !ignore.contains(cs))
                .collect(Collectors.toCollection(HashSet::new));
    }

    private static Map<String, Object> template(String callsign, double lat, double lon) {
        return aircraftWithSpawnTime(callsign, null, lat, lon);
    }

    private static Map<String, Object> aircraftWithSpawnTime(
            String callsign, Integer spawnTime, double lat, double lon) {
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
        if (spawnTime != null) {
            ac.put("spawnTime", spawnTime);
        }
        return ac;
    }
}
