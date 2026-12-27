package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationState;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.ConflictAlertDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.WakeCategoryCode;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
class WakeHeavyMediumIntrailScenarioIntegrationTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final String LEADER = "HVYW01";
    private static final String FOLLOWER = "MEDW01";
    private static final Path WAKE_SCENARIO =
            Path.of("docs/test-data/wake-heavy-medium-intrail.json");
    private static final Path ARRIVAL_SAMPLE =
            Path.of("docs/test-data/quickstart-arrival-sample.json");

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;
    @Autowired
    private SimulationState simulationState;

    @Autowired
    private AircraftRepository aircraftRepository;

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

    private String baseUrl() {
        return "http://localhost:" + port;
    }

    @Test
    @DisplayName("N1: wake H-M JSON → /all, /violations, /aircraft/{follower} agree on WAKE 5.0 H-M")
    void n1_wakeScenarioExposesWakeOnAllThreeEndpoints() throws Exception {
        JsonNode root = OBJECT_MAPPER.readTree(Files.readString(WAKE_SCENARIO));
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(load.getBody()).containsEntry("aircraftCount", 2);

        Aircraft leader = aircraftRepository.findByCallsign(new Callsign(LEADER));
        Aircraft follower = aircraftRepository.findByCallsign(new Callsign(FOLLOWER));
        assertThat(leader).isNotNull();
        assertThat(follower).isNotNull();

        double horizontalNm = GeodeticUtils.calculateHorizontalDistance(
                leader.getAircraftPosition(), follower.getAircraftPosition());
        assertThat(horizontalNm)
                .as("fixture must be geodetic 3–5 NM (not longitude-delta only)")
                .isGreaterThan(3.0)
                .isLessThan(5.0);

        ResponseEntity<ConflictAlertDto[]> allResp =
                restTemplate.getForEntity(baseUrl() + "/api/conflict/all", ConflictAlertDto[].class);
        ResponseEntity<ConflictAlertDto[]> violationsResp =
                restTemplate.getForEntity(baseUrl() + "/api/conflict/violations", ConflictAlertDto[].class);
        ResponseEntity<ConflictAlertDto[]> followerResp =
                restTemplate.getForEntity(
                        baseUrl() + "/api/conflict/aircraft/MEDW01", ConflictAlertDto[].class);

        List<ConflictAlertDto> all = asList(allResp);
        List<ConflictAlertDto> violations = asList(violationsResp);
        List<ConflictAlertDto> forFollower = asList(followerResp);

        assertWakeHmPair(all);
        assertWakeHmPair(violations);
        assertWakeHmPair(forFollower);

        ConflictAlertDto fromAll = findPair(all);
        ConflictAlertDto fromViolations = findPair(violations);
        ConflictAlertDto fromAircraft = findPair(forFollower);
        assertThat(fromAll.requiredHorizontalSeparationNm())
                .isEqualTo(fromViolations.requiredHorizontalSeparationNm())
                .isEqualTo(fromAircraft.requiredHorizontalSeparationNm())
                .isEqualTo(5.0);
        assertThat(fromAll.horizontalMinimumKind())
                .isEqualTo(fromViolations.horizontalMinimumKind())
                .isEqualTo(fromAircraft.horizontalMinimumKind())
                .isEqualTo(HorizontalMinimumKind.WAKE);
        assertThat(fromAll.wakeLeaderCategory())
                .isEqualTo(fromViolations.wakeLeaderCategory())
                .isEqualTo(fromAircraft.wakeLeaderCategory())
                .isEqualTo(WakeCategoryCode.H);
        assertThat(fromAll.wakeFollowerCategory())
                .isEqualTo(fromViolations.wakeFollowerCategory())
                .isEqualTo(fromAircraft.wakeFollowerCategory())
                .isEqualTo(WakeCategoryCode.M);
        assertThat(fromAll.currentSeparationViolation()).isTrue();
        assertThat(fromViolations.currentSeparationViolation()).isTrue();
        assertThat(fromAircraft.currentSeparationViolation()).isTrue();
    }

    @Test
    @DisplayName("N2: default arrival sample at t=0 has no WAKE (JAL202/ANA404 stay non-wake)")
    void n2_defaultArrivalSampleHasNoWakeAtT0() throws Exception {
        JsonNode root = OBJECT_MAPPER.readTree(Files.readString(ARRIVAL_SAMPLE));
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<ConflictAlertDto[]> allResp =
                restTemplate.getForEntity(baseUrl() + "/api/conflict/all", ConflictAlertDto[].class);
        List<ConflictAlertDto> all = asList(allResp);
        assertThat(all).noneMatch(dto -> dto.horizontalMinimumKind() == HorizontalMinimumKind.WAKE);

        ResponseEntity<ConflictAlertDto[]> jalResp =
                restTemplate.getForEntity(
                        baseUrl() + "/api/conflict/aircraft/JAL202", ConflictAlertDto[].class);
        List<ConflictAlertDto> jalAna = asList(jalResp).stream()
                .filter(dto -> involves(dto, "JAL202", "ANA404"))
                .toList();
        for (ConflictAlertDto dto : jalAna) {
            assertThat(dto.horizontalMinimumKind()).isNotEqualTo(HorizontalMinimumKind.WAKE);
            assertThat(dto.wakeLeaderCategory()).isNull();
            assertThat(dto.wakeFollowerCategory()).isNull();
            assertThat(dto.currentSeparationViolation()).isFalse();
        }
    }

    @Test
    @DisplayName("N10: H-H 3.5 NM through detector path appears on all three conflict APIs as WAKE 4.0")
    void n10_heavyHeavyWakeOnThreeApis() {
        double leaderLat = 35.5492273960;
        double leaderLon = 139.5753190335;
        double[] follower = offsetMeasured(leaderLat, leaderLon, 270.0, 3.5);

        Map<String, Object> body = new HashMap<>();
        body.put("scenarioName", "H-H wake API agreement");
        body.put("aircraft", List.of(
                aircraftBody("HVYHH1", "B787", leaderLat, leaderLon, 90),
                aircraftBody("HVYHH2", "B777", follower[0], follower[1], 90)));

        ResponseEntity<Map> load = restTemplate.postForEntity(
                baseUrl() + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        Aircraft a = aircraftRepository.findByCallsign(new Callsign("HVYHH1"));
        Aircraft b = aircraftRepository.findByCallsign(new Callsign("HVYHH2"));
        double nm = GeodeticUtils.calculateHorizontalDistance(
                a.getAircraftPosition(), b.getAircraftPosition());
        assertThat(nm).isGreaterThan(3.0).isLessThan(4.0);

        ConflictAlertDto fromAll = findPair(
                asList(restTemplate.getForEntity(
                        baseUrl() + "/api/conflict/all", ConflictAlertDto[].class)),
                "HVYHH1",
                "HVYHH2");
        ConflictAlertDto fromViolations = findPair(
                asList(restTemplate.getForEntity(
                        baseUrl() + "/api/conflict/violations", ConflictAlertDto[].class)),
                "HVYHH1",
                "HVYHH2");
        ConflictAlertDto fromAircraft = findPair(
                asList(restTemplate.getForEntity(
                        baseUrl() + "/api/conflict/aircraft/HVYHH2", ConflictAlertDto[].class)),
                "HVYHH1",
                "HVYHH2");

        for (ConflictAlertDto dto : List.of(fromAll, fromViolations, fromAircraft)) {
            assertThat(dto.requiredHorizontalSeparationNm()).isEqualTo(4.0);
            assertThat(dto.horizontalMinimumKind()).isEqualTo(HorizontalMinimumKind.WAKE);
            assertThat(dto.wakeLeaderCategory()).isEqualTo(WakeCategoryCode.H);
            assertThat(dto.wakeFollowerCategory()).isEqualTo(WakeCategoryCode.H);
            assertThat(dto.currentSeparationViolation()).isTrue();
        }
    }

    private static List<ConflictAlertDto> asList(ResponseEntity<ConflictAlertDto[]> response) {
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody()).isNotNull();
        return Arrays.asList(response.getBody());
    }

    private static void assertWakeHmPair(List<ConflictAlertDto> dtos) {
        ConflictAlertDto dto = findPair(dtos);
        assertThat(dto.requiredHorizontalSeparationNm()).isEqualTo(5.0);
        assertThat(dto.horizontalMinimumKind()).isEqualTo(HorizontalMinimumKind.WAKE);
        assertThat(dto.wakeLeaderCategory()).isEqualTo(WakeCategoryCode.H);
        assertThat(dto.wakeFollowerCategory()).isEqualTo(WakeCategoryCode.M);
        assertThat(dto.currentSeparationViolation()).isTrue();
    }

    private static ConflictAlertDto findPair(List<ConflictAlertDto> dtos) {
        return findPair(dtos, LEADER, FOLLOWER);
    }

    private static ConflictAlertDto findPair(List<ConflictAlertDto> dtos, String a, String b) {
        return dtos.stream()
                .filter(dto -> involves(dto, a, b))
                .findFirst()
                .orElseThrow(() -> new AssertionError("pair " + a + "/" + b + " missing in " + dtos));
    }

    private static boolean involves(ConflictAlertDto dto, String a, String b) {
        return (dto.callsignA().equals(a) && dto.callsignB().equals(b))
                || (dto.callsignA().equals(b) && dto.callsignB().equals(a));
    }

    private static Map<String, Object> aircraftBody(
            String callsign, String type, double lat, double lon, double heading) {
        Map<String, Object> flightPlan = new HashMap<>();
        flightPlan.put("callsign", callsign);
        flightPlan.put("aircraftType", type);
        flightPlan.put("departureAirport", "RJTT");
        flightPlan.put("arrivalAirport", "RJAA");
        flightPlan.put("cruiseAltitude", 10000);
        flightPlan.put("cruiseSpeed", 250);
        flightPlan.put("route", List.of());

        Map<String, Object> initialPosition = new HashMap<>();
        initialPosition.put("latitude", lat);
        initialPosition.put("longitude", lon);
        initialPosition.put("altitude", 10000);
        initialPosition.put("heading", heading);
        initialPosition.put("groundSpeed", 250);
        initialPosition.put("verticalSpeed", 0);

        Map<String, Object> aircraft = new HashMap<>();
        aircraft.put("flightPlan", flightPlan);
        aircraft.put("initialPosition", initialPosition);
        return aircraft;
    }

    private static double[] offsetMeasured(double lat, double lon, double bearing, double targetNm) {
        double lo = targetNm * 0.999;
        double hi = targetNm * 1.001;
        double[] best = null;
        double bestErr = Double.POSITIVE_INFINITY;
        AircraftPosition origin = new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(0));
        for (int i = 0; i < 80; i++) {
            double mid = (lo + hi) / 2.0;
            double[] p = GeodeticUtils.offsetPointNm(lat, lon, bearing, mid);
            AircraftPosition dest = new AircraftPosition(
                    new Latitude(p[0]), new Longitude(p[1]), new Altitude(0));
            double d = GeodeticUtils.calculateHorizontalDistance(origin, dest);
            double err = Math.abs(d - targetNm);
            if (err < bestErr) {
                bestErr = err;
                best = new double[] {p[0], p[1]};
            }
            if (d > targetNm) {
                hi = mid;
            } else {
                lo = mid;
            }
        }
        return best;
    }
}
