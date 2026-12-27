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
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class AltitudeConstraintApiIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ScenarioService scenarioService;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @BeforeEach
    void setUp() {
        simulationState.pause();
        aircraftRepository.clear();
    }

    @AfterEach
    void tearDown() {
        simulationState.pause();
        aircraftRepository.clear();
    }

    private void spawnTwoFix(String callsign) {
        Map<String, Object> body = Map.of(
                "flightPlan",
                Map.of(
                        "callsign", callsign,
                        "aircraftType", "B738",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJOO",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route",
                        List.of(
                                Map.of("fix", "ABENO", "action", "CONTINUE"),
                                Map.of("fix", "MAIKO", "action", "CONTINUE"))),
                "initialPosition",
                Map.of(
                        "latitude", 35.0,
                        "longitude", 139.0,
                        "altitude", 5000,
                        "heading", 90,
                        "groundSpeed", 250,
                        "verticalSpeed", 0));
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void spawnEmptyRoute(String callsign, double lat, double lon, int alt) {
        Map<String, Object> body = Map.of(
                "flightPlan",
                Map.of(
                        "callsign", callsign,
                        "aircraftType", "B738",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJTT",
                        "cruiseAltitude", alt,
                        "cruiseSpeed", 250,
                        "route", List.of()),
                "initialPosition",
                Map.of(
                        "latitude", lat,
                        "longitude", lon,
                        "altitude", alt,
                        "heading", 330,
                        "groundSpeed", 220,
                        "verticalSpeed", 0));
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private Map<String, Object> constraintBody(String fix, String constraint, Integer altitudeFt) {
        Map<String, Object> body = new HashMap<>();
        body.put("fix", fix);
        body.put("constraint", constraint);
        if (altitudeFt != null) {
            body.put("altitudeFt", altitudeFt);
        }
        return body;
    }

    @Test
    @DisplayName("sets AT / AT_OR_ABOVE / AT_OR_BELOW and clears with NONE")
    void setsAndClearsConstraints() {
        spawnTwoFix("ALTAT");

        ResponseEntity<Map> at = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTAT/altitude-constraint",
                constraintBody("ABENO", "AT", 9000),
                Map.class);
        assertThat(at.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(at.getBody()).containsEntry("success", true);
        assertThat(at.getBody()).containsEntry("fix", "ABENO");
        assertThat(at.getBody()).containsEntry("constraint", "AT");
        assertThat(at.getBody()).containsEntry("altitudeFt", 9000);
        assertThat(at.getBody()).containsEntry("previousConstraint", "NONE");
        assertThat(at.getBody()).containsEntry("navigationMode", "FLIGHT_PLAN");
        assertThat(at.getBody().get("unreachableAltitudeConstraints")).isEqualTo(List.of());

        ResponseEntity<Map> above = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTAT/altitude-constraint",
                constraintBody("ABENO", "AT_OR_ABOVE", 10000),
                Map.class);
        assertThat(above.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(above.getBody()).containsEntry("constraint", "AT_OR_ABOVE");
        assertThat(above.getBody()).containsEntry("previousConstraint", "AT");
        assertThat(above.getBody()).containsEntry("previousAltitudeFt", 9000);

        ResponseEntity<Map> below = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTAT/altitude-constraint",
                constraintBody("ABENO", "AT_OR_BELOW", 11000),
                Map.class);
        assertThat(below.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(below.getBody()).containsEntry("constraint", "AT_OR_BELOW");

        ResponseEntity<Map> clear = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTAT/altitude-constraint",
                constraintBody("ABENO", "NONE", null),
                Map.class);
        assertThat(clear.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(clear.getBody()).containsEntry("constraint", "NONE");
        assertThat(clear.getBody().get("altitudeFt")).isNull();
        assertThat(clear.getBody()).containsEntry("previousConstraint", "AT_OR_BELOW");

        ResponseEntity<Map> plan = restTemplate.getForEntity(
                baseUrl() + "/api/aircraft/ALTAT/flightplan", Map.class);
        assertThat(plan.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> route =
                (List<Map<String, Object>>) plan.getBody().get("route");
        assertThat(route.get(0).get("constraint")).isEqualTo("NONE");
    }

    @Test
    @DisplayName("accepts heading / DIRECT_TO / HOLDING without resetting mode")
    void acceptsWhileOffFlightPlanNav() {
        spawnTwoFix("ALTNAV");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/control/ALTNAV",
                new HttpEntity<>(
                        "{\"instructedHeading\":90,\"instructedAltitude\":5000,\"instructedGroundSpeed\":250,\"instructedIndicatedAirspeed\":null}",
                        headers),
                String.class);
        ResponseEntity<Map> heading = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTNAV/altitude-constraint",
                constraintBody("MAIKO", "AT", 8000),
                Map.class);
        assertThat(heading.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(heading.getBody()).containsEntry("navigationMode", "HEADING");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTNAV/direct-to",
                Map.of("fixName", "ABENO", "resumeFlightPlan", true),
                Map.class);
        ResponseEntity<Map> direct = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTNAV/altitude-constraint",
                constraintBody("maiko", "AT_OR_ABOVE", 8500),
                Map.class);
        assertThat(direct.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(direct.getBody()).containsEntry("navigationMode", "DIRECT_TO");
        assertThat(direct.getBody()).containsEntry("fix", "MAIKO");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTNAV/hold",
                Map.of("fixName", "ABENO", "turnDirection", "RIGHT"),
                Map.class);
        ResponseEntity<Map> hold = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTNAV/altitude-constraint",
                constraintBody("ABENO", "AT_OR_BELOW", 7000),
                Map.class);
        assertThat(hold.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(hold.getBody()).containsEntry("navigationMode", "HOLDING");
    }

    @Test
    @DisplayName("case-insensitive fix and first remaining duplicate")
    void caseInsensitiveAndDuplicateSelection() {
        Map<String, Object> body = Map.of(
                "flightPlan",
                Map.of(
                        "callsign", "ALTDUP",
                        "aircraftType", "B738",
                        "departureAirport", "RJTT",
                        "arrivalAirport", "RJOO",
                        "cruiseAltitude", 35000,
                        "cruiseSpeed", 450,
                        "route",
                        List.of(
                                Map.of("fix", "ABENO", "action", "CONTINUE"),
                                Map.of("fix", "ABENO", "action", "CONTINUE"))),
                "initialPosition",
                Map.of(
                        "latitude", 35.0,
                        "longitude", 139.0,
                        "altitude", 5000,
                        "heading", 90,
                        "groundSpeed", 250,
                        "verticalSpeed", 0));
        restTemplate.postForEntity(baseUrl() + "/api/aircraft/spawn-with-flightplan", body, Map.class);

        AircraftBase aircraft =
                (AircraftBase) aircraftRepository.findByCallsign(new Callsign("ALTDUP"));
        aircraft.setCurrentWaypointIndex(1);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTDUP/altitude-constraint",
                constraintBody("abeno", "AT", 9500),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("waypointIndex", 1);
        assertThat(response.getBody()).containsEntry("fix", "ABENO");
    }

    @Test
    @DisplayName("400 for BETWEEN, missing altitude, NONE with altitude, out of range, blank fix")
    void returns400ForInvalidBodies() {
        spawnTwoFix("ALT400");

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "BETWEEN", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "AT", null),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "NONE", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "AT", 0),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "AT", 45001),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        constraintBody("ABENO", "UNKNOWN", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT400/altitude-constraint",
                        Map.of("fix", "   ", "constraint", "AT", "altitudeFt", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("404 unknown aircraft; 409 no plan / unknown fix / passed fix / tower handoff")
    void returns404And409() {
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/NOSUCH/altitude-constraint",
                        constraintBody("ABENO", "AT", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);

        spawnEmptyRoute("ALTNOP", 35.0, 139.0, 5000);
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALTNOP/altitude-constraint",
                        constraintBody("ABENO", "AT", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);

        spawnTwoFix("ALT409");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT409/altitude-constraint",
                        constraintBody("NOTAFIX", "AT", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);

        AircraftBase aircraft =
                (AircraftBase) aircraftRepository.findByCallsign(new Callsign("ALT409"));
        aircraft.setCurrentWaypointIndex(1);
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALT409/altitude-constraint",
                        constraintBody("ABENO", "AT", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);

        spawnTwoFix("ALTHO");
        scenarioService.instructAircraft(
                new Callsign("ALTHO"),
                new InstructedVector(new Heading(90), new Altitude(5000), new GroundSpeed(250)));
        scenarioService.handOffToTower(new Callsign("ALTHO"), 35.0, 139.08);
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/ALTHO/altitude-constraint",
                        constraintBody("ABENO", "AT", 9000),
                        Map.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("procedure aircraft returns refreshed unreachableAltitudeConstraints")
    void procedureAircraftRefreshesUnreachable() {
        spawnEmptyRoute("ALTSTAR", 34.75, 139.45, 14000);
        ResponseEntity<Map> assign = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTSTAR/assign-procedure",
                Map.of("procedureId", "OSHIMA1A", "cruiseAltitude", 13000, "cruiseSpeed", 250),
                Map.class);
        assertThat(assign.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTSTAR/altitude-constraint",
                constraintBody("ANZAC", "AT", 45000),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<String> unreachable =
                (List<String>) response.getBody().get("unreachableAltitudeConstraints");
        assertThat(unreachable).contains("ANZAC");
    }
}
