package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
public class EmergencyFlagIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private AircraftRepository aircraftRepository;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private ScenarioService scenarioService;

    @Autowired
    private TestRestTemplate restTemplate;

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

    private void loadAircraft(String callsign) {
        Map<String, Object> scenarioBody = Map.of(
                "aircraft",
                List.of(Map.of(
                        "flightPlan",
                        Map.of(
                                "callsign",
                                callsign,
                                "aircraftType",
                                "B773",
                                "departureAirport",
                                "RJTT",
                                "arrivalAirport",
                                "RJOO",
                                "cruiseAltitude",
                                10000,
                                "cruiseSpeed",
                                300,
                                "route",
                                List.of()),
                        "initialPosition",
                        Map.of(
                                "latitude",
                                35.0,
                                "longitude",
                                139.0,
                                "altitude",
                                10000,
                                "heading",
                                90,
                                "groundSpeed",
                                300,
                                "verticalSpeed",
                                0))));
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenarioBody, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private String locationEmergencyFor(String callsign) {
        ResponseEntity<String> locationResponse =
                restTemplate.getForEntity(baseUrl() + "/aircraft/location/all", String.class);
        assertThat(locationResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationResponse.getBody()).isNotNull();
        assertThat(locationResponse.getBody()).contains("\"callsign\":\"" + callsign + "\"");
        int callsignIdx = locationResponse.getBody().indexOf("\"callsign\":\"" + callsign + "\"");
        String slice = locationResponse.getBody().substring(callsignIdx);
        int emergencyIdx = slice.indexOf("\"emergency\":\"");
        assertThat(emergencyIdx).isGreaterThanOrEqualTo(0);
        int start = emergencyIdx + "\"emergency\":\"".length();
        int end = slice.indexOf('"', start);
        return slice.substring(start, end);
    }

    private String locationSquawkFor(String callsign) {
        ResponseEntity<String> locationResponse =
                restTemplate.getForEntity(baseUrl() + "/aircraft/location/all", String.class);
        assertThat(locationResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationResponse.getBody()).isNotNull();
        int callsignIdx = locationResponse.getBody().indexOf("\"callsign\":\"" + callsign + "\"");
        String slice = locationResponse.getBody().substring(callsignIdx);
        if (slice.contains("\"squawk\":null")) {
            return null;
        }
        int squawkIdx = slice.indexOf("\"squawk\":\"");
        assertThat(squawkIdx).isGreaterThanOrEqualTo(0);
        int start = squawkIdx + "\"squawk\":\"".length();
        int end = slice.indexOf('"', start);
        return slice.substring(start, end);
    }

    @Test
    void setsMaydayAndPanPanIncludingLowercaseTrimmed() {
        loadAircraft("EMG001");

        ResponseEntity<Map> mayday = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG001/emergency",
                Map.of("emergency", " mayday "),
                Map.class);
        assertThat(mayday.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(mayday.getBody()).isNotNull();
        assertThat(mayday.getBody().get("success")).isEqualTo(true);
        assertThat(mayday.getBody().get("callsign")).isEqualTo("EMG001");
        assertThat(mayday.getBody().get("emergency")).isEqualTo("MAYDAY");
        assertThat(locationEmergencyFor("EMG001")).isEqualTo("MAYDAY");

        ResponseEntity<Map> panPan = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG001/emergency",
                Map.of("emergency", "pan_pan"),
                Map.class);
        assertThat(panPan.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(panPan.getBody()).isNotNull();
        assertThat(panPan.getBody().get("emergency")).isEqualTo("PAN_PAN");
        assertThat(locationEmergencyFor("EMG001")).isEqualTo("PAN_PAN");
    }

    @Test
    void clearsEmergencyWithNone() {
        loadAircraft("EMG002");
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG002/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(locationEmergencyFor("EMG002")).isEqualTo("MAYDAY");

        ResponseEntity<Map> cleared = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG002/emergency",
                Map.of("emergency", "NONE"),
                Map.class);
        assertThat(cleared.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cleared.getBody()).isNotNull();
        assertThat(cleared.getBody().get("emergency")).isEqualTo("NONE");
        assertThat(locationEmergencyFor("EMG002")).isEqualTo("NONE");
    }

    @Test
    void rejectsInvalidValuesWithoutChangingState() {
        loadAircraft("EMG003");
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG003/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(locationEmergencyFor("EMG003")).isEqualTo("MAYDAY");

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/EMG003/emergency",
                                Map.of("emergency", ""),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationEmergencyFor("EMG003")).isEqualTo("MAYDAY");

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/EMG003/emergency",
                                Map.of("emergency", "SOS"),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationEmergencyFor("EMG003")).isEqualTo("MAYDAY");

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/EMG003/emergency",
                                new HttpEntity<>("{\"emergency\":null}", headers),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationEmergencyFor("EMG003")).isEqualTo("MAYDAY");

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/EMG003/emergency",
                                new HttpEntity<>("{}", headers),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationEmergencyFor("EMG003")).isEqualTo("MAYDAY");
    }

    @Test
    void unknownCallsignReturns404() {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/NOSUCH/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void postTowerHandoffReturns409ApproachControlReleased() {
        loadAircraft("EMG409");
        scenarioService.instructAircraft(
                new Callsign("EMG409"),
                new InstructedVector(new Heading(90), new Altitude(10000), new GroundSpeed(300)));
        scenarioService.handOffToTower(new Callsign("EMG409"), 35.0, 139.08);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMG409/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("errorCode")).isEqualTo("APPROACH_CONTROL_RELEASED");
        assertThat(locationEmergencyFor("EMG409")).isEqualTo("NONE");
    }

    @Test
    void emergencyAndSquawkAreIndependent() {
        loadAircraft("EMGIND");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMGIND/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(locationEmergencyFor("EMGIND")).isEqualTo("MAYDAY");
        assertThat(locationSquawkFor("EMGIND")).isNull();

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMGIND/squawk", Map.of("squawk", "7700"), String.class);
        assertThat(locationSquawkFor("EMGIND")).isEqualTo("7700");
        assertThat(locationEmergencyFor("EMGIND")).isEqualTo("MAYDAY");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/EMGIND/emergency",
                Map.of("emergency", "PAN_PAN"),
                Map.class);
        assertThat(locationEmergencyFor("EMGIND")).isEqualTo("PAN_PAN");
        assertThat(locationSquawkFor("EMGIND")).isEqualTo("7700");
    }

    @Test
    void unsupportedMethodsReturn405() {
        loadAircraft("EMG405");

        ResponseEntity<Map> getResponse = restTemplate.exchange(
                baseUrl() + "/api/aircraft/EMG405/emergency",
                HttpMethod.GET,
                HttpEntity.EMPTY,
                Map.class);
        assertThat(getResponse.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);

        ResponseEntity<Map> deleteResponse = restTemplate.exchange(
                baseUrl() + "/api/aircraft/EMG405/emergency",
                HttpMethod.DELETE,
                HttpEntity.EMPTY,
                Map.class);
        assertThat(deleteResponse.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
    }
}
