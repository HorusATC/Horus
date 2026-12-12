package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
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
import org.springframework.test.annotation.DirtiesContext;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.CreateAircraftDto;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AirportBoundaryIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private ScenarioService scenarioService;

    @Autowired
    private AircraftRepository aircraftRepository;

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    @AfterEach
    void tearDown() {
        aircraftRepository.clear();
    }

    @Test
    @DisplayName("ATIS unknown airport keeps raw input in 400 message")
    void atisUnknownKeepsRawInput() {
        ResponseEntity<Map> response = restTemplate.exchange(
                url("/api/atis/zzzz"),
                HttpMethod.PUT,
                new HttpEntity<>(Map.of("runwayInUse", "16R")),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody().get("message")).isEqualTo("Unknown airport: zzzz");
    }

    @Test
    @DisplayName("runway endpoints keep Runway not found wording for invalid ICAO")
    void runwayNotFoundKeepsRawIcao() {
        restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                Map.of(
                        "flightPlan", Map.of(
                                "callsign", "BDRY01",
                                "cruiseAltitude", 10000,
                                "cruiseSpeed", 250,
                                "route", List.of(Map.of("fix", "ABENO", "action", "CONTINUE"))),
                        "initialPosition", Map.of(
                                "latitude", 35.6,
                                "longitude", 139.8,
                                "altitude", 5000,
                                "heading", 150,
                                "groundSpeed", 200,
                                "verticalSpeed", 0)),
                Map.class);
        ResponseEntity<Map> response = restTemplate.postForEntity(
                url("/api/aircraft/BDRY01/final-approach"),
                Map.of("airportIcao", "rjt", "runwayDesignator", "16R"),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(response.getBody().get("message")).isEqualTo("Runway not found: rjt 16R");
    }

    @Test
    @DisplayName("procedures and runways return empty list for unparsable airport filter")
    void proceduresAndRunwaysEmptyForBadAirport() {
        ResponseEntity<Map> procedures = restTemplate.getForEntity(url("/api/procedures?airport=RJT"), Map.class);
        assertThat(procedures.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat((List<?>) procedures.getBody().get("procedures")).isEmpty();

        ResponseEntity<List> runways = restTemplate.getForEntity(url("/ats/runways?airport=RJT"), List.class);
        assertThat(runways.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(runways.getBody()).isEmpty();
    }

    @Test
    @DisplayName("route suggest returns NO_AIRPORT for unparsable ICAO")
    void routeSuggestNoAirportForBadIcao() {
        ResponseEntity<Map> response = restTemplate.getForEntity(
                url("/ats/route/suggest?origin=RJT&destination=RJTT"), Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().get("reason")).isEqualTo("NO_AIRPORT");
    }

    @Test
    @DisplayName("flightPlan rejects non-letter ICAO with 400")
    void flightPlanRejectsInvalidIcao() {
        Map<String, Object> body = Map.of(
                "flightPlan", Map.of(
                        "callsign", "BAD1",
                        "aircraftType", "B738",
                        "departureAirport", "TOKYO",
                        "arrivalAirport", "RJAA",
                        "cruiseAltitude", 10000,
                        "cruiseSpeed", 250,
                        "route", List.of()),
                "initialPosition", Map.of(
                        "latitude", 35.5,
                        "longitude", 139.8,
                        "altitude", 5000,
                        "heading", 90,
                        "groundSpeed", 250,
                        "verticalSpeed", 0));
        ResponseEntity<Map> response = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"), body, Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("IATA-less airport spawn falls back to ICAO on location wire")
    void iataFallbackUsesIcao() {
        scenarioService.spawnAircraft(AircraftFactory.createCommercialAircraft(
                new CreateAircraftDto(
                        "RJAK1",
                        36.0,
                        140.2,
                        5000,
                        250,
                        0,
                        90,
                        "B738",
                        "",
                        "RJAK",
                        "HND",
                        "RJTT",
                        "2026-12-13T00:00:00Z")));
        ResponseEntity<List> response = restTemplate.getForEntity(url("/aircraft/location/all"), List.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> row = ((List<Map<?, ?>>) response.getBody()).stream()
                .filter(m -> "RJAK1".equals(m.get("callsign")))
                .findFirst()
                .orElseThrow();
        assertThat(row.get("originIata")).isEqualTo("RJAK");
        assertThat(row.get("originIcao")).isEqualTo("RJAK");
    }
}
