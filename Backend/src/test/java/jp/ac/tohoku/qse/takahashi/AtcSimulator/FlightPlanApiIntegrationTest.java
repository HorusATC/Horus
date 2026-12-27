package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.*;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class FlightPlanApiIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private AircraftRepository aircraftRepository;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private TestRestTemplate restTemplate;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    private Map<String, Object> defaultInitialPosition() {
        return Map.of(
                "latitude", 35.0,
                "longitude", 139.0,
                "altitude", 5000,
                "heading", 90,
                "groundSpeed", 250,
                "verticalSpeed", 0
        );
    }

    private void spawnWithFlightPlan(String callsign, List<Map<String, Object>> route) {
        var flightPlan = Map.of(
                "callsign", callsign,
                "cruiseAltitude", 35000,
                "cruiseSpeed", 450,
                "route", route
        );
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                Map.of("flightPlan", flightPlan, "initialPosition", defaultInitialPosition()),
                Map.class
        );
    }

    private void spawnWithSingleWaypointFlightPlan(String callsign, String fixName) {
        spawnWithFlightPlan(
                callsign,
                List.of(Map.of("fix", fixName, "action", "CONTINUE"))
        );
    }

    private static Stream<Arguments> holdTurnCases() {
        return Stream.of(
                Arguments.of("RIGHT", HttpStatus.OK, true, "HOLDING"),
                Arguments.of("LEFT", HttpStatus.OK, true, "HOLDING")
        );
    }

    @BeforeEach
    void setUp() {
        simulationState.pause();
    }

    @AfterEach
    void tearDown() {
        simulationState.pause();
        aircraftRepository.clear();
    }

    @Test
    @DisplayName("POST /api/aircraft/spawn-with-flightplan spawns aircraft with flight plan")
    void spawnWithFlightPlan_createsAircraft() {
        var flightPlan = Map.of(
                "callsign", "FPAPI01",
                "aircraftType", "B738",
                "departureAirport", "RJTT",
                "arrivalAirport", "RJOO",
                "cruiseAltitude", 35000,
                "cruiseSpeed", 450,
                "route", List.of(
                        Map.of("fix", "ABENO", "action", "CONTINUE"),
                        Map.of("fix", "MAIKO", "action", "CONTINUE")
                )
        );
        var initialPosition = Map.of(
                "latitude", 35.0,
                "longitude", 139.0,
                "altitude", 5000,
                "heading", 90,
                "groundSpeed", 250,
                "verticalSpeed", 0
        );
        var body = Map.of("flightPlan", flightPlan, "initialPosition", initialPosition);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                body,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("callsign", "FPAPI01");
        assertThat(aircraftRepository.isAircraftExist(new Callsign("FPAPI01"))).isTrue();
    }

    @Test
    @DisplayName("GET /api/aircraft/{callsign}/flightplan returns flight plan status")
    void getFlightPlan_returnsStatus() {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.getForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/flightplan",
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsKey("callsign");
        assertThat(response.getBody()).containsKey("navigationMode");
        assertThat(response.getBody()).containsKey("remainingWaypoints");
    }

    @Test
    @DisplayName("POST /api/aircraft/{callsign}/direct-to applies direct to")
    void directTo_appliesInstruction() {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/direct-to",
                Map.of("fixName", "ABENO", "resumeFlightPlan", false),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("targetFix", "ABENO");
    }

    @Test
    @DisplayName("POST /api/scenario/load succeeds with multiple aircraft")
    void loadScenario_successWithMultipleAircraft() {
        var ac1 = Map.of(
                "flightPlan", Map.of(
                        "callsign", "SCN01",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route", List.<Map<String, Object>>of()
                ),
                "initialPosition", Map.of(
                        "latitude", 35.0, "longitude", 139.0, "altitude", 5000,
                        "heading", 90, "groundSpeed", 250, "verticalSpeed", 0
                )
        );
        var ac2 = Map.of(
                "flightPlan", Map.of(
                        "callsign", "SCN02",
                        "departureAirport", "RJAA",
                        "arrivalAirport", "RJTT",
                        "cruiseAltitude", 36000,
                        "cruiseSpeed", 460,
                        "route", List.<Map<String, Object>>of()
                ),
                "initialPosition", Map.of(
                        "latitude", 35.01, "longitude", 139.01, "altitude", 5100,
                        "heading", 180, "groundSpeed", 260, "verticalSpeed", 0
                )
        );
        var scenario = Map.of(
                "scenarioName", "Test Scenario",
                "aircraft", List.of(ac1, ac2)
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenario,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("aircraftCount", 2);
        assertThat(response.getBody()).containsEntry("scenarioName", "Test Scenario");
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SCN01"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SCN02"))).isTrue();
    }

    @Test
    @DisplayName("POST /api/scenario/load does not start simulation; isSimulationRunning remains false")
    void loadScenario_doesNotStartSimulation() {
        var ac = Map.of(
                "flightPlan", Map.of(
                        "callsign", "NOSIM01",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route", List.<Map<String, Object>>of()
                ),
                "initialPosition", Map.of(
                        "latitude", 35.0, "longitude", 139.0, "altitude", 5000,
                        "heading", 90, "groundSpeed", 250, "verticalSpeed", 0
                )
        );
        var scenario = Map.of(
                "scenarioName", "No Auto-Start Test",
                "aircraft", List.of(ac)
        );

        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenario, Map.class);

        ResponseEntity<Map> statusResponse = restTemplate.getForEntity(
                baseUrl() + "/simulation/status", Map.class);

        assertThat(statusResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(statusResponse.getBody()).containsEntry("isSimulationRunning", false);
    }

    @Test
    @DisplayName("POST /api/scenario/load returns 400 when aircraft array is empty")
    void loadScenario_returns400_whenAircraftEmpty() {
        var scenario = Map.of(
                "scenarioName", "Empty",
                "aircraft", List.of()
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenario,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
    }

    @Test
    @DisplayName("POST /api/scenario/load returns 400 on duplicate callsign")
    void loadScenario_returns400_onDuplicateCallsign() {
        var ac = Map.of(
                "flightPlan", Map.of(
                        "callsign", "DUP01",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route", List.<Map<String, Object>>of()
                ),
                "initialPosition", Map.of(
                        "latitude", 35.0, "longitude", 139.0, "altitude", 5000,
                        "heading", 90, "groundSpeed", 250, "verticalSpeed", 0
                )
        );
        var scenario = Map.of(
                "scenarioName", "Duplicate Test",
                "aircraft", List.of(ac, ac)
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenario,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(String.valueOf(response.getBody().get("message"))).contains("Duplicate callsign");
    }

    @Test
    @DisplayName("POST /api/scenario/load skips aircraft without initialPosition")
    void loadScenario_skipsAircraftWithoutInitialPosition() {
        var acValid = Map.of(
                "flightPlan", Map.of(
                        "callsign", "SKIPVALID",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route", List.<Map<String, Object>>of()
                ),
                "initialPosition", Map.of(
                        "latitude", 35.0, "longitude", 139.0, "altitude", 5000,
                        "heading", 90, "groundSpeed", 250, "verticalSpeed", 0
                )
        );
        // Map.of() rejects null; HashMap is required for initialPosition: null
        var acNoPos = new HashMap<String, Object>();
        acNoPos.put("flightPlan", Map.of(
                "callsign", "SKIPNULL",
                "departureAirport", "RJTT",
                "arrivalAirport", "RJAA",
                "cruiseAltitude", 35000,
                "cruiseSpeed", 450,
                "route", List.<Map<String, Object>>of()
        ));
        acNoPos.put("initialPosition", null);
        var scenario = Map.of(
                "scenarioName", "Skip Test",
                "aircraft", List.of(acValid, acNoPos)
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenario,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("aircraftCount", 1);
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SKIPVALID"))).isTrue();
        assertThat(aircraftRepository.isAircraftExist(new Callsign("SKIPNULL"))).isFalse();
    }

    @Test
    @DisplayName("POST /api/scenario/load returns 400 when fix in route does not exist")
    void loadScenario_returns400_whenFixNotFound() {
        var ac = Map.of(
                "flightPlan", Map.of(
                        "callsign", "BADFIX01",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route", List.of(Map.of("fix", "NONEXISTENT_WAYPOINT_XYZ", "action", "CONTINUE"))
                ),
                "initialPosition", Map.of(
                        "latitude", 35.0, "longitude", 139.0, "altitude", 5000,
                        "heading", 90, "groundSpeed", 250, "verticalSpeed", 0
                )
        );
        var scenario = Map.of(
                "scenarioName", "Bad Fix Test",
                "aircraft", List.of(ac)
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenario,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(String.valueOf(response.getBody().get("message"))).contains("Fix not found");
    }

    @Test
    @DisplayName("POST /api/aircraft/{callsign}/flightplan assigns flight plan to existing aircraft")
    void assignFlightPlan_toExistingAircraft() {
        spawnWithSingleWaypointFlightPlan("ASGN01", "ABENO");

        var assignBody = Map.of(
                "callsign", "ASGN01",
                "aircraftType", "B738",
                "departureAirport", "RJTT",
                "arrivalAirport", "RJOO",
                "cruiseAltitude", 36000,
                "cruiseSpeed", 460,
                "route", List.of(
                        Map.of("fix", "ABENO", "action", "CONTINUE"),
                        Map.of("fix", "MAIKO", "action", "CONTINUE")
                )
        );
        ResponseEntity<Map> assignResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ASGN01/flightplan",
                assignBody,
                Map.class
        );

        assertThat(assignResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(assignResp.getBody()).containsEntry("success", true);

        ResponseEntity<Map> getResp = restTemplate.getForEntity(
                baseUrl() + "/api/aircraft/ASGN01/flightplan", Map.class);
        assertThat(getResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<String> remaining = (List<String>) getResp.getBody().get("remainingWaypoints");
        assertThat(remaining).as("route should include MAIKO after assign").contains("MAIKO");
    }

    @Test
    @DisplayName("POST /api/aircraft/{callsign}/resume-navigation applies resume")
    void resumeNavigation_appliesInstruction() {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/resume-navigation",
                null,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("navigationMode", "FLIGHT_PLAN");
    }

    @ParameterizedTest(name = "turnDirection={0} -> status={1}")
    @MethodSource("holdTurnCases")
    @DisplayName("POST /api/aircraft/{callsign}/hold validates turn direction")
    void holdAtFix_validatesTurnDirection(
            String turnDirection,
            HttpStatus expectedStatus,
            boolean expectedSuccess,
            String expectedNavigationMode
    ) {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/hold",
                Map.of("fixName", "ABENO", "turnDirection", turnDirection),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(expectedStatus);
        assertThat(response.getBody()).containsEntry("success", expectedSuccess);
        if (expectedNavigationMode != null) {
            assertThat(response.getBody()).containsEntry("navigationMode", expectedNavigationMode);
            assertThat(response.getBody()).containsEntry("turnDirection", turnDirection);
        }
    }

    @Test
    @DisplayName("POST /api/aircraft/{callsign}/hold accepts LEFT with inbound course and timed leg")
    void holdAtFix_acceptsLeftInboundAndTimedLeg() {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/hold",
                Map.of(
                        "fixName", "ABENO",
                        "turnDirection", "LEFT",
                        "inboundCourseDeg", 209,
                        "legMinutes", 1.5
                ),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("navigationMode", "HOLDING");
        assertThat(response.getBody()).containsEntry("turnDirection", "LEFT");
        assertThat(response.getBody()).containsEntry("inboundCourseDeg", 209.0);
        assertThat(response.getBody()).containsEntry("legMinutes", 1.5);
    }

    @Test
    @DisplayName("POST /api/aircraft/{callsign}/hold accepts NM leg")
    void holdAtFix_acceptsNmLeg() {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/hold",
                Map.of(
                        "fixName", "ABENO",
                        "inboundCourseDeg", 90,
                        "legNm", 7.0,
                        "turnDirection", "RIGHT"
                ),
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("legNm", 7.0);
    }

    private static Stream<Arguments> holdValidationErrorCases() {
        return Stream.of(
                Arguments.of(
                        Map.of("fixName", "ABENO", "inboundCourseDeg", 360),
                        "inboundCourseDeg"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "inboundCourseDeg", -1),
                        "inboundCourseDeg"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "legMinutes", 1.0, "legNm", 4.0),
                        "legMinutes"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "legMinutes", 0),
                        "legMinutes"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "legNm", -2.0),
                        "legNm"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "legNm", 101.0),
                        "legNm"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "efcTime", "2400"),
                        "efcTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "efcTime", "1460"),
                        "efcTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "efcTime", "14:30"),
                        "efcTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "efcTime", "930"),
                        "efcTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "efcTime", "abcd"),
                        "efcTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "eatTime", "2400"),
                        "eatTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "eatTime", "1460"),
                        "eatTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "eatTime", "14:45"),
                        "eatTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "eatTime", "945"),
                        "eatTime"),
                Arguments.of(
                        Map.of("fixName", "ABENO", "eatTime", "abcd"),
                        "eatTime")
        );
    }

    private static Stream<Arguments> holdValidEfcTimes() {
        return Stream.of(
                Arguments.of("0000"),
                Arguments.of("1430"),
                Arguments.of("2359"));
    }

    private static Stream<Arguments> holdValidEatTimes() {
        return Stream.of(
                Arguments.of("0000"),
                Arguments.of("1445"),
                Arguments.of("2359"));
    }

    @ParameterizedTest(name = "body contains {1} → 400")
    @MethodSource("holdValidationErrorCases")
    @DisplayName("POST /api/aircraft/{callsign}/hold rejects invalid hold parameters")
    void holdAtFix_rejectsInvalidParameters(Map<String, Object> body, String messageContains) {
        spawnWithSingleWaypointFlightPlan("FPAPI01", "ABENO");

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/FPAPI01/hold",
                body,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody()).containsEntry("success", false);
        assertThat(String.valueOf(response.getBody().get("message"))).containsIgnoringCase(messageContains);
    }

    @Test
    @DisplayName("resume-navigation returns HEADING after hold at final waypoint")
    void resumeNavigation_afterHoldAtFinalWaypoint_returnsHeading() {
        spawnWithFlightPlan(
                "HOLDEND1",
                List.of(
                        Map.of("fix", "ABENO", "action", "CONTINUE"),
                        Map.of("fix", "MAIKO", "action", "REMOVE_AIRCRAFT")
                )
        );

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEND1/hold",
                Map.of("fixName", "MAIKO", "turnDirection", "RIGHT"),
                Map.class
        );

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEND1/resume-navigation",
                null,
                Map.class
        );

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("navigationMode", "HEADING");
    }

    @ParameterizedTest(name = "efcTime={0}")
    @MethodSource("holdValidEfcTimes")
    @DisplayName("POST hold echoes valid efcTime and location/all includes holding.efcTime")
    void holdAtFix_acceptsValidEfcTimeAndExposesInLocation(String efcTime) {
        spawnWithSingleWaypointFlightPlan("HOLDEFC1", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "RIGHT");
        body.put("efcTime", efcTime);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC1/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("success", true);
        assertThat(holdResp.getBody()).containsEntry("efcTime", efcTime);

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> location = findLocationByCallsign(duringHold.getBody(), "HOLDEFC1");
        assertThat(location).containsKey("holding");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) location.get("holding");
        assertThat(holding).containsEntry("efcTime", efcTime);
    }

    @Test
    @DisplayName("POST hold without efcTime omits efcTime from response and holding DTO")
    void holdAtFix_omittedEfcTime_preservesLegacyShape() {
        spawnWithSingleWaypointFlightPlan("HOLDEFC2", "ABENO");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC2/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT"),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).doesNotContainKey("efcTime");

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> location = findLocationByCallsign(duringHold.getBody(), "HOLDEFC2");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) location.get("holding");
        assertThat(holding).doesNotContainKey("efcTime");
    }

    @Test
    @DisplayName("blank efcTime is treated as omitted")
    void holdAtFix_blankEfcTime_omitsKey() {
        spawnWithSingleWaypointFlightPlan("HOLDEFC3", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "RIGHT");
        body.put("efcTime", "   ");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC3/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).doesNotContainKey("efcTime");
    }

    @Test
    @DisplayName("RESUME after hold with efcTime clears holding (and efcTime) from location")
    void holdEfcTime_clearedOnResume() {
        spawnWithSingleWaypointFlightPlan("HOLDEFC4", "ABENO");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC4/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT", "efcTime", "1430"),
                Map.class);

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC4/resume-navigation",
                null,
                Map.class);

        ResponseEntity<List> afterResume = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> afterDto = findLocationByCallsign(afterResume.getBody(), "HOLDEFC4");
        assertThat(afterDto).doesNotContainKey("holding");
    }

    @Test
    @DisplayName("DIRECT after hold with efcTime clears holding (and efcTime) from location")
    void holdEfcTime_clearedOnDirect() {
        spawnWithFlightPlan(
                "HOLDEFC5",
                List.of(
                        Map.of("fix", "ABENO", "action", "CONTINUE"),
                        Map.of("fix", "MAIKO", "action", "CONTINUE")));

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC5/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT", "efcTime", "2359"),
                Map.class);

        ResponseEntity<Map> directResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEFC5/direct-to",
                Map.of("fixName", "MAIKO", "resumeFlightPlan", false),
                Map.class);
        assertThat(directResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<List> afterDirect = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> afterDto = findLocationByCallsign(afterDirect.getBody(), "HOLDEFC5");
        assertThat(afterDto).doesNotContainKey("holding");
    }

    @ParameterizedTest(name = "eatTime={0}")
    @MethodSource("holdValidEatTimes")
    @DisplayName("POST hold echoes valid eatTime and location/all includes holding.eatTime")
    void holdAtFix_acceptsValidEatTimeAndExposesInLocation(String eatTime) {
        spawnWithSingleWaypointFlightPlan("HOLDEAT1", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "RIGHT");
        body.put("eatTime", eatTime);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT1/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("success", true);
        assertThat(holdResp.getBody()).containsEntry("eatTime", eatTime);
        assertThat(holdResp.getBody()).doesNotContainKey("efcTime");

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> location = findLocationByCallsign(duringHold.getBody(), "HOLDEAT1");
        assertThat(location).containsKey("holding");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) location.get("holding");
        assertThat(holding).containsEntry("eatTime", eatTime);
        assertThat(holding).doesNotContainKey("efcTime");
    }

    @Test
    @DisplayName("POST hold without eatTime omits eatTime from response and holding DTO")
    void holdAtFix_omittedEatTime_preservesLegacyShape() {
        spawnWithSingleWaypointFlightPlan("HOLDEAT2", "ABENO");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT2/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT"),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).doesNotContainKey("eatTime");

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> location = findLocationByCallsign(duringHold.getBody(), "HOLDEAT2");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) location.get("holding");
        assertThat(holding).doesNotContainKey("eatTime");
    }

    @Test
    @DisplayName("blank eatTime is treated as omitted")
    void holdAtFix_blankEatTime_omitsKey() {
        spawnWithSingleWaypointFlightPlan("HOLDEAT3", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "RIGHT");
        body.put("eatTime", "   ");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT3/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).doesNotContainKey("eatTime");
    }

    @Test
    @DisplayName("RESUME after hold with eatTime clears holding (and eatTime) from location")
    void holdEatTime_clearedOnResume() {
        spawnWithSingleWaypointFlightPlan("HOLDEAT4", "ABENO");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT4/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT", "eatTime", "1445"),
                Map.class);

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT4/resume-navigation",
                null,
                Map.class);

        ResponseEntity<List> afterResume = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> afterDto = findLocationByCallsign(afterResume.getBody(), "HOLDEAT4");
        assertThat(afterDto).doesNotContainKey("holding");
    }

    @Test
    @DisplayName("DIRECT after hold with eatTime clears holding (and eatTime) from location")
    void holdEatTime_clearedOnDirect() {
        spawnWithFlightPlan(
                "HOLDEAT5",
                List.of(
                        Map.of("fix", "ABENO", "action", "CONTINUE"),
                        Map.of("fix", "MAIKO", "action", "CONTINUE")));

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT5/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT", "eatTime", "2359"),
                Map.class);

        ResponseEntity<Map> directResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT5/direct-to",
                Map.of("fixName", "MAIKO", "resumeFlightPlan", false),
                Map.class);
        assertThat(directResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<List> afterDirect = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> afterDto = findLocationByCallsign(afterDirect.getBody(), "HOLDEAT5");
        assertThat(afterDto).doesNotContainKey("holding");
    }

    @Test
    @DisplayName("POST hold accepts combined efcTime and eatTime")
    void holdAtFix_acceptsCombinedEfcAndEatTime() {
        spawnWithSingleWaypointFlightPlan("HOLDEAT6", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "RIGHT");
        body.put("efcTime", "1430");
        body.put("eatTime", "1445");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDEAT6/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("efcTime", "1430");
        assertThat(holdResp.getBody()).containsEntry("eatTime", "1445");

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> location = findLocationByCallsign(duringHold.getBody(), "HOLDEAT6");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) location.get("holding");
        assertThat(holding).containsEntry("efcTime", "1430");
        assertThat(holding).containsEntry("eatTime", "1445");
    }

    @Test
    @DisplayName("location/all includes holding.pattern while HOLDING and omits it after resume")
    void locationApi_includesHoldingPatternWhileHolding() {
        spawnWithSingleWaypointFlightPlan("HOLDLOC1", "ABENO");

        ResponseEntity<List> beforeHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        assertThat(beforeHold.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        Map<String, Object> beforeDto = findLocationByCallsign(beforeHold.getBody(), "HOLDLOC1");
        assertThat(beforeDto).doesNotContainKey("holding");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDLOC1/hold",
                Map.of(
                        "fixName", "ABENO",
                        "inboundCourseDeg", 90,
                        "legMinutes", 1.0,
                        "turnDirection", "RIGHT"),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<List> duringHold = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> holdingDto = findLocationByCallsign(duringHold.getBody(), "HOLDLOC1");
        assertThat(holdingDto).containsKey("holding");
        @SuppressWarnings("unchecked")
        Map<String, Object> holding = (Map<String, Object>) holdingDto.get("holding");
        assertThat(holding).containsEntry("fixName", "ABENO");
        assertThat(holding).containsEntry("turnDirection", "RIGHT");
        assertThat(holding.get("inboundCourseDeg")).isEqualTo(90.0);
        assertThat(holding.get("legMinutes")).isEqualTo(1.0);
        assertThat(holding).containsKey("outboundLegNm");
        assertThat(holding).containsKey("turnRadiusNm");
        assertThat(holding).containsKey("entryProcedure");
        assertThat(holding.get("entryProcedure")).isIn("DIRECT", "TEARDROP", "PARALLEL");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> pattern = (List<Map<String, Object>>) holding.get("pattern");
        assertThat(pattern).isNotNull();
        assertThat(pattern.size()).isGreaterThanOrEqualTo(4);
        assertThat(pattern.get(0).get("latitude"))
                .isEqualTo(pattern.get(pattern.size() - 1).get("latitude"));

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDLOC1/resume-navigation",
                null,
                Map.class);

        ResponseEntity<List> afterResume = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        @SuppressWarnings("unchecked")
        Map<String, Object> afterDto = findLocationByCallsign(afterResume.getBody(), "HOLDLOC1");
        assertThat(afterDto).doesNotContainKey("holding");
    }

    private void spawnWithAltitude(String callsign, String fixName, double altitudeFt, double groundSpeedKt) {
        var flightPlan = Map.of(
                "callsign", callsign,
                "cruiseAltitude", 35000,
                "cruiseSpeed", 450,
                "route", List.of(Map.of("fix", fixName, "action", "CONTINUE"))
        );
        var initialPosition = Map.of(
                "latitude", 35.0,
                "longitude", 139.0,
                "altitude", altitudeFt,
                "heading", 90,
                "groundSpeed", groundSpeedKt,
                "verticalSpeed", 0
        );
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                Map.of("flightPlan", flightPlan, "initialPosition", initialPosition),
                Map.class
        );
    }

    private Map<?, ?> holdingFor(String callsign) {
        ResponseEntity<List> locations = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        Map<String, Object> location = findLocationByCallsign(locations.getBody(), callsign);
        Object holding = location.get("holding");
        assertThat(holding).isInstanceOf(Map.class);
        if (holding instanceof Map<?, ?> holdingMap) {
            return holdingMap;
        }
        throw new AssertionError("holding is not a map");
    }

    @Test
    @DisplayName("POST hold without asPublished keeps legacy defaults in holding")
    void holdAtFix_omittedAsPublished_preservesLegacyDefaults() {
        spawnWithSingleWaypointFlightPlan("HOLDAP0", "ABENO");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP0/hold",
                Map.of("fixName", "ABENO"),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("success", true);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "RIGHT");
        assertThat(holdResp.getBody()).doesNotContainKey("inboundCourseDeg");
        assertThat(holdResp.getBody()).doesNotContainKey("legMinutes");
        assertThat(holdResp.getBody()).doesNotContainKey("legNm");
        assertThat(holdResp.getBody()).doesNotContainKey("asPublished");

        Map<?, ?> holding = holdingFor("HOLDAP0");
        assertThat(holding.get("turnDirection")).isEqualTo("RIGHT");
        assertThat(holding.get("legNm")).isEqualTo(4.0);
        assertThat(holding.get("legMinutes")).isNull();
        double expectedInbound = Math.floorMod("ABENO".hashCode(), 360);
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(expectedInbound);
    }

    @Test
    @DisplayName("POST hold asPublished on ELGAR fills published right turn, course, and 1.0 min at/below 14000")
    void holdAtFix_asPublished_elgarLowAltitude() {
        spawnWithAltitude("HOLDAP1", "ELGAR", 5000, 250);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP1/hold",
                Map.of("fixName", "ELGAR", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "RIGHT");
        assertThat(holdResp.getBody()).doesNotContainKey("inboundCourseDeg");
        assertThat(holdResp.getBody()).doesNotContainKey("legMinutes");

        Map<?, ?> holding = holdingFor("HOLDAP1");
        assertThat(holding.get("fixName")).isEqualTo("ELGAR");
        assertThat(holding.get("turnDirection")).isEqualTo("RIGHT");
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(215.7);
        assertThat(holding.get("legMinutes")).isEqualTo(1.0);
        assertThat(holding.get("legNm")).isNull();
    }

    @Test
    @DisplayName("POST hold asPublished on WEDGE fills published left turn")
    void holdAtFix_asPublished_wedgeLeftTurn() {
        spawnWithAltitude("HOLDAP2", "WEDGE", 8000, 250);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP2/hold",
                Map.of("fixName", "WEDGE", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "LEFT");

        Map<?, ?> holding = holdingFor("HOLDAP2");
        assertThat(holding.get("turnDirection")).isEqualTo("LEFT");
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(292.4);
        assertThat(holding.get("legMinutes")).isEqualTo(1.0);
    }

    @Test
    @DisplayName("POST hold asPublished at/above 14001 ft uses 1.5 min published band")
    void holdAtFix_asPublished_highAltitudeUsesLongerTimedLeg() {
        spawnWithAltitude("HOLDAP3", "ELGAR", 14001, 250);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP3/hold",
                Map.of("fixName", "ELGAR", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<?, ?> holding = holdingFor("HOLDAP3");
        assertThat(holding.get("legMinutes")).isEqualTo(1.5);
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(215.7);
    }

    @Test
    @DisplayName("POST hold asPublished keeps explicit fields over published values")
    void holdAtFix_asPublished_explicitFieldsWin() {
        spawnWithAltitude("HOLDAP4", "ELGAR", 5000, 250);

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ELGAR");
        body.put("asPublished", true);
        body.put("turnDirection", "LEFT");
        body.put("inboundCourseDeg", 90.0);
        body.put("legNm", 7.0);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP4/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "LEFT");
        assertThat(holdResp.getBody()).containsEntry("inboundCourseDeg", 90.0);
        assertThat(holdResp.getBody()).containsEntry("legNm", 7.0);

        Map<?, ?> holding = holdingFor("HOLDAP4");
        assertThat(holding.get("turnDirection")).isEqualTo("LEFT");
        assertThat(holding.get("inboundCourseDeg")).isEqualTo(90.0);
        assertThat(holding.get("legNm")).isEqualTo(7.0);
        assertThat(holding.get("legMinutes")).isNull();
    }

    @Test
    @DisplayName("POST hold asPublished on unpublished fix falls back to legacy defaults")
    void holdAtFix_asPublished_unpublishedFixFallsBack() {
        spawnWithSingleWaypointFlightPlan("HOLDAP5", "ABENO");

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP5/hold",
                Map.of("fixName", "ABENO", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "RIGHT");
        assertThat(holdResp.getBody()).doesNotContainKey("inboundCourseDeg");

        Map<?, ?> holding = holdingFor("HOLDAP5");
        assertThat(holding.get("turnDirection")).isEqualTo("RIGHT");
        assertThat(holding.get("legNm")).isEqualTo(4.0);
        double expectedInbound = Math.floorMod("ABENO".hashCode(), 360);
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(expectedInbound);
    }

    @Test
    @DisplayName("POST hold asPublished timed leg rejects ground speed under 1 kt")
    void holdAtFix_asPublished_rejectsLowGroundSpeedTimedLeg() {
        spawnWithAltitude("HOLDAP6", "ELGAR", 5000, 0);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP6/hold",
                Map.of("fixName", "ELGAR", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(holdResp.getBody()).containsEntry("success", false);
        assertThat(String.valueOf(holdResp.getBody().get("message")))
                .containsIgnoringCase("ground speed");
    }

    @Test
    @DisplayName("POST hold invalid turnDirection wins over inboundCourseDeg error")
    void holdAtFix_invalidTurnDirectionWinsOverInboundCourseError() {
        spawnWithAltitude("HOLDAP7", "ELGAR", 5000, 250);

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ELGAR");
        body.put("turnDirection", "UP");
        body.put("inboundCourseDeg", 400);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP7/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(holdResp.getBody()).containsEntry("success", false);
        assertThat(holdResp.getBody().get("message")).isEqualTo("turnDirection must be LEFT or RIGHT");
    }

    @Test
    @DisplayName("POST hold invalid turnDirection wins over both-leg error when asPublished is false")
    void holdAtFix_asPublishedFalse_invalidTurnDirectionWinsOverBothLegs() {
        spawnWithSingleWaypointFlightPlan("HOLDAP8", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("turnDirection", "UP");
        body.put("legMinutes", 1.0);
        body.put("legNm", 4.0);
        body.put("asPublished", false);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP8/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(holdResp.getBody()).containsEntry("success", false);
        assertThat(holdResp.getBody().get("message")).isEqualTo("turnDirection must be LEFT or RIGHT");
    }

    @Test
    @DisplayName("POST hold asPublished false preserves legacy defaults")
    void holdAtFix_asPublishedFalse_preservesLegacyDefaults() {
        spawnWithSingleWaypointFlightPlan("HOLDAP9", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("asPublished", false);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAP9/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("success", true);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "RIGHT");
        assertThat(holdResp.getBody()).doesNotContainKey("inboundCourseDeg");
        assertThat(holdResp.getBody()).doesNotContainKey("legMinutes");
        assertThat(holdResp.getBody()).doesNotContainKey("legNm");
        assertThat(holdResp.getBody()).doesNotContainKey("asPublished");

        Map<?, ?> holding = holdingFor("HOLDAP9");
        assertThat(holding.get("turnDirection")).isEqualTo("RIGHT");
        assertThat(holding.get("legNm")).isEqualTo(4.0);
        assertThat(holding.get("legMinutes")).isNull();
        double expectedInbound = Math.floorMod("ABENO".hashCode(), 360);
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(expectedInbound);
    }

    @Test
    @DisplayName("POST hold asPublished null preserves legacy defaults")
    void holdAtFix_asPublishedNull_preservesLegacyDefaults() {
        spawnWithSingleWaypointFlightPlan("HOLDAPA", "ABENO");

        Map<String, Object> body = new HashMap<>();
        body.put("fixName", "ABENO");
        body.put("asPublished", null);

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAPA/hold",
                body,
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(holdResp.getBody()).containsEntry("success", true);
        assertThat(holdResp.getBody()).containsEntry("turnDirection", "RIGHT");
        assertThat(holdResp.getBody()).doesNotContainKey("inboundCourseDeg");
        assertThat(holdResp.getBody()).doesNotContainKey("legMinutes");
        assertThat(holdResp.getBody()).doesNotContainKey("legNm");
        assertThat(holdResp.getBody()).doesNotContainKey("asPublished");

        Map<?, ?> holding = holdingFor("HOLDAPA");
        assertThat(holding.get("turnDirection")).isEqualTo("RIGHT");
        assertThat(holding.get("legNm")).isEqualTo(4.0);
        assertThat(holding.get("legMinutes")).isNull();
        double expectedInbound = Math.floorMod("ABENO".hashCode(), 360);
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(expectedInbound);
    }

    @Test
    @DisplayName("POST hold asPublished at 14000.5 ft uses 1.5 min upper band")
    void holdAtFix_asPublished_fractionalAltitudeBetweenBandsUsesUpperTimedLeg() {
        spawnWithAltitude("HOLDAPB", "ELGAR", 14000, 250);
        AircraftBase spawned = (AircraftBase) aircraftRepository.findByCallsign(new Callsign("HOLDAPB"));
        AircraftPosition current = spawned.getAircraftPosition();
        spawned.setAircraftPosition(
                new AircraftPosition(current.latitude, current.longitude, new Altitude(14000.5)));

        ResponseEntity<Map> holdResp = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/HOLDAPB/hold",
                Map.of("fixName", "ELGAR", "asPublished", true),
                Map.class);
        assertThat(holdResp.getStatusCode()).isEqualTo(HttpStatus.OK);

        Map<?, ?> holding = holdingFor("HOLDAPB");
        assertThat(holding.get("legMinutes")).isEqualTo(1.5);
        assertThat(holding.get("legNm")).isNull();
        assertThat(((Number) holding.get("inboundCourseDeg")).doubleValue()).isEqualTo(215.7);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> findLocationByCallsign(List<?> body, String callsign) {
        assertThat(body).isNotNull();
        for (Object item : body) {
            Map<String, Object> dto = (Map<String, Object>) item;
            if (callsign.equals(dto.get("callsign"))) {
                return dto;
            }
        }
        throw new AssertionError("callsign not found: " + callsign);
    }
}
