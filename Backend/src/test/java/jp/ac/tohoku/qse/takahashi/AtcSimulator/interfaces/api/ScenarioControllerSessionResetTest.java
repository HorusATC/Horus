package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Optional;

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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class ScenarioControllerSessionResetTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private SessionRecorder sessionRecorder;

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

    @Test
    void successfulLoadResetsSamplesEventsAndSimTime() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("OLD1", "old"), Map.class);
        sessionRecorder.recordTick();
        sessionRecorder.recordOperatorInput(
                HttpVerb.POST, "/api/x", "/api/x", Optional.empty(), 200, "{}");
        assertThat(sessionRecorder.trackSamplesSnapshot()).isNotEmpty();
        assertThat(sessionRecorder.summary().simTimeSeconds()).isEqualTo(1);

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", scenarioBody("NEW1", "new-session"), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(sessionRecorder.summary().scenarioName()).isEqualTo("new-session");
        assertThat(sessionRecorder.summary().simTimeSeconds()).isZero();
        assertThat(sessionRecorder.trackSamplesSnapshot()).isEmpty();
        assertThat(sessionRecorder.eventsSnapshot()).hasSize(1);
        assertThat(sessionRecorder.summary().droppedTrackSamples()).isZero();
    }

    @Test
    void failedLoadDoesNotResetSession() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("KEEP1", "keep"), Map.class);
        sessionRecorder.recordTick();
        assertThat(sessionRecorder.trackSamplesSnapshot()).hasSize(1);
        assertThat(sessionRecorder.summary().simTimeSeconds()).isEqualTo(1);
        assertThat(sessionRecorder.summary().scenarioName()).isEqualTo("keep");

        ResponseEntity<Map> bad = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of("scenarioName", "should-not-apply", "aircraft", List.of()),
                Map.class);
        assertThat(bad.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        assertThat(sessionRecorder.summary().scenarioName()).isEqualTo("keep");
        assertThat(sessionRecorder.summary().simTimeSeconds()).isEqualTo(1);
        assertThat(sessionRecorder.trackSamplesSnapshot()).hasSize(1);
    }

    private static Map<String, Object> scenarioBody(String callsign, String scenarioName) {
        return Map.of(
                "scenarioName", scenarioName,
                "aircraft", List.of(Map.of(
                        "flightPlan", Map.of(
                                "callsign", callsign,
                                "aircraftType", "B738",
                                "departureAirport", "RJTT",
                                "arrivalAirport", "RJAA",
                                "cruiseAltitude", 10000,
                                "cruiseSpeed", 300,
                                "route", List.of()),
                        "initialPosition", Map.of(
                                "latitude", 35.5,
                                "longitude", 139.5,
                                "altitude", 10000,
                                "heading", 90,
                                "groundSpeed", 300,
                                "verticalSpeed", 0))));
    }
}
