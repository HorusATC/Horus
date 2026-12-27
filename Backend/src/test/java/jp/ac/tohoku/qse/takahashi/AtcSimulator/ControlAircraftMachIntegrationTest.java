package jp.ac.tohoku.qse.takahashi.AtcSimulator;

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
class ControlAircraftMachIntegrationTest {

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

    private void spawn(String callsign) {
        var flightPlan = Map.of(
                "callsign", callsign,
                "cruiseAltitude", 35000,
                "cruiseSpeed", 450,
                "route", List.of(Map.of("fix", "ABENO", "action", "CONTINUE")));
        var initialPosition = Map.of(
                "latitude", 35.0,
                "longitude", 139.0,
                "altitude", 10000,
                "heading", 90,
                "groundSpeed", 250,
                "verticalSpeed", 0);
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/spawn-with-flightplan",
                Map.of("flightPlan", flightPlan, "initialPosition", initialPosition),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private HttpEntity<String> jsonBody(String json) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        return new HttpEntity<>(json, headers);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> instructedVectorFor(String callsign) {
        ResponseEntity<List> response = restTemplate.getForEntity(
                baseUrl() + "/aircraft/location/all", List.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<Map<String, Object>> body = response.getBody();
        assertThat(body).isNotNull();
        Map<String, Object> aircraft = body.stream()
                .filter(a -> callsign.equals(a.get("callsign")))
                .findFirst()
                .orElseThrow();
        return (Map<String, Object>) aircraft.get("instructedVector");
    }

    private static double asDouble(Object value) {
        return ((Number) value).doubleValue();
    }

    @Test
    void acceptsValidMachAndExposesInstructedVectorMach() {
        spawn("MACH040");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACH040",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.40}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACH040").get("mach"))).isEqualTo(0.40);
        assertThat(instructedVectorFor("MACH040").get("indicatedAirspeed")).isNull();

        spawn("MACH078");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACH078",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACH078").get("mach"))).isEqualTo(0.78);

        spawn("MACH099");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACH099",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.99}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACH099").get("mach"))).isEqualTo(0.99);
    }

    @Test
    void rejectsOutOfRangeMachAndMachPlusIasWithoutMutatingState() {
        spawn("MACHBAD");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHBAD",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("mach"))).isEqualTo(0.78);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHBAD",
                        jsonBody(
                                """
                                {"instructedHeading":180,"instructedAltitude":12000,"instructedGroundSpeed":300,"instructedMach":0.39}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("mach"))).isEqualTo(0.78);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("heading"))).isEqualTo(90.0);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHBAD",
                        jsonBody(
                                """
                                {"instructedHeading":180,"instructedAltitude":12000,"instructedGroundSpeed":300,"instructedMach":1.00}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("mach"))).isEqualTo(0.78);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHBAD",
                        jsonBody(
                                """
                                {"instructedHeading":180,"instructedAltitude":12000,"instructedGroundSpeed":300,"instructedIndicatedAirspeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("mach"))).isEqualTo(0.78);
        assertThat(instructedVectorFor("MACHBAD").get("indicatedAirspeed")).isNull();

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHBAD",
                        jsonBody(
                                """
                                {"instructedHeading":180,"instructedAltitude":12000,"instructedGroundSpeed":300,"instructedMach":"fast"}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(asDouble(instructedVectorFor("MACHBAD").get("mach"))).isEqualTo(0.78);
    }

    @Test
    void laterGsOrIasClearsExposedMach() {
        spawn("MACHCLR");
        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHCLR",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACHCLR").get("mach"))).isEqualTo(0.78);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHCLR",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":280,"instructedIndicatedAirspeed":null}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(instructedVectorFor("MACHCLR").get("mach")).isNull();

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHCLR",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.80}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(asDouble(instructedVectorFor("MACHCLR").get("mach"))).isEqualTo(0.80);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHCLR",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedIndicatedAirspeed":220}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.OK);
        assertThat(instructedVectorFor("MACHCLR").get("mach")).isNull();
        assertThat(asDouble(instructedVectorFor("MACHCLR").get("indicatedAirspeed"))).isEqualTo(220.0);
    }

    @Test
    void returns409AfterTowerHandoffAnd404ForUnknownCallsign() {
        spawn("MACHHO");
        scenarioService.instructAircraft(
                new Callsign("MACHHO"),
                new InstructedVector(new Heading(90), new Altitude(10000), new GroundSpeed(250)));
        scenarioService.handOffToTower(new Callsign("MACHHO"), 35.0, 139.08);

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/MACHHO",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.CONFLICT);
        AircraftBase aircraft =
                (AircraftBase) aircraftRepository.findByCallsign(new Callsign("MACHHO"));
        assertThat(aircraft.getInstructedMach()).isNull();

        assertThat(restTemplate.postForEntity(
                        baseUrl() + "/api/aircraft/control/NOSUCHMACH",
                        jsonBody(
                                """
                                {"instructedHeading":90,"instructedAltitude":10000,"instructedGroundSpeed":250,"instructedMach":0.78}
                                """),
                        String.class)
                .getStatusCode())
                .isEqualTo(HttpStatus.NOT_FOUND);
    }
}
