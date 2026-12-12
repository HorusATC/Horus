package jp.ac.tohoku.qse.takahashi.AtcSimulator;
import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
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
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.departure.InitialClimbGeometry;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictAlertDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class QuickstartDepartureScenarioIntegrationTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final int CONFLICT_FREE_SIM_SECONDS = 600;
    private static final int CONSTRAINT_PASS_SIM_SECONDS = 900;
    private static final List<String> EXPECTED_PROCEDURE_IDS = List.of("VAMOS4.RWY34L_34R");
    private static final List<String> EXPECTED_TRANSITION_IDS = List.of("VAMOS4.TATEYAMA");
    private static final List<String> EXPECTED_ROUTE =
            List.of("TT502", "LOCUP", "VAMOS", "UTIBO");
    private static final double START_DISTANCE_TOLERANCE_NM = 0.1;
    private static final double START_ALTITUDE_TOLERANCE_FT = 1.0;
    private static final double START_HEADING_TOLERANCE_DEG = 0.5;
    private static final double VA_ALTITUDE_FT = 700.0;
    private static final double VA_TURN_WINDOW_FT = 150.0;

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ProcedureCatalog procedureCatalog;

    @Autowired
    private RunwayCatalog runwayCatalog;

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
    void sampleJsonProcedureIdsExistInCatalogAndExcludeVisip() throws Exception {
        JsonNode root = readDepartureSample();
        List<String> procedureIds = new ArrayList<>();
        List<String> transitionIds = new ArrayList<>();
        for (JsonNode aircraft : root.get("aircraft")) {
            String procedureId = aircraft.get("procedureId").asText();
            assertThat(procedureId).isNotEqualTo("VISIP1");
            procedureIds.add(procedureId);
            assertThat(procedureCatalog.findById(procedureId))
                    .as("catalog must contain %s", procedureId)
                    .isPresent();
            assertThat(procedureCatalog.findById(procedureId).orElseThrow().isAssignablePrimary())
                    .as("%s must be assignable", procedureId)
                    .isTrue();
            String transitionId = aircraft.get("transitionId").asText();
            transitionIds.add(transitionId);
            assertThat(procedureCatalog.findById(transitionId)).isPresent();
            assertThat(aircraft.has("depart")).isTrue();
            assertThat(aircraft.get("depart").get("runwayDesignator").asText()).isEqualTo("34L");
            assertThat(aircraft.get("depart").get("climbAltitudeFt").asInt()).isEqualTo(9000);
        }
        assertThat(procedureIds).containsExactlyElementsOf(EXPECTED_PROCEDURE_IDS);
        assertThat(transitionIds).containsExactlyElementsOf(EXPECTED_TRANSITION_IDS);
    }

    @Test
    void loadDepartureSamplePlacesJal900On34LWithDepartAndVamosRoute() throws Exception {
        JsonNode root = readDepartureSample();
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("aircraftCount", 1);

        AircraftBase jal900 = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("JAL900"));
        var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
        var dep = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
        double startAlt = InitialClimbGeometry.startAltitudeFt(dep.startElevationFt());
        double distanceNm = GeodeticUtils.calculateHorizontalDistance(
                jal900.getAircraftPosition(),
                new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition(
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude(
                                dep.startLatitude()),
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude(
                                dep.startLongitude()),
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude(
                                0.0)));
        assertThat(distanceNm).isLessThanOrEqualTo(START_DISTANCE_TOLERANCE_NM);
        assertThat(jal900.getAircraftPosition().altitude.toDouble())
                .isCloseTo(startAlt, org.assertj.core.data.Offset.offset(START_ALTITUDE_TOLERANCE_FT));
        assertThat(jal900.getAircraftVector().heading.toDouble())
                .isCloseTo(
                        dep.runwayHeadingDeg(),
                        org.assertj.core.data.Offset.offset(START_HEADING_TOLERANCE_DEG));
        assertThat(jal900.isInitialClimbActive()).isTrue();
        assertThat(jal900.getUnreachableAltitudeConstraintFixes()).isEmpty();

        List<FlightPlanWaypoint> wps = jal900.getFlightPlan().getWaypoints();
        assertThat(wps.stream().map(FlightPlanWaypoint::getFixName).toList())
                .containsExactlyElementsOf(EXPECTED_ROUTE);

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
    void departureSampleClimbsTurnsFollowsSidMeetsConstraintsAndStaysClean() throws Exception {
        JsonNode root = readDepartureSample();
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(aircraftRepository.findAll()).hasSize(1);

        AircraftBase jal900 = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("JAL900"));
        Set<String> expectedConstraintFixes = new HashSet<>();
        for (FlightPlanWaypoint wp : jal900.getFlightPlan().getWaypoints()) {
            if (wp.hasAltitudeConstraint()
                    && wp.getAltitudeConstraint() != AltitudeConstraint.NONE
                    && wp.getTargetAltitude() != null) {
                expectedConstraintFixes.add(wp.getFixName());
            }
        }
        assertThat(expectedConstraintFixes).contains("LOCUP", "VAMOS");

        Map<String, Double> firstFlyByAltitudesFt = new HashMap<>();
        Set<String> metConstraintFixes = new HashSet<>();
        int lastWaypointIndex = jal900.getCurrentWaypointIndex();
        boolean sawVaTurnWithoutLevelOff = false;
        double previousAltitude = jal900.getAircraftPosition().altitude.toDouble();
        Double altitudeAtVaTurn = null;

        GlobalVariables.isSimulationRunning = true;
        double dt = SimulationTiming.SIM_DELTA_SECONDS;
        for (int second = 0; second <= CONSTRAINT_PASS_SIM_SECONDS; second++) {
            if (second <= CONFLICT_FREE_SIM_SECONDS) {
                assertConflictAndMsawClean(second);
            }
            assertUnableAltClean(second);

            AircraftBase ac = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("JAL900"));
            double altitude = ac.getAircraftPosition().altitude.toDouble();
            assertThat(altitude)
                    .as("must not level off at VA 700 ft (t=%ds alt=%.1f)", second, altitude)
                    .satisfiesAnyOf(
                            a -> assertThat(a).isLessThan(VA_ALTITUDE_FT - 1.0),
                            a -> assertThat(a).isGreaterThan(VA_ALTITUDE_FT + 1.0),
                            a -> assertThat(ac.getInstructedVector().instructedAltitude.toDouble())
                                    .isGreaterThan(VA_ALTITUDE_FT + 500.0));

            if (!sawVaTurnWithoutLevelOff
                    && altitude >= VA_ALTITUDE_FT
                    && !ac.isInitialClimbActive()
                    && ac.getNavigationMode()
                            == jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan
                                    .NavigationMode.FLIGHT_PLAN) {
                assertThat(altitude)
                        .as("SID handback should occur near VA altitude")
                        .isLessThan(VA_ALTITUDE_FT + VA_TURN_WINDOW_FT);
                assertThat(altitude).isGreaterThanOrEqualTo(previousAltitude - 5.0);
                sawVaTurnWithoutLevelOff = true;
                altitudeAtVaTurn = altitude;
            }

            int current = ac.getCurrentWaypointIndex();
            if (current > lastWaypointIndex) {
                List<FlightPlanWaypoint> waypoints = ac.getFlightPlan().getWaypoints();
                for (int i = lastWaypointIndex; i < current && i < waypoints.size(); i++) {
                    FlightPlanWaypoint wp = waypoints.get(i);
                    if (!wp.hasAltitudeConstraint()
                            || wp.getAltitudeConstraint() == AltitudeConstraint.NONE
                            || wp.getTargetAltitude() == null) {
                        continue;
                    }
                    assertThat(WaypointAltitudeTargetResolver.meetsPublishedConstraint(wp, altitude))
                            .as(
                                    "JAL900 must meet %s %s %.0f at first fly-by (t=%ds alt=%.1f)",
                                    wp.getFixName(),
                                    wp.getAltitudeConstraint(),
                                    wp.getTargetAltitude().toDouble(),
                                    second,
                                    altitude)
                            .isTrue();
                    metConstraintFixes.add(wp.getFixName());
                    firstFlyByAltitudesFt.put(wp.getFixName(), altitude);
                }
                lastWaypointIndex = current;
            }

            previousAltitude = altitude;
            if (metConstraintFixes.containsAll(expectedConstraintFixes)
                    && sawVaTurnWithoutLevelOff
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

        assertThat(sawVaTurnWithoutLevelOff)
                .as("VA handback/turn without level-off must occur (altAtVa=%s)", altitudeAtVaTurn)
                .isTrue();
        assertThat(metConstraintFixes)
                .as("first fly-by altitudes=%s", firstFlyByAltitudesFt)
                .containsAll(expectedConstraintFixes);
        assertThat(lastWaypointIndex).isGreaterThanOrEqualTo(EXPECTED_ROUTE.indexOf("VAMOS"));
    }

    private void assertConflictAndMsawClean(int simSecond) {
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

    private JsonNode readDepartureSample() throws Exception {
        Path docsCopy = Path.of("docs/test-data/quickstart-departure-sample.json");
        Path frontendCopy = Path.of("../Frontend/data/quickstart-departure-sample.json")
                .toAbsolutePath()
                .normalize();
        Path path = Files.isRegularFile(docsCopy) ? docsCopy : frontendCopy;
        assertThat(path).as("departure sample JSON must exist at %s", path).isRegularFile();
        return OBJECT_MAPPER.readTree(Files.readString(path));
    }
}
