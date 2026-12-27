package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Locale;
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

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SimTime;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.TrackSample;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class SessionRecordingControllerTest {

    private static final String HEADER =
            "sim_time_s,callsign,lat_deg,lon_deg,alt_ft,gs_kt,hdg_deg,trk_deg,vs_fpm,squawk,risk_level,msaw";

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

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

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
    void tracksCsvHasHeaderAndOneRowPerSample() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("CSV1"), Map.class);
        sessionRecorder.recordTick();
        sessionRecorder.recordTick();

        ResponseEntity<String> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/tracks.csv", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String body = response.getBody();
        assertThat(body).isNotNull();
        String[] lines = body.split("\n");
        assertThat(lines[0]).isEqualTo(HEADER);
        assertThat(lines).hasSize(3);
        assertThat(lines[1]).startsWith("0,CSV1,");
        assertThat(lines[2]).startsWith("1,CSV1,");
    }

    @Test
    void tracksCsvUsesRootLocaleDecimalPointEvenIfDefaultIsGermany() {
        Locale previous = Locale.getDefault();
        Locale.setDefault(Locale.GERMANY);
        try {
            TrackSample sample = new TrackSample(
                    new SimTime(0),
                    "LOC1",
                    35.5,
                    139.5,
                    10000.5,
                    250.5,
                    90.5,
                    91.5,
                    -100.5,
                    "1200",
                    12.5,
                    Optional.of(MsawAlertType.MSA));
            String line = SessionRecordingController.formatSample(sample);
            assertThat(line.split(",", -1)).hasSize(12);
            assertThat(line).contains("35.500000");
            assertThat(line).contains("10000.5");
            assertThat(line).doesNotContain("35,5");
            assertThat(line).doesNotContain("10000,5");
        } finally {
            Locale.setDefault(previous);
        }
    }

    @Test
    void tracksCsvEscapesCallsignWithCommaQuoteAndNewline() {
        String callsign = "A,\"B\nC";
        TrackSample sample = new TrackSample(
                new SimTime(0),
                callsign,
                35.5,
                139.5,
                10000.0,
                250.0,
                90.0,
                90.0,
                0.0,
                "1200",
                0.0,
                Optional.empty());
        String line = SessionRecordingController.formatSample(sample);
        String expected = String.join(
                ",",
                "0",
                "\"A,\"\"B\nC\"",
                "35.500000",
                "139.500000",
                "10000.0",
                "250.0",
                "90.0",
                "90.0",
                "0.0",
                "1200",
                "0.0",
                "");
        assertThat(line).isEqualTo(expected);
        assertThat(SessionRecordingController.escapeCsv(callsign)).isEqualTo("\"A,\"\"B\nC\"");
        assertThat(line.split(",", -1).length).isGreaterThan(12);
    }

    @Test
    void eventsJsonlLinesAreIndependentJsonWithKindInOrder() throws Exception {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("JSON1"), Map.class);
        restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/JSON1/squawk", Map.of("squawk", "1200"), String.class);

        ResponseEntity<String> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/events.jsonl", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String body = response.getBody();
        assertThat(body).isNotNull();
        String[] lines = body.trim().isEmpty() ? new String[0] : body.trim().split("\n");
        assertThat(lines.length).isGreaterThanOrEqualTo(2);

        long previousSim = Long.MIN_VALUE;
        for (String line : lines) {
            JsonNode node = objectMapper.readTree(line);
            assertThat(node.get("kind").asText())
                    .isIn(
                            "OPERATOR_INPUT",
                            "CONFLICT_ALERT_CHANGE",
                            "MSAW_ALERT_CHANGE",
                            "WEATHER_ALERT_CHANGE");
            long sim = node.get("simTimeSeconds").asLong();
            assertThat(sim).isGreaterThanOrEqualTo(previousSim);
            previousSim = sim;
        }
        assertThat(objectMapper.readTree(lines[0]).get("kind").asText()).isEqualTo("OPERATOR_INPUT");
        assertThat(objectMapper.readTree(lines[0]).get("pathPattern").asText())
                .isEqualTo("/api/scenario/load");
    }

    @Test
    void summaryReflectsLoadedSession() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("SUM1"), Map.class);
        sessionRecorder.recordTick();

        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/summary", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.get("scenarioName")).isEqualTo("SUM1");
        assertThat(((Number) body.get("simTimeSeconds")).longValue()).isEqualTo(1L);
        assertThat(((Number) body.get("trackSampleCount")).longValue()).isEqualTo(1L);
        assertThat(body.get("limits")).isInstanceOf(Map.class);
    }

    @Test
    void emptyRecordingReturnsHeaderOnlyCsvAndBlankJsonl() {
        sessionRecorder.startSession("empty-export");

        ResponseEntity<String> tracks =
                restTemplate.getForEntity(baseUrl() + "/api/session/tracks.csv", String.class);
        assertThat(tracks.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(tracks.getBody().trim()).isEqualTo(HEADER);

        ResponseEntity<String> events =
                restTemplate.getForEntity(baseUrl() + "/api/session/events.jsonl", String.class);
        assertThat(events.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(events.getBody() == null || events.getBody().isBlank()).isTrue();
    }

    @Test
    void summaryAfterLoadExposesScenarioNameAndLimits() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("ACT1"), Map.class);
        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/summary", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().get("scenarioName")).isEqualTo("ACT1");
        assertThat(response.getBody().get("droppedTrackSamples")).isEqualTo(0);
        assertThat(response.getBody().get("droppedEvents")).isEqualTo(0);
    }

    @Test
    void reportWithoutSessionReturnsZeroedPayload() throws Exception {
        // SessionRecorder never clears sessionActive after the first load in this shared context.
        var active = SessionRecorder.class.getDeclaredField("sessionActive");
        active.setAccessible(true);
        active.setBoolean(sessionRecorder, false);

        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> body = response.getBody();
        assertThat(body).isNotNull();
        assertThat(body.get("scenarioName")).isNull();
        assertThat(body.get("startedAtUtc")).isNull();
        assertThat(((Number) body.get("simTimeSeconds")).longValue()).isZero();
        assertThat(((Number) body.get("distinctAircraftCount")).longValue()).isZero();
        assertThat(((Number) body.get("trackSampleCount")).longValue()).isZero();
        assertThat(((Number) body.get("eventCount")).longValue()).isZero();
        assertThat(body.get("truncated")).isEqualTo(false);
        assertThat(((Number) body.get("droppedTrackSamples")).longValue()).isZero();
        assertThat(((Number) body.get("droppedEvents")).longValue()).isZero();
        Map<?, ?> operatorInputs = (Map<?, ?>) body.get("operatorInputs");
        assertThat(((Number) operatorInputs.get("total")).longValue()).isZero();
        assertThat((List<?>) operatorInputs.get("byPathPattern")).isEmpty();
        Map<?, ?> stca = (Map<?, ?>) body.get("stca");
        assertThat(((Number) stca.get("episodeCount")).longValue()).isZero();
        assertThat((List<?>) stca.get("pairs")).isEmpty();
        Map<?, ?> msaw = (Map<?, ?>) body.get("msaw");
        assertThat(((Number) msaw.get("episodeCount")).longValue()).isZero();
        assertThat((List<?>) msaw.get("aircraft")).isEmpty();
        Map<?, ?> weather = (Map<?, ?>) body.get("weather");
        assertThat(weather).isNotNull();
        assertThat(((Number) weather.get("episodeCount")).longValue()).isZero();
        assertThat(((Number) weather.get("insideEpisodeCount")).longValue()).isZero();
        assertThat(((Number) weather.get("predictedOnlyEpisodeCount")).longValue()).isZero();
        assertThat(((Number) weather.get("totalAlertSeconds")).longValue()).isZero();
        assertThat(((Number) weather.get("insideSeconds")).longValue()).isZero();
        assertThat(((Number) weather.get("predictedSeconds")).longValue()).isZero();
        assertThat(weather.get("peakIntensity")).isNull();
        assertThat((List<?>) weather.get("aircraft")).isEmpty();
        Map<?, ?> scoring = (Map<?, ?>) body.get("scoring");
        assertThat(scoring).isNotNull();
        assertThat(scoring.get("rulesVersion")).isEqualTo("v1");
        assertThat(((Number) scoring.get("baseScore")).longValue()).isEqualTo(100L);
        assertThat(((Number) scoring.get("score")).longValue()).isEqualTo(100L);
        assertThat(scoring.get("grade")).isEqualTo("A");
        assertThat(((Number) scoring.get("totalDeduction")).longValue()).isZero();
        assertThat(scoring.get("truncated")).isEqualTo(false);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> deductions = (List<Map<String, Object>>) scoring.get("deductions");
        assertThat(deductions).hasSize(5);
        assertThat(deductions)
                .extracting(row -> row.get("category"))
                .containsExactly(
                        "STCA_WHITE_ALERT",
                        "STCA_RED_ALERT",
                        "STCA_SEPARATION_VIOLATION",
                        "MSAW_MSA",
                        "MSAW_LOW");
    }

    @Test
    void reportAfterLoadExposesScenarioAndZeroAlerts() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("REP1"), Map.class);
        ResponseEntity<Map> response =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> body = response.getBody();
        assertThat(body.get("scenarioName")).isEqualTo("REP1");
        assertThat(body.get("startedAtUtc")).isNotNull();
        assertThat(((Number) body.get("simTimeSeconds")).longValue()).isZero();
        assertThat(((Number) ((Map<?, ?>) body.get("stca")).get("episodeCount")).longValue()).isZero();
        Map<?, ?> scoring = (Map<?, ?>) body.get("scoring");
        assertThat(scoring).isNotNull();
        assertThat(((Number) scoring.get("score")).longValue()).isEqualTo(100L);
        assertThat(scoring.get("grade")).isEqualTo("A");
        assertThat(((List<?>) scoring.get("deductions"))).hasSize(5);
    }

    @Test
    void consecutiveReportGetsDoNotIncrementEventCount() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("REP2"), Map.class);
        ResponseEntity<Map> first =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        long eventCount = ((Number) first.getBody().get("eventCount")).longValue();
        Map<?, ?> firstScoring = (Map<?, ?>) first.getBody().get("scoring");
        assertThat(firstScoring).isNotNull();
        ResponseEntity<Map> second =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        assertThat(((Number) second.getBody().get("eventCount")).longValue()).isEqualTo(eventCount);
        assertThat(sessionRecorder.summary().eventCount()).isEqualTo(eventCount);
        Map<?, ?> secondScoring = (Map<?, ?>) second.getBody().get("scoring");
        assertThat(secondScoring.get("score")).isEqualTo(firstScoring.get("score"));
        assertThat(((List<?>) secondScoring.get("deductions"))).hasSize(5);
    }

    @Test
    void reportMetadataMatchesSummaryForSharedFields() {
        restTemplate.postForEntity(baseUrl() + "/api/scenario/load", scenarioBody("PAR1"), Map.class);
        sessionRecorder.recordTick();
        ResponseEntity<Map> summary =
                restTemplate.getForEntity(baseUrl() + "/api/session/summary", Map.class);
        ResponseEntity<Map> report =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        Map<?, ?> s = summary.getBody();
        Map<?, ?> r = report.getBody();
        assertThat(r.get("scenarioName")).isEqualTo(s.get("scenarioName"));
        assertThat(r.get("startedAtUtc")).isEqualTo(s.get("startedAtUtc"));
        assertThat(r.get("simTimeSeconds")).isEqualTo(s.get("simTimeSeconds"));
        assertThat(r.get("trackSampleCount")).isEqualTo(s.get("trackSampleCount"));
        assertThat(r.get("eventCount")).isEqualTo(s.get("eventCount"));
        assertThat(r.get("droppedTrackSamples")).isEqualTo(s.get("droppedTrackSamples"));
        assertThat(r.get("droppedEvents")).isEqualTo(s.get("droppedEvents"));
    }

    @Test
    void altitudeConstraintIsRecordedInJsonlAndReportByPathPattern() throws Exception {
        restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load",
                Map.of(
                        "scenarioName", "ALTREC",
                        "aircraft",
                        List.of(Map.of(
                                "flightPlan",
                                Map.of(
                                        "callsign", "ALTREC",
                                        "aircraftType", "B738",
                                        "departureAirport", "RJTT",
                                        "arrivalAirport", "RJOO",
                                        "cruiseAltitude", 35000,
                                        "cruiseSpeed", 450,
                                        "route",
                                        List.of(Map.of("fix", "ABENO", "action", "CONTINUE"))),
                                "initialPosition",
                                Map.of(
                                        "latitude", 35.0,
                                        "longitude", 139.0,
                                        "altitude", 5000,
                                        "heading", 90,
                                        "groundSpeed", 250,
                                        "verticalSpeed", 0)))),
                Map.class);

        ResponseEntity<Map> constraint = restTemplate.postForEntity(
                baseUrl() + "/api/aircraft/ALTREC/altitude-constraint",
                Map.of("fix", "ABENO", "constraint", "AT", "altitudeFt", 9000),
                Map.class);
        assertThat(constraint.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> events =
                restTemplate.getForEntity(baseUrl() + "/api/session/events.jsonl", String.class);
        assertThat(events.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(events.getBody())
                .contains("\"pathPattern\":\"/api/aircraft/{callsign}/altitude-constraint\"");

        ResponseEntity<Map> report =
                restTemplate.getForEntity(baseUrl() + "/api/session/report", Map.class);
        assertThat(report.getStatusCode()).isEqualTo(HttpStatus.OK);
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> byPath =
                (List<Map<String, Object>>)
                        ((Map<?, ?>) report.getBody().get("operatorInputs")).get("byPathPattern");
        assertThat(byPath)
                .anySatisfy(row -> {
                    assertThat(row.get("pathPattern"))
                            .isEqualTo("/api/aircraft/{callsign}/altitude-constraint");
                    assertThat(((Number) row.get("count")).longValue()).isGreaterThanOrEqualTo(1L);
                    assertThat(((Number) row.get("succeeded")).longValue()).isGreaterThanOrEqualTo(1L);
                });
    }

    private static Map<String, Object> scenarioBody(String callsign) {
        return Map.of(
                "scenarioName", callsign,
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
