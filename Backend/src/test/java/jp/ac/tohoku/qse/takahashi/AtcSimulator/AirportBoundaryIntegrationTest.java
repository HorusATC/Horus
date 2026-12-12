package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class AirportBoundaryIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    @AfterEach
    void tearDown() {
        aircraftRepository.clear();
    }

    private static Map<String, Object> position() {
        return Map.of(
                "latitude", 35.6,
                "longitude", 139.8,
                "altitude", 5000,
                "heading", 150,
                "groundSpeed", 200,
                "verticalSpeed", 0);
    }

    private static Map<String, Object> spawnBody(String callsign, String departureAirport, String arrivalAirport) {
        Map<String, Object> flightPlan = new HashMap<>();
        flightPlan.put("callsign", callsign);
        flightPlan.put("aircraftType", "B738");
        flightPlan.put("cruiseAltitude", 10000);
        flightPlan.put("cruiseSpeed", 250);
        flightPlan.put("route", List.of(Map.of("fix", "ABENO", "action", "CONTINUE")));
        if (departureAirport != null) {
            flightPlan.put("departureAirport", departureAirport);
        }
        if (arrivalAirport != null) {
            flightPlan.put("arrivalAirport", arrivalAirport);
        }
        return Map.of("flightPlan", flightPlan, "initialPosition", position());
    }

    private Map<?, ?> locationRow(String callsign) {
        ResponseEntity<List> response = restTemplate.getForEntity(url("/aircraft/location/all"), List.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return ((List<Map<?, ?>>) response.getBody()).stream()
                .filter(m -> callsign.equals(m.get("callsign")))
                .findFirst()
                .orElseThrow();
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
        assertThat(restTemplate.postForEntity(
                        url("/api/aircraft/spawn-with-flightplan"),
                        spawnBody("BDRY01", "RJTT", "RJAA"),
                        Map.class)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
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
        ResponseEntity<Map> response = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                spawnBody("BAD1", "TOKYO", "RJAA"),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("spawn-with-flightplan from IATA-less RJAK returns 200 and wire IATA falls back to ICAO")
    void spawnIataLessRjakReturns200WithWireFallback() {
        ResponseEntity<Map> spawn = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                spawnBody("RJAK1", "RJAK", "RJTT"),
                Map.class);
        assertThat(spawn.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> row = locationRow("RJAK1");
        assertThat(row.get("originIata")).isEqualTo("RJAK");
        assertThat(row.get("originIcao")).isEqualTo("RJAK");
    }

    @Test
    @DisplayName("spawn-with-flightplan from unknown well-formed ZZZZ returns 200 like main")
    void spawnUnknownWellFormedZzzzReturns200() {
        ResponseEntity<Map> spawn = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                spawnBody("ZZZZ1", "ZZZZ", "RJTT"),
                Map.class);
        assertThat(spawn.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> row = locationRow("ZZZZ1");
        assertThat(row.get("originIata")).isEqualTo("ZZZZ");
        assertThat(row.get("originIcao")).isEqualTo("ZZZZ");
    }

    @Test
    @DisplayName("scenario/load with RJAK aircraft returns 200")
    void scenarioLoadRjakReturns200() {
        Map<String, Object> aircraft = Map.of(
                "flightPlan", Map.of(
                        "callsign", "SCNRJAK",
                        "departureAirport", "RJAK",
                        "arrivalAirport", "RJTT",
                        "cruiseAltitude", 10000,
                        "cruiseSpeed", 250,
                        "route", List.of()),
                "initialPosition", position());
        ResponseEntity<Map> response = restTemplate.postForEntity(
                url("/api/scenario/load"),
                Map.of("scenarioName", "rjak-boundary", "aircraft", List.of(aircraft)),
                Map.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).containsEntry("success", true);
        assertThat(response.getBody()).containsEntry("aircraftCount", 1);
    }

    @Test
    @DisplayName("empty departureAirport stays empty (does not default to RJTT)")
    void emptyDepartureAirportStaysEmpty() {
        ResponseEntity<Map> spawn = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                spawnBody("EMPTY1", "", "RJAA"),
                Map.class);
        assertThat(spawn.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> row = locationRow("EMPTY1");
        assertThat(row.containsKey("originIcao")).isFalse();
        assertThat(row.containsKey("originIata")).isFalse();
    }

    @Test
    @DisplayName("blank departureAirport does not default to RJTT")
    void blankDepartureAirportDoesNotDefault() {
        ResponseEntity<Map> spawn = restTemplate.postForEntity(
                url("/api/aircraft/spawn-with-flightplan"),
                spawnBody("BLANK1", "   ", "RJAA"),
                Map.class);
        assertThat(spawn.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> row = locationRow("BLANK1");
        assertThat(row.get("originIcao")).isNotEqualTo("RJTT");
        assertThat(row.get("originIata")).isNotEqualTo("HND");
        // Typed blank collapses to absent Optional; wire omits empty keys (main kept "   ").
        assertThat(row.containsKey("originIcao")).isFalse();
        assertThat(row.containsKey("originIata")).isFalse();
    }
}
