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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class WeatherAlertIntegrationTest {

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

    private final ObjectMapper objectMapper = new ObjectMapper();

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
    void locationAllIncludesWeatherAlertAfterScenarioLoadWithCells() throws Exception {
        Map<String, Object> cell = new HashMap<>();
        cell.put("latitude", 35.0);
        cell.put("longitude", 139.0);
        cell.put("radiusNm", 25.0);
        cell.put("intensity", "HEAVY");
        cell.put("baseAltitudeFt", 0);
        cell.put("topAltitudeFt", 60000);

        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "weather-alert-inside");
        body.put("aircraft", List.of(aircraft("WXALRT1", 35.0, 139.0)));
        body.put("weather", Map.of("cells", List.of(cell)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                "http://localhost:" + port + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/aircraft/location/all", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode aircraftNode = findByCallsign(response.getBody(), "WXALRT1");
        assertThat(aircraftNode).isNotNull();
        assertThat(aircraftNode.has("weatherAlert")).isTrue();
        assertThat(aircraftNode.get("weatherAlert").get("intensity").asText()).isEqualTo("HEAVY");
        assertThat(aircraftNode.get("weatherAlert").get("trigger").asText()).isEqualTo("INSIDE");
    }

    @Test
    void locationAllOmitsWeatherAlertKeyWhenNoCells() throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "weather-alert-none");
        body.put("aircraft", List.of(aircraft("WXNONE1", 35.0, 139.0)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                "http://localhost:" + port + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/aircraft/location/all", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);

        JsonNode aircraftNode = findByCallsign(response.getBody(), "WXNONE1");
        assertThat(aircraftNode).isNotNull();
        assertThat(aircraftNode.has("weatherAlert")).isFalse();
    }

    private JsonNode findByCallsign(String body, String callsign) throws Exception {
        JsonNode locationArray = objectMapper.readTree(body);
        for (JsonNode node : locationArray) {
            if (callsign.equals(node.path("callsign").asText())) {
                return node;
            }
        }
        return null;
    }

    private static Map<String, Object> aircraft(String callsign, double lat, double lon) {
        Map<String, Object> ac = new HashMap<>();
        ac.put(
                "flightPlan",
                Map.of(
                        "callsign",
                        callsign,
                        "aircraftType",
                        "B738",
                        "departureAirport",
                        "RJTT",
                        "arrivalAirport",
                        "RJAA",
                        "cruiseAltitude",
                        10000,
                        "cruiseSpeed",
                        300,
                        "route",
                        List.of()));
        ac.put(
                "initialPosition",
                Map.of(
                        "latitude",
                        lat,
                        "longitude",
                        lon,
                        "altitude",
                        10000,
                        "heading",
                        90,
                        "groundSpeed",
                        300,
                        "verticalSpeed",
                        0));
        return ac;
    }
}
