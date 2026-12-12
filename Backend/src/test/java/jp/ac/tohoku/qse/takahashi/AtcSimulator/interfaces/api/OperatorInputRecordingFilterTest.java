package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.HttpVerb;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.OperatorInput;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionEvent;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class OperatorInputRecordingFilterTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private SessionRecorder sessionRecorder;

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @BeforeEach
    void setUp() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
        sessionRecorder.startSession("filter-setup");
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
    }

    @Test
    void postSquawkIsRecordedWithPatternCallsignAndStatus() {
        loadOneAircraft("JAL123");
        // Filter records after the response is committed; wait so startSession does not race it.
        awaitEventCountAtLeast(1);
        sessionRecorder.startSession("squawk-ok");

        ResponseEntity<String> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/JAL123/squawk",
                Map.of("squawk", "1200"),
                String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        awaitEventCountAtLeast(1);
        List<SessionEvent> events = sessionRecorder.eventsSnapshot();
        assertThat(events).hasSize(1);
        OperatorInput input = (OperatorInput) events.get(0);
        assertThat(input.method()).isEqualTo(HttpVerb.POST);
        assertThat(input.pathPattern()).isEqualTo("/api/aircraft/{callsign}/squawk");
        assertThat(input.callsign()).contains("JAL123");
        assertThat(input.status()).isEqualTo(200);
        assertThat(input.body()).contains("1200");
    }

    @Test
    void fourXxRequestIsStillRecordedWithStatus() {
        loadOneAircraft("JAL124");
        awaitEventCountAtLeast(1);
        sessionRecorder.startSession("squawk-bad");

        ResponseEntity<String> response = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/JAL124/squawk",
                Map.of("squawk", "9999"),
                String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        awaitEventCountAtLeast(1);
        OperatorInput input = (OperatorInput) sessionRecorder.eventsSnapshot().get(0);
        assertThat(input.status()).isEqualTo(400);
        assertThat(input.callsign()).contains("JAL124");
    }

    @Test
    void getRequestsAreNotRecorded() {
        sessionRecorder.startSession("get-skip");
        long before = sessionRecorder.eventsSnapshot().size();

        restTemplate.getForEntity(baseUrl() + "/api/session/summary", Map.class);
        restTemplate.getForEntity(baseUrl() + "/simulation/status", Map.class);

        assertThat(sessionRecorder.eventsSnapshot()).hasSize((int) before);
    }

    @Test
    void sessionApiNonGetIsNotRecorded() {
        sessionRecorder.startSession("session-skip");
        long before = sessionRecorder.eventsSnapshot().size();

        ResponseEntity<String> response = restTemplate.exchange(
                baseUrl() + "/api/session/summary",
                HttpMethod.POST,
                new HttpEntity<>(Map.of("probe", true)),
                String.class);
        assertThat(response.getStatusCode().is4xxClientError() || response.getStatusCode().is5xxServerError())
                .isTrue();
        assertThat(sessionRecorder.eventsSnapshot()).hasSize((int) before);
    }

    @Test
    void bodyOverSixtyFourKiBIsTruncatedInRecordingButControllerSeesFullBody() {
        sessionRecorder.startSession("big-body");
        String padding = "x".repeat(70_000);
        // LinkedHashMap keeps scenarioName before the large description so truncation
        // assertions do not depend on Map.of iteration order.
        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("scenarioName", "big-body");
        body.put("description", padding);
        body.put("aircraft", List.of(Map.of(
                "flightPlan", Map.of(
                        "callsign", "BIG001",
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

        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        assertThat(response.getBody().get("scenarioName")).isEqualTo("big-body");
        assertThat(response.getBody().get("aircraftCount")).isEqualTo(1);

        awaitEventCountAtLeast(1);
        List<SessionEvent> events = sessionRecorder.eventsSnapshot();
        assertThat(events).hasSize(1);
        OperatorInput input = (OperatorInput) events.get(0);
        assertThat(input.bodyTruncated()).isTrue();
        assertThat(input.body().getBytes(java.nio.charset.StandardCharsets.UTF_8).length)
                .isEqualTo(65_536);
        assertThat(input.body()).contains("\"scenarioName\":\"big-body\"");
        assertThat(padding.getBytes(java.nio.charset.StandardCharsets.UTF_8).length).isGreaterThan(65_536);
    }

    @Test
    void scenarioLoadBecomesFirstEventOfNewSession() {
        Map<String, Object> body = scenarioBody("LOAD1", "load-first");
        ResponseEntity<Map> response = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        awaitEventCountAtLeast(1);
        List<SessionEvent> events = sessionRecorder.eventsSnapshot();
        assertThat(events).isNotEmpty();
        OperatorInput first = (OperatorInput) events.get(0);
        assertThat(first.pathPattern()).isEqualTo("/api/scenario/load");
        assertThat(first.method()).isEqualTo(HttpVerb.POST);
        assertThat(first.status()).isEqualTo(200);
        assertThat(sessionRecorder.summary().scenarioName()).isEqualTo("load-first");
        assertThat(sessionRecorder.trackSamplesSnapshot()).isEmpty();
    }

    @Test
    void putSimulationSpeedIsRecorded() {
        sessionRecorder.startSession("sim-put");
        restTemplate.exchange(
                baseUrl() + "/simulation/speed",
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("speedMultiplier", 1)),
                Map.class);

        awaitEventCountAtLeast(1);
        OperatorInput input = (OperatorInput) sessionRecorder.eventsSnapshot().get(0);
        assertThat(input.method()).isEqualTo(HttpVerb.PUT);
        assertThat(input.path()).isEqualTo("/simulation/speed");
    }

    private void loadOneAircraft(String callsign) {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                scenarioBody(callsign, "preload"),
                Map.class);
    }

    private void awaitEventCountAtLeast(int min) {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        while (System.nanoTime() < deadline) {
            if (sessionRecorder.eventsSnapshot().size() >= min) {
                return;
            }
            Thread.onSpinWait();
        }
        throw new AssertionError(
                "timed out waiting for session events >= " + min + ", was "
                        + sessionRecorder.eventsSnapshot().size());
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
