package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.WaypointAltitudeTargetResolver;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictAlertDto;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class QuickstartStarScenarioIntegrationTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final int CONFLICT_FREE_SIM_SECONDS = 600;
    /** Long enough for the slowest sample STAR to pass every published altitude constraint. */
    private static final int CONSTRAINT_PASS_SIM_SECONDS = 2400;
    private static final List<String> EXPECTED_PROCEDURE_IDS =
            List.of("OSHIMA1A", "AKSEL1K", "AROSA2C", "AKSEL2C", "GODIN2A");

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ProcedureCatalog procedureCatalog;

    @Autowired
    private ConflictAlertService conflictAlertService;

    @Autowired
    private MsawDetector msawDetector;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @BeforeEach
    void setUp() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
    }

    @Test
    void sampleJsonProcedureIdsExistInCatalog() throws Exception {
        JsonNode root = readQuickstartSample();
        List<String> ids = new java.util.ArrayList<>();
        for (JsonNode aircraft : root.get("aircraft")) {
            String procedureId = aircraft.get("procedureId").asText();
            ids.add(procedureId);
            assertThat(procedureCatalog.findById(procedureId))
                    .as("catalog must contain %s", procedureId)
                    .isPresent();
            assertThat(procedureCatalog.findById(procedureId).orElseThrow().isAssignablePrimary())
                    .as("%s must be assignable", procedureId)
                    .isTrue();
        }
        assertThat(ids).containsExactlyElementsOf(EXPECTED_PROCEDURE_IDS);
    }

    @Test
    void loadQuickstartSampleMapsOshimaRouteAndSeedsAtis34L() throws Exception {
        JsonNode root = readQuickstartSample();
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("aircraftCount", 5);

        AircraftBase ana101 = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("ANA101"));
        List<FlightPlanWaypoint> wps = ana101.getFlightPlan().getWaypoints();
        assertThat(wps.stream().map(FlightPlanWaypoint::getFixName).toList())
                .containsExactly(
                        "XAC", "ANZAC", "TT450", "TT451", "TT452", "TT453", "WANDA", "WEDGE", "ARLON");
        assertThat(wps.get(1).getFixName()).isEqualTo("ANZAC");
        assertThat(wps.get(1).getAltitudeConstraint()).isEqualTo(AltitudeConstraint.AT);
        assertThat(wps.get(1).getTargetAltitude().toDouble()).isEqualTo(13000.0);
        assertThat(wps.get(6).getFixName()).isEqualTo("WANDA");
        assertThat(wps.get(6).getTargetAltitude().toDouble()).isEqualTo(13000.0);
        assertThat(wps.get(7).getFixName()).isEqualTo("WEDGE");
        assertThat(wps.get(7).getTargetAltitude().toDouble()).isEqualTo(8000.0);
        assertThat(wps).allSatisfy(wp -> assertThat(wp.getTargetSpeed()).isNull());

        ResponseEntity<List> atis = restTemplate.getForEntity(baseUrl() + "/api/atis", List.class);
        assertThat(atis.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = atis.getBody();
        assertThat(rows).isNotNull();
        Map<String, Object> rjtt = rows.stream()
                .filter(r -> "RJTT".equals(r.get("airportIcao")))
                .findFirst()
                .orElseThrow();
        assertThat(rjtt.get("runwayInUse")).isEqualTo("34L");
    }

    @Test
    void defaultSampleStaysConflictMsawAndUnableFreeAndMeetsConstraintsAtFirstFlyBy()
            throws Exception {
        JsonNode root = readQuickstartSample();
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(aircraftRepository.findAll()).hasSize(5);

        Map<String, Integer> lastWaypointIndex = new HashMap<>();
        Map<String, Set<String>> expectedConstraintFixes = new HashMap<>();
        Map<String, Set<String>> metConstraintFixes = new HashMap<>();
        Map<String, Map<String, Double>> firstFlyByAltitudesFt = new HashMap<>();
        for (Aircraft aircraft : aircraftRepository.findAll()) {
            AircraftBase base = (AircraftBase) aircraft;
            String callsign = base.getCallsign().toString();
            lastWaypointIndex.put(callsign, base.getCurrentWaypointIndex());
            Set<String> constrained = new HashSet<>();
            for (FlightPlanWaypoint wp : base.getFlightPlan().getWaypoints()) {
                if (wp.hasAltitudeConstraint()
                        && wp.getAltitudeConstraint() != AltitudeConstraint.NONE
                        && wp.getTargetAltitude() != null) {
                    constrained.add(wp.getFixName());
                }
            }
            expectedConstraintFixes.put(callsign, constrained);
            metConstraintFixes.put(callsign, new HashSet<>());
            firstFlyByAltitudesFt.put(callsign, new HashMap<>());
            assertThat(base.getUnreachableAltitudeConstraintFixes())
                    .as("%s must seed with empty unreachableAltitudeConstraints", callsign)
                    .isEmpty();
        }

        GlobalVariables.isSimulationRunning = true;
        double dt = SimulationTiming.SIM_DELTA_SECONDS;
        for (int second = 0; second <= CONSTRAINT_PASS_SIM_SECONDS; second++) {
            if (second <= CONFLICT_FREE_SIM_SECONDS) {
                assertConflictAndMsawClean(second);
            }
            assertUnableAltClean(second);
            recordFirstFlyByConstraintPasses(
                    lastWaypointIndex, metConstraintFixes, firstFlyByAltitudesFt, second);

            if (allConstraintsMet(expectedConstraintFixes, metConstraintFixes)
                    && second >= CONFLICT_FREE_SIM_SECONDS) {
                break;
            }
            if (second == CONSTRAINT_PASS_SIM_SECONDS) {
                break;
            }
            for (Aircraft aircraft : aircraftRepository.findAll()) {
                AircraftBase base = (AircraftBase) aircraft;
                base.calculateNextAircraftVector(dt);
                base.calculateNextAircraftPosition(dt);
            }
        }

        for (Map.Entry<String, Set<String>> entry : expectedConstraintFixes.entrySet()) {
            assertThat(metConstraintFixes.get(entry.getKey()))
                    .as(
                            "%s must meet every published altitude constraint at first fly-by; altitudes=%s",
                            entry.getKey(),
                            firstFlyByAltitudesFt.get(entry.getKey()))
                    .containsExactlyInAnyOrderElementsOf(entry.getValue());
        }
    }

    @Test
    void loadWithUnknownProcedureIdIs404() {
        Map<String, Object> aircraft = Map.of(
                "procedureId", "NO-SUCH-STAR",
                "flightPlan", Map.of(
                        "callsign", "BAD01",
                        "departureAirport", "RJGG",
                        "arrivalAirport", "RJTT",
                        "cruiseAltitude", 14000,
                        "cruiseSpeed", 280,
                        "route", List.of()),
                "initialPosition", Map.of(
                        "latitude", 34.71225,
                        "longitude", 139.41402778,
                        "altitude", 14000,
                        "heading", 61,
                        "groundSpeed", 280,
                        "verticalSpeed", 0));
        Map<String, Object> scenario = Map.of("scenarioName", "bad", "aircraft", List.of(aircraft));

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenario, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(aircraftRepository.findAll()).isEmpty();
    }

    @Test
    void loadWithoutAtisSeedKeepsDefault16R() {
        Map<String, Object> aircraft = Map.of(
                "flightPlan", Map.of(
                        "callsign", "SCN16",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 10000,
                        "cruiseSpeed", 250,
                        "route", List.of()),
                "initialPosition", Map.of(
                        "latitude", 35.0,
                        "longitude", 139.0,
                        "altitude", 5000,
                        "heading", 90,
                        "groundSpeed", 250,
                        "verticalSpeed", 0));
        Map<String, Object> scenario = Map.of("scenarioName", "no-atis", "aircraft", List.of(aircraft));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenario, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<List> atis = restTemplate.getForEntity(baseUrl() + "/api/atis", List.class);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = atis.getBody();
        Map<String, Object> rjtt = rows.stream()
                .filter(r -> "RJTT".equals(r.get("airportIcao")))
                .findFirst()
                .orElseThrow();
        assertThat(rjtt.get("runwayInUse")).isEqualTo("16R");
    }

    private void assertConflictAndMsawClean(int simSecond) {
        // Sample remains free of CPA-predicted LOS for 600s; current-only alerts may fire
        // (geodetic now under minimum with non-positive TCPA) and are intentional for STCA training.
        List<ConflictAlertDto> predicted = conflictAlertService.getSeparationViolationAlerts().stream()
                .filter(ConflictAlertDto::conflictPredicted)
                .toList();
        assertThat(predicted)
                .as("predicted conflict/violations must stay empty at t=%ds", simSecond)
                .isEmpty();
        for (Aircraft aircraft : aircraftRepository.findAll()) {
            assertThat(msawDetector.detectAlert(aircraft))
                    .as("MSAW must stay clean for %s at t=%ds", aircraft.getCallsign(), simSecond)
                    .isNull();
        }
    }

    private void assertUnableAltClean(int simSecond) {
        for (Aircraft aircraft : aircraftRepository.findAll()) {
            AircraftBase base = (AircraftBase) aircraft;
            assertThat(base.getUnreachableAltitudeConstraintFixes())
                    .as(
                            "%s unreachableAltitudeConstraints must stay empty at t=%ds",
                            base.getCallsign(),
                            simSecond)
                    .isEmpty();
        }
    }

    private void recordFirstFlyByConstraintPasses(
            Map<String, Integer> lastWaypointIndex,
            Map<String, Set<String>> metConstraintFixes,
            Map<String, Map<String, Double>> firstFlyByAltitudesFt,
            int simSecond) {
        for (Aircraft aircraft : aircraftRepository.findAll()) {
            AircraftBase base = (AircraftBase) aircraft;
            String callsign = base.getCallsign().toString();
            int previous = lastWaypointIndex.getOrDefault(callsign, 0);
            int current = base.getCurrentWaypointIndex();
            if (current <= previous) {
                continue;
            }
            List<FlightPlanWaypoint> waypoints = base.getFlightPlan().getWaypoints();
            double altitudeFt = base.getAircraftPosition().altitude.toDouble();
            for (int i = previous; i < current && i < waypoints.size(); i++) {
                FlightPlanWaypoint wp = waypoints.get(i);
                if (!wp.hasAltitudeConstraint()
                        || wp.getAltitudeConstraint() == AltitudeConstraint.NONE
                        || wp.getTargetAltitude() == null) {
                    continue;
                }
                assertThat(WaypointAltitudeTargetResolver.meetsPublishedConstraint(wp, altitudeFt))
                        .as(
                                "%s must meet %s %s %.0f at first fly-by (t=%ds alt=%.1f)",
                                callsign,
                                wp.getFixName(),
                                wp.getAltitudeConstraint(),
                                wp.getTargetAltitude().toDouble(),
                                simSecond,
                                altitudeFt)
                        .isTrue();
                metConstraintFixes.get(callsign).add(wp.getFixName());
                firstFlyByAltitudesFt.get(callsign).put(wp.getFixName(), altitudeFt);
            }
            lastWaypointIndex.put(callsign, current);
        }
    }

    private static boolean allConstraintsMet(
            Map<String, Set<String>> expected, Map<String, Set<String>> met) {
        for (Map.Entry<String, Set<String>> entry : expected.entrySet()) {
            if (!met.getOrDefault(entry.getKey(), Set.of()).containsAll(entry.getValue())) {
                return false;
            }
        }
        return true;
    }

    private JsonNode readQuickstartSample() throws Exception {
        Path docsCopy = Path.of("docs/test-data/quickstart-arrival-sample.json");
        Path frontendCopy = Path.of("../Frontend/data/quickstart-arrival-sample.json")
                .toAbsolutePath()
                .normalize();
        Path path = Files.isRegularFile(docsCopy) ? docsCopy : frontendCopy;
        assertThat(path).as("quickstart sample JSON must exist at %s", path).isRegularFile();
        return OBJECT_MAPPER.readTree(Files.readString(path));
    }
}
