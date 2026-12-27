package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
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
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class WeatherAlertSessionRecordingIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private SimulationState simulationState;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ScenarioWeatherStore scenarioWeatherStore;

    @Autowired
    private SessionRecorder sessionRecorder;

    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    @BeforeEach
    void setUp() {
        simulationState.pause();
        aircraftRepository.clear();
        scenarioWeatherStore.replaceAll(List.of());
    }

    @AfterEach
    void tearDown() {
        simulationState.pause();
        aircraftRepository.clear();
        scenarioWeatherStore.replaceAll(List.of());
    }

    @Test
    void eventsJsonlRecordsHeavyInsideOnsetForJal512LikeGeometry() throws Exception {
        Map<String, Object> heavyCell = new HashMap<>();
        heavyCell.put("latitude", 34.42);
        heavyCell.put("longitude", 138.52);
        heavyCell.put("radiusNm", 28);
        heavyCell.put("intensity", "HEAVY");
        heavyCell.put("baseAltitudeFt", 20000);
        heavyCell.put("topAltitudeFt", 40000);

        Map<String, Object> moderateCell = new HashMap<>();
        moderateCell.put("latitude", 34.59);
        moderateCell.put("longitude", 136.05);
        moderateCell.put("radiusNm", 30);
        moderateCell.put("intensity", "MODERATE");
        moderateCell.put("baseAltitudeFt", 28000);
        moderateCell.put("topAltitudeFt", 45000);

        Map<String, Object> lightCell = new HashMap<>();
        lightCell.put("latitude", 35.35);
        lightCell.put("longitude", 139.55);
        lightCell.put("radiusNm", 35);
        lightCell.put("intensity", "LIGHT");

        Map<String, Object> jal512 = new HashMap<>();
        jal512.put(
                "flightPlan",
                Map.of(
                        "callsign",
                        "JAL512",
                        "aircraftType",
                        "B738",
                        "departureAirport",
                        "RJTT",
                        "arrivalAirport",
                        "RJAA",
                        "cruiseAltitude",
                        35000,
                        "cruiseSpeed",
                        450,
                        "route",
                        List.of()));
        jal512.put(
                "initialPosition",
                Map.of(
                        "latitude",
                        34.4,
                        "longitude",
                        138.54,
                        "altitude",
                        31000,
                        "heading",
                        45,
                        "groundSpeed",
                        450,
                        "verticalSpeed",
                        -1000));

        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "tokyo-weather-session-recording");
        body.put("aircraft", List.of(jal512));
        body.put("weather", Map.of("cells", List.of(heavyCell, moderateCell, lightCell)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                "http://localhost:" + port + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        sessionRecorder.recordTick();

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/api/session/events.jsonl", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String eventsBody = response.getBody();
        assertThat(eventsBody).isNotNull();

        JsonNode weatherOnset = null;
        for (String line : eventsBody.trim().split("\n")) {
            JsonNode node = objectMapper.readTree(line);
            if ("WEATHER_ALERT_CHANGE".equals(node.path("kind").asText())
                    && "JAL512".equals(node.path("callsign").asText())) {
                weatherOnset = node;
                break;
            }
        }
        assertThat(weatherOnset).isNotNull();
        assertThat(weatherOnset.get("fromIntensity").isNull()).isTrue();
        assertThat(weatherOnset.get("fromTrigger").isNull()).isTrue();
        assertThat(weatherOnset.get("toIntensity").asText()).isEqualTo("HEAVY");
        assertThat(weatherOnset.get("toTrigger").asText()).isEqualTo("INSIDE");
    }
}
