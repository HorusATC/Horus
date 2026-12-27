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
public class SectorHandoffIntegrationTest {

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

    private boolean locationSectorHandoffFor(String callsign) {
        ResponseEntity<String> locationResponse =
                restTemplate.getForEntity(baseUrl() + "/aircraft/location/all", String.class);
        assertThat(locationResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationResponse.getBody()).isNotNull();
        assertThat(locationResponse.getBody()).contains("\"callsign\":\"" + callsign + "\"");
        int callsignIdx = locationResponse.getBody().indexOf("\"callsign\":\"" + callsign + "\"");
        String slice = locationResponse.getBody().substring(callsignIdx);
        int fieldIdx = slice.indexOf("\"sectorHandoff\":");
        assertThat(fieldIdx).isGreaterThanOrEqualTo(0);
        int start = fieldIdx + "\"sectorHandoff\":".length();
        String value = slice.substring(start).trim();
        if (value.startsWith("true")) {
            return true;
        }
        if (value.startsWith("false")) {
            return false;
        }
        throw new AssertionError("Unexpected sectorHandoff value: " + value);
    }

    private String locationEmergencyFor(String callsign) {
        ResponseEntity<String> locationResponse =
                restTemplate.getForEntity(baseUrl() + "/aircraft/location/all", String.class);
        assertThat(locationResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationResponse.getBody()).isNotNull();
        int callsignIdx = locationResponse.getBody().indexOf("\"callsign\":\"" + callsign + "\"");
        String slice = locationResponse.getBody().substring(callsignIdx);
        int emergencyIdx = slice.indexOf("\"emergency\":\"");
        assertThat(emergencyIdx).isGreaterThanOrEqualTo(0);
        int start = emergencyIdx + "\"emergency\":\"".length();
        int end = slice.indexOf('"', start);
        return slice.substring(start, end);
    }

    private boolean locationTowerHandoffFor(String callsign) {
        ResponseEntity<String> locationResponse =
                restTemplate.getForEntity(baseUrl() + "/aircraft/location/all", String.class);
        assertThat(locationResponse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationResponse.getBody()).isNotNull();
        int callsignIdx = locationResponse.getBody().indexOf("\"callsign\":\"" + callsign + "\"");
        String slice = locationResponse.getBody().substring(callsignIdx);
        int fieldIdx = slice.indexOf("\"towerHandoff\":");
        assertThat(fieldIdx).isGreaterThanOrEqualTo(0);
        int start = fieldIdx + "\"towerHandoff\":".length();
        String value = slice.substring(start).trim();
        if (value.startsWith("true")) {
            return true;
        }
        if (value.startsWith("false")) {
            return false;
        }
        throw new AssertionError("Unexpected towerHandoff value: " + value);
    }

    @Test
    void setsTrueAndClearsFalse() {
        loadAircraft("SHF001");

        ResponseEntity<Map> setTrue = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHF001/sector-handoff",
                Map.of("handedOff", true),
                Map.class);
        assertThat(setTrue.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(setTrue.getBody()).isNotNull();
        assertThat(setTrue.getBody().get("success")).isEqualTo(true);
        assertThat(setTrue.getBody().get("callsign")).isEqualTo("SHF001");
        assertThat(setTrue.getBody().get("sectorHandoff")).isEqualTo(true);
        assertThat(locationSectorHandoffFor("SHF001")).isTrue();

        ResponseEntity<Map> setFalse = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHF001/sector-handoff",
                Map.of("handedOff", false),
                Map.class);
        assertThat(setFalse.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(setFalse.getBody()).isNotNull();
        assertThat(setFalse.getBody().get("sectorHandoff")).isEqualTo(false);
        assertThat(locationSectorHandoffFor("SHF001")).isFalse();
    }

    @Test
    void rejectsMissingOrNullHandedOffWithoutChangingState() {
        loadAircraft("SHF003");
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHF003/sector-handoff",
                Map.of("handedOff", true),
                Map.class);
        assertThat(locationSectorHandoffFor("SHF003")).isTrue();

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/SHF003/sector-handoff",
                                new HttpEntity<>("{\"handedOff\":null}", headers),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationSectorHandoffFor("SHF003")).isTrue();

        assertThat(restTemplate
                        .postForEntity(
                                baseUrl() + "/api/aircraft/SHF003/sector-handoff",
                                new HttpEntity<>("{}", headers),
                                Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(locationSectorHandoffFor("SHF003")).isTrue();
    }

    @Test
    void unknownCallsignReturns404() {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/NOSUCH/sector-handoff",
                Map.of("handedOff", true),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void blankCallsignReturns400() {
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/{callsign}/sector-handoff",
                Map.of("handedOff", true),
                Map.class,
                " ");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void postTowerHandoffReturns409ApproachControlReleased() {
        loadAircraft("SHF409");
        scenarioService.instructAircraft(
                new Callsign("SHF409"),
                new InstructedVector(new Heading(90), new Altitude(10000), new GroundSpeed(300)));
        scenarioService.handOffToTower(new Callsign("SHF409"), 35.0, 139.08);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHF409/sector-handoff",
                Map.of("handedOff", true),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("errorCode")).isEqualTo("APPROACH_CONTROL_RELEASED");
        assertThat(locationSectorHandoffFor("SHF409")).isFalse();
    }

    @Test
    void independentOfEmergencyAndTowerHandoffAndClearancesStillSucceed() {
        loadAircraft("SHFIND");

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHFIND/sector-handoff",
                Map.of("handedOff", true),
                Map.class);
        assertThat(locationSectorHandoffFor("SHFIND")).isTrue();
        assertThat(locationEmergencyFor("SHFIND")).isEqualTo("NONE");
        assertThat(locationTowerHandoffFor("SHFIND")).isFalse();

        ResponseEntity<Map> emergency = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHFIND/emergency",
                Map.of("emergency", "MAYDAY"),
                Map.class);
        assertThat(emergency.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(locationEmergencyFor("SHFIND")).isEqualTo("MAYDAY");
        assertThat(locationSectorHandoffFor("SHFIND")).isTrue();

        ResponseEntity<String> clearance = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHFIND/atc-clearance",
                Map.of(
                        "instructedHeading",
                        180,
                        "instructedAltitude",
                        8000,
                        "instructedGroundSpeed",
                        250),
                String.class);
        assertThat(clearance.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> control = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/control/SHFIND",
                Map.of(
                        "instructedHeading",
                        180,
                        "instructedAltitude",
                        8000,
                        "instructedGroundSpeed",
                        250),
                String.class);
        assertThat(control.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(locationSectorHandoffFor("SHFIND")).isTrue();
        assertThat(locationEmergencyFor("SHFIND")).isEqualTo("MAYDAY");
        assertThat(locationTowerHandoffFor("SHFIND")).isFalse();
    }

    @Test
    void locationAllReturnsSectorHandoffForEveryAircraft() {
        Map<String, Object> scenarioBody = Map.of(
                "aircraft",
                List.of(
                        Map.of(
                                "flightPlan",
                                Map.of(
                                        "callsign",
                                        "SHFLOC1",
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
                                        0)),
                        Map.of(
                                "flightPlan",
                                Map.of(
                                        "callsign",
                                        "SHFLOC2",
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
                                        35.1,
                                        "longitude",
                                        139.1,
                                        "altitude",
                                        10000,
                                        "heading",
                                        90,
                                        "groundSpeed",
                                        300,
                                        "verticalSpeed",
                                        0))));
        assertThat(restTemplate
                        .postForEntity(baseUrl() + "/api/scenario/load", scenarioBody, Map.class)
                        .getStatusCode())
                .isEqualTo(HttpStatus.OK);

        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/SHFLOC1/sector-handoff",
                Map.of("handedOff", true),
                Map.class);

        assertThat(locationSectorHandoffFor("SHFLOC1")).isTrue();
        assertThat(locationSectorHandoffFor("SHFLOC2")).isFalse();
    }

    @Test
    void unsupportedMethodsReturn405() {
        loadAircraft("SHF405");

        ResponseEntity<Map> getResponse = restTemplate.exchange(
                baseUrl() + "/api/aircraft/SHF405/sector-handoff",
                HttpMethod.GET,
                HttpEntity.EMPTY,
                Map.class);
        assertThat(getResponse.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);

        ResponseEntity<Map> deleteResponse = restTemplate.exchange(
                baseUrl() + "/api/aircraft/SHF405/sector-handoff",
                HttpMethod.DELETE,
                HttpEntity.EMPTY,
                Map.class);
        assertThat(deleteResponse.getStatusCode()).isEqualTo(HttpStatus.METHOD_NOT_ALLOWED);
    }
}
