package jp.ac.tohoku.qse.takahashi.AtcSimulator;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.ProcedureVaConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.CreateAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@DisplayName("MSAW Alert Integration Test")
class MsawAlertIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private ScenarioService scenarioService;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private RunwayCatalog runwayCatalog;

    private final ObjectMapper objectMapper = new ObjectMapper();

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
    @DisplayName("location/all includes msawAlert when aircraft is below MSA")
    void locationApi_includesMsawAlertWhenBelowMsa() throws Exception {
        CreateAircraftDto dto = new CreateAircraftDto(
                "MSAW001", 35.5, 139.5, 2000, 250, 0, 90,
                "B738", "HND", "RJTT", "NRT", "RJAA", "2024-12-13T14:30:00Z");
        scenarioService.spawnAircraft(AircraftFactory.createCommercialAircraft(dto));
        assertThat(aircraftRepository.isAircraftExist(new Callsign("MSAW001"))).isTrue();

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/aircraft/location/all", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode locationArray = objectMapper.readTree(response.getBody());
        JsonNode aircraft = findByCallsign(locationArray, "MSAW001");
        assertThat(aircraft).isNotNull();
        assertThat(aircraft.has("msawAlert")).isTrue();
        assertThat(aircraft.get("msawAlert").isNull()).isFalse();

        JsonNode msawAlert = aircraft.get("msawAlert");
        assertThat(msawAlert.get("type").asText()).isEqualTo("MSA");
        assertThat(msawAlert.get("msaFt").asDouble()).isEqualTo(2500.0);
        assertThat(msawAlert.get("trigger").asText()).isEqualTo("CURRENT");
    }

    @Test
    @DisplayName("location/all includes msawAlert:null when aircraft is above MSA")
    void locationApi_includesNullMsawAlertWhenAboveMsa() throws Exception {
        CreateAircraftDto dto = new CreateAircraftDto(
                "MSAW002", 35.5, 139.5, 10000, 250, 0, 90,
                "B738", "HND", "RJTT", "NRT", "RJAA", "2024-12-13T14:30:00Z");
        scenarioService.spawnAircraft(AircraftFactory.createCommercialAircraft(dto));

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/aircraft/location/all", String.class);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode locationArray = objectMapper.readTree(response.getBody());
        JsonNode aircraft = findByCallsign(locationArray, "MSAW002");
        assertThat(aircraft).isNotNull();
        assertThat(aircraft.has("msawAlert")).as("msawAlert field must always be present").isTrue();
        assertThat(aircraft.get("msawAlert").isNull()).as("msawAlert should be null above MSA").isTrue();
    }

    @Test
    @DisplayName("T-C3: location/all reports MSA after instructed clear below area MSA")
    void locationApi_reportsMsawAfterInstructedClearBelowMsa() throws Exception {
        CreateAircraftDto dto = new CreateAircraftDto(
                "MSAW_C3", 35.5, 139.5, 800, 180, 0, 90,
                "B738", "HND", "RJTT", "NRT", "RJAA", "2024-12-13T14:30:00Z");
        scenarioService.spawnAircraft(AircraftFactory.createCommercialAircraft(dto));
        CommercialAircraft aircraft =
                (CommercialAircraft) aircraftRepository.findByCallsign(new Callsign("MSAW_C3"));
        assertThat(aircraft).isNotNull();

        var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
        var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
        aircraft.beginInitialClimb(
                endpoints.startLatitude(),
                endpoints.startLongitude(),
                endpoints.startElevationFt(),
                endpoints.runwayHeadingDeg(),
                endpoints.derElevationFt(),
                null,
                9000);
        aircraft.armSidHandbackAfterInitialClimb(new ProcedureVaConstraint(330.0, 700));
        aircraft.setAircraftPosition(new AircraftPosition(
                new Latitude(endpoints.startLatitude()),
                new Longitude(endpoints.startLongitude()),
                new Altitude(700)));
        aircraft.calculateNextAircraftVector(1.0);
        assertThat(aircraft.isDeparturePhaseMsawInhibitActive()).isTrue();

        double[] near = GeodeticUtils.offsetPointNm(
                endpoints.startLatitude(), endpoints.startLongitude(), 90.0, 3.0);
        aircraft.setAircraftPosition(new AircraftPosition(
                new Latitude(near[0]), new Longitude(near[1]), new Altitude(800)));
        aircraft.setInstructedVector(new InstructedVector(
                new Heading(90), new Altitude(2499), new GroundSpeed(180)));

        ResponseEntity<String> response = restTemplate.getForEntity(
                "http://localhost:" + port + "/aircraft/location/all", String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode locationArray = objectMapper.readTree(response.getBody());
        JsonNode row = findByCallsign(locationArray, "MSAW_C3");
        assertThat(row).isNotNull();
        assertThat(row.has("msawAlert")).isTrue();
        JsonNode msawAlert = row.get("msawAlert");
        assertThat(msawAlert.isNull()).isFalse();
        assertThat(msawAlert.get("type").asText()).isEqualTo("MSA");
        assertThat(msawAlert.get("msaFt").asDouble()).isEqualTo(2500.0);
        assertThat(msawAlert.get("trigger").asText()).isEqualTo("CURRENT");
        assertThat(aircraft.isDeparturePhaseMsawInhibitActive()).isFalse();
    }

    private static JsonNode findByCallsign(JsonNode locationArray, String callsign) {
        for (JsonNode aircraft : locationArray) {
            if (callsign.equals(aircraft.get("callsign").asText())) {
                return aircraft;
            }
        }
        return null;
    }
}
