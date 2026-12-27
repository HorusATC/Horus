package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTickScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScheduledScenarioSpawnIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ScenarioSpawnScheduler scenarioSpawnScheduler;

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
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
        scenarioSpawnScheduler.clearAndSchedule(List.of());
        simulationTickScheduler.reschedule();
    }

    @Test
    @DisplayName("null and 0 spawnTime are immediate; response counts match")
    void load_immediateNullAndZero() {
        var scenario = Map.of(
                "scenarioName", "immediate",
                "aircraft", List.of(
                        aircraft("IMM0", null, 35.0, 139.0),
                        aircraft("IMM1", 0, 35.01, 139.01)));

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenario, Map.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("aircraftCount", 2);
        assertThat(response.getBody()).containsEntry("spawnedCount", 2);
        assertThat(response.getBody()).containsEntry("scheduledCount", 0);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("IMM0"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("IMM1"))).isTrue();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();
    }

    @Test
    @DisplayName("mixed immediate and delayed: counts and GET /scheduled")
    void load_mixedImmediateAndDelayed() {
        var scenario = Map.of(
                "scenarioName", "mixed",
                "aircraft", List.of(
                        aircraft("NOW", 0, 35.0, 139.0),
                        aircraft("LATER", 8, 35.02, 139.02)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenario, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("aircraftCount", 2);
        assertThat(load.getBody()).containsEntry("spawnedCount", 1);
        assertThat(load.getBody()).containsEntry("scheduledCount", 1);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NOW"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("LATER"))).isFalse();

        ResponseEntity<Map> scheduled = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/scheduled", Map.class);
        assertThat(scheduled.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(scheduled.getBody()).containsEntry("simTimeSeconds", 0);
        assertThat(scheduled.getBody()).containsEntry("scheduledCount", 1);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> items = (List<Map<String, Object>>) scheduled.getBody().get("scheduled");
        assertThat(items).hasSize(1);
        assertThat(items.get(0)).containsEntry("callsign", "LATER");
        assertThat(items.get(0)).containsEntry("spawnTime", 8);
        assertThat(items.get(0)).containsEntry("remainingSeconds", 8);
    }

    @Test
    @DisplayName("all-delayed scenario: spawnedCount=0, scheduledCount=N")
    void load_allDelayed() {
        var scenario = Map.of(
                "scenarioName", "all-delayed",
                "aircraft", List.of(
                        aircraft("D1", 3, 35.0, 139.0),
                        aircraft("D2", 6, 35.01, 139.01)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenario, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("aircraftCount", 2);
        assertThat(load.getBody()).containsEntry("spawnedCount", 0);
        assertThat(load.getBody()).containsEntry("scheduledCount", 2);
        assertThat(aircraftRepository.findAll()).isEmpty();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("spawnTime = 1 is accepted as scheduled; spawnTime = 86400 is accepted as scheduled")
    void load_acceptsBoundarySpawnTimes() {
        ResponseEntity<Map> minBound = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "bound-min",
                        "aircraft", List.of(aircraft("BOUND1", 1, 35.0, 139.0))),
                Map.class);
        assertThat(minBound.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(minBound.getBody()).containsEntry("spawnedCount", 0);
        assertThat(minBound.getBody()).containsEntry("scheduledCount", 1);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("BOUND1"))).isFalse();
        assertThat(scenarioSpawnScheduler.snapshot().get(0).spawnTime()).isEqualTo(1);

        ResponseEntity<Map> maxBound = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "bound-max",
                        "aircraft", List.of(aircraft("BOUNDMAX", 86400, 35.1, 139.1))),
                Map.class);
        assertThat(maxBound.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(maxBound.getBody()).containsEntry("spawnedCount", 0);
        assertThat(maxBound.getBody()).containsEntry("scheduledCount", 1);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("BOUNDMAX"))).isFalse();
        assertThat(scenarioSpawnScheduler.snapshot().get(0).spawnTime()).isEqualTo(86400);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("BOUND1"))).isFalse();
    }

    @Test
    @DisplayName("spawnTime < 0 returns 400 and leaves airspace + pending untouched")
    void load_rejectsNegativeSpawnTimeWithoutMutation() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "keep",
                        "aircraft", List.of(
                                aircraft("KEEP", 0, 35.0, 139.0),
                                aircraft("PEND", 12, 35.1, 139.1))),
                Map.class);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP"))).isTrue();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);

        ResponseEntity<Map> bad = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "bad-neg",
                        "aircraft", List.of(aircraft("NEG", -1, 35.2, 139.2))),
                Map.class);

        assertThat(bad.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NEG"))).isFalse();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);
        assertThat(scenarioSpawnScheduler.snapshot().get(0).callsign()).isEqualTo("PEND");
    }

    @Test
    @DisplayName("spawnTime > 86400 returns 400 and leaves airspace + pending untouched")
    void load_rejectsSpawnTimeAboveCapWithoutMutation() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "keep-hi",
                        "aircraft", List.of(
                                aircraft("KEEP2", 0, 35.0, 139.0),
                                aircraft("PEND2", 15, 35.1, 139.1))),
                Map.class);

        ResponseEntity<Map> bad = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "bad-hi",
                        "aircraft", List.of(aircraft("HI", 86401, 35.2, 139.2))),
                Map.class);

        assertThat(bad.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("KEEP2"))).isTrue();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);
        assertThat(scenarioSpawnScheduler.snapshot().get(0).callsign()).isEqualTo("PEND2");
    }

    @Test
    @DisplayName("duplicate callsign across immediate and delayed returns 400 without mutation")
    void load_rejectsDuplicateAcrossImmediateAndDelayed() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "prior", "aircraft", List.of(aircraft("PRIOR", 0, 35.0, 139.0))),
                Map.class);

        ResponseEntity<Map> bad = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "dup",
                        "aircraft", List.of(
                                aircraft("SAME", 0, 35.0, 139.0),
                                aircraft("SAME", 5, 35.1, 139.1))),
                Map.class);

        assertThat(bad.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(String.valueOf(bad.getBody().get("message"))).contains("Duplicate callsign");
        assertThat(aircraftRepository.isAircraftExist(new Callsign("PRIOR"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SAME"))).isFalse();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();
    }

    @Test
    @DisplayName("ticks spawn at exact spawnTime; remainingSeconds counts down; pause holds queue")
    void ticks_spawnAtExactTimeAndPauseHolds() {
        // releaseDueSpawns runs at the start of a tick with simTime == spawnTime, then recordTick
        // records that same simTime (matching immediate spawns recorded at t = 0 on the first tick).
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "tick-spawn",
                        "aircraft", List.of(
                                aircraft("T0", 0, 35.0, 139.0),
                                aircraft("T3", 3, 35.03, 139.03),
                                aircraft("T5", 5, 35.05, 139.05))),
                Map.class);

        GlobalVariables.isSimulationRunning = true;
        // 3 ticks → simTime=3; T3 not released until the tick that starts at simTime=3
        for (int i = 0; i < 3; i++) {
            simulationTickScheduler.tick();
        }
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(3);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T3"))).isFalse();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T5"))).isFalse();

        ResponseEntity<Map> beforeT3 = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/scheduled", Map.class);
        assertThat(beforeT3.getBody()).containsEntry("simTimeSeconds", 3);
        assertThat(beforeT3.getBody()).containsEntry("scheduledCount", 2);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> beforeItems =
                (List<Map<String, Object>>) beforeT3.getBody().get("scheduled");
        assertThat(beforeItems.get(0)).containsEntry("callsign", "T3");
        assertThat(beforeItems.get(0)).containsEntry("remainingSeconds", 0);
        assertThat(beforeItems.get(1)).containsEntry("callsign", "T5");
        assertThat(beforeItems.get(1)).containsEntry("remainingSeconds", 2);

        simulationTickScheduler.tick(); // starts at simTime=3 → releases T3, records @3, simTime=4
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(4);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T3"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T5"))).isFalse();

        ResponseEntity<Map> mid = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/scheduled", Map.class);
        assertThat(mid.getBody()).containsEntry("simTimeSeconds", 4);
        assertThat(mid.getBody()).containsEntry("scheduledCount", 1);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> midItems = (List<Map<String, Object>>) mid.getBody().get("scheduled");
        assertThat(midItems.get(0)).containsEntry("remainingSeconds", 1);

        GlobalVariables.isSimulationRunning = false;
        simulationTickScheduler.tick();
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(4);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T5"))).isFalse();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick(); // simTime 4→5
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T5"))).isFalse();
        simulationTickScheduler.tick(); // starts at 5 → releases T5, simTime=6
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(6);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("T5"))).isTrue();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();

        ResponseEntity<Map> empty = restTemplate.getForEntity(
                baseUrl() + "/api/scenario/scheduled", Map.class);
        assertThat(empty.getBody()).containsEntry("scheduledCount", 0);
        assertThat((List<?>) empty.getBody().get("scheduled")).isEmpty();
    }

    @Test
    @DisplayName("same-spawnTime entries release in scenario order")
    void ticks_sameSpawnTimeUsesScenarioOrder() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "order",
                        "aircraft", List.of(
                                aircraft("SECOND", 2, 35.1, 139.1),
                                aircraft("FIRST", 2, 35.2, 139.2))),
                Map.class);

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick(); // 0→1
        simulationTickScheduler.tick(); // 1→2
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SECOND"))).isFalse();
        simulationTickScheduler.tick(); // starts at 2 → releases both in scenario order

        assertThat(aircraftRepository.isAircraftExist(new Callsign("SECOND"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("FIRST"))).isTrue();
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(3);
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();
    }

    @Test
    @DisplayName("reload clears prior pending queue")
    void reload_clearsPriorPending() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "old",
                        "aircraft", List.of(aircraft("OLD", 20, 35.0, 139.0))),
                Map.class);
        assertThat(scenarioSpawnScheduler.scheduledCount()).isEqualTo(1);

        ResponseEntity<Map> reload = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "new",
                        "aircraft", List.of(aircraft("NEW", 0, 35.1, 139.1))),
                Map.class);
        assertThat(reload.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reload.getBody()).containsEntry("scheduledCount", 0);
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("OLD"))).isFalse();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("NEW"))).isTrue();
    }

    @Test
    @DisplayName("callsign collision at spawn time is skipped; later scheduled still spawn")
    void tick_skipsConflictAndContinues() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "conflict",
                        "aircraft", List.of(
                                aircraft("COLLIDE", 2, 35.0, 139.0),
                                aircraft("AFTER", 2, 35.1, 139.1))),
                Map.class);

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                aircraft("COLLIDE", null, 35.5, 139.5),
                Map.class);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("COLLIDE"))).isTrue();

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick();
        simulationTickScheduler.tick();
        simulationTickScheduler.tick(); // starts at simTime=2

        assertThat(aircraftRepository.isAircraftExist(new Callsign("AFTER"))).isTrue();
        assertThat(scenarioSpawnScheduler.scheduledCount()).isZero();
    }

    @Test
    @DisplayName("delayed spawn with procedureId and depart applies DEPART at spawn time")
    void delayed_procedureAndDepart() {
        Map<String, Object> ac = new HashMap<>();
        ac.put("spawnTime", 2);
        ac.put("procedureId", "VAMOS4.RWY34L_34R");
        ac.put("transitionId", "VAMOS4.TATEYAMA");
        ac.put(
                "depart",
                Map.of(
                        "airportIcao", "RJTT",
                        "runwayDesignator", "34L",
                        "climbAltitudeFt", 9000));
        ac.put(
                "flightPlan",
                Map.of(
                        "callsign", "JAL901",
                        "aircraftType", "B787",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJBB",
                        "cruiseAltitude", 9000,
                        "cruiseSpeed", 250,
                        "route", List.of()));
        ac.put(
                "initialPosition",
                Map.of(
                        "latitude", 35.5366,
                        "longitude", 139.78566944,
                        "altitude", 53,
                        "heading", 330,
                        "groundSpeed", 180,
                        "verticalSpeed", 0));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "depart-delay", "aircraft", List.of(ac)),
                Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("spawnedCount", 0);
        assertThat(load.getBody()).containsEntry("scheduledCount", 1);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("JAL901"))).isFalse();

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick();
        simulationTickScheduler.tick();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("JAL901"))).isFalse();
        simulationTickScheduler.tick(); // starts at simTime=2

        assertThat(aircraftRepository.isAircraftExist(new Callsign("JAL901"))).isTrue();
        AircraftBase jal = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("JAL901"));
        assertThat(jal.isInitialClimbActive()).isTrue();
        assertThat(jal.getFlightPlan().getWaypoints()).isNotEmpty();
    }

    @Test
    @DisplayName("session report distinctAircraftCount includes delayed spawns after ticks")
    void sessionReport_countsDelayedSpawns() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "report",
                        "aircraft", List.of(
                                aircraft("R0", 0, 35.0, 139.0),
                                aircraft("R2", 2, 35.02, 139.02))),
                Map.class);

        GlobalVariables.isSimulationRunning = true;
        simulationTickScheduler.tick();
        simulationTickScheduler.tick();
        simulationTickScheduler.tick(); // releases R2 at simTime=2, then simTime=3

        ResponseEntity<Map> report = restTemplate.getForEntity(
                baseUrl() + "/api/session/report", Map.class);
        assertThat(report.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(((Number) report.getBody().get("distinctAircraftCount")).longValue()).isEqualTo(2L);
        assertThat(((Number) report.getBody().get("simTimeSeconds")).longValue()).isEqualTo(3L);
    }

    @Test
    @DisplayName("1 tick advances 1 sim second regardless of wall speed multiplier path")
    void tick_isOneSimSecond() {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "speed-indep",
                        "aircraft", List.of(aircraft("S4", 4, 35.0, 139.0))),
                Map.class);

        GlobalVariables.isSimulationRunning = true;
        for (int i = 0; i < 4; i++) {
            assertThat(aircraftRepository.isAircraftExist(new Callsign("S4"))).isFalse();
            simulationTickScheduler.tick();
        }
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(4);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("S4"))).isFalse();
        simulationTickScheduler.tick(); // starts at simTime=4
        assertThat(sessionRecorder.currentSimTimeSeconds()).isEqualTo(5);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("S4"))).isTrue();
    }

    private static Map<String, Object> aircraft(String callsign, Integer spawnTime, double lat, double lon) {
        Map<String, Object> ac = new HashMap<>();
        ac.put(
                "flightPlan",
                Map.of(
                        "callsign", callsign,
                        "aircraftType", "B738",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 10000,
                        "cruiseSpeed", 300,
                        "route", List.of()));
        ac.put(
                "initialPosition",
                Map.of(
                        "latitude", lat,
                        "longitude", lon,
                        "altitude", 10000,
                        "heading", 90,
                        "groundSpeed", 300,
                        "verticalSpeed", 0));
        if (spawnTime != null) {
            ac.put("spawnTime", spawnTime);
        }
        return ac;
    }
}
