package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.TestRestTemplate;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureTestRestTemplate;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictAlertDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

/**
 * 5-arrival 40-minute (2400 s) conflict replay probe for current-violation regression.
 * Writes CSV under build/conflict-replay/ when run; asserts probe completes.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@AutoConfigureTestRestTemplate
@EnabledIfEnvironmentVariable(named = "HORUS_CONFLICT_REPLAY", matches = "true")
class ConflictReplayFiveArrivalProbeTest {

    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
    private static final int REPLAY_SECONDS = 2400;

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AircraftRepository aircraftRepository;

    @Autowired
    private ConflictAlertService conflictAlertService;

    @BeforeEach
    void setUp() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository.clear();
    }

    @Test
    void fiveArrivalReplayWritesCurrentViolationRows() throws Exception {
        Path sample = Path.of("docs/test-data/quickstart-arrival-sample.json");
        if (!Files.isRegularFile(sample)) {
            sample = Path.of("../Frontend/data/quickstart-arrival-sample.json");
        }
        assertThat(sample).isRegularFile();
        JsonNode root = OBJECT_MAPPER.readTree(Files.readString(sample));
        @SuppressWarnings("unchecked")
        Map<String, Object> body = OBJECT_MAPPER.convertValue(root, Map.class);

        ResponseEntity<Map> load = restTemplate.postForEntity(
                "http://localhost:" + port + "/api/scenario/load", body, Map.class);
        assertThat(load.getStatusCode()).isEqualTo(HttpStatus.OK);

        Path outDir = Path.of("build/conflict-replay");
        Files.createDirectories(outDir);
        Path csv = outDir.resolve("five-arrival-2400s.csv");
        Path currentOnly = outDir.resolve("current-violation-only.csv");

        List<String> allLines = new ArrayList<>();
        List<String> currentOnlyLines = new ArrayList<>();
        String header = "t,pair,currentH_nm,currentV_ft,cpaH_nm,cpaV_ft,tcpa_s,pred,current,req_nm,kind,risk,alert";
        allLines.add(header);
        currentOnlyLines.add(header);

        // Keep simulation flag false so repository nextStep is not driven by the
        // scheduler in parallel with this probe (avoids non-deterministic drift).
        GlobalVariables.isSimulationRunning = false;
        double dt = SimulationTiming.SIM_DELTA_SECONDS;
        for (int second = 0; second <= REPLAY_SECONDS; second++) {
            var conflicts = conflictAlertService.getAllConflictAlerts();
            for (var entry : conflicts.entrySet()) {
                ConflictPair pair = entry.getKey();
                RiskAssessment a = entry.getValue();
                Aircraft acA = aircraftRepository.findByCallsign(
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign(
                                pair.callsignA()));
                Aircraft acB = aircraftRepository.findByCallsign(
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign(
                                pair.callsignB()));
                double currentH = GeodeticUtils.calculateHorizontalDistance(
                        acA.getAircraftPosition(), acB.getAircraftPosition());
                double currentV = GeodeticUtils.calculateVerticalDistance(
                        acA.getAircraftPosition(), acB.getAircraftPosition());
                String line = String.format(
                        Locale.ROOT,
                        "%d,%s-%s,%.3f,%.1f,%.3f,%.1f,%s,%s,%s,%.1f,%s,%.3f,%s",
                        second,
                        pair.callsignA(),
                        pair.callsignB(),
                        currentH,
                        currentV,
                        a.getClosestHorizontalDistance(),
                        a.getClosestVerticalDistance(),
                        formatTcpa(a.getTimeToClosest()),
                        a.isConflictPredicted(),
                        a.isCurrentSeparationViolation(),
                        a.getRequiredHorizontalSeparationNm(),
                        a.getHorizontalMinimumKind(),
                        a.getRiskLevel(),
                        a.getAlertLevel());
                allLines.add(line);
                if (a.isCurrentSeparationViolation() && !a.isConflictPredicted()) {
                    currentOnlyLines.add(line);
                }
            }

            if (second == REPLAY_SECONDS) {
                break;
            }
            for (Aircraft aircraft : aircraftRepository.findAll()) {
                AircraftBase base = (AircraftBase) aircraft;
                base.calculateNextAircraftVector(dt);
                base.calculateNextAircraftPosition(dt);
            }
        }

        Files.write(csv, allLines);
        Files.write(currentOnly, currentOnlyLines);

        List<ConflictAlertDto> sep = conflictAlertService.getSeparationViolationAlerts();
        assertThat(sep).isNotNull();
        System.out.println("Wrote " + csv.toAbsolutePath() + " rows=" + (allLines.size() - 1));
        System.out.println(
                "Current-only rows=" + (currentOnlyLines.size() - 1) + " -> " + currentOnly.toAbsolutePath());
    }

    private static String formatTcpa(double tcpa) {
        if (tcpa == Double.POSITIVE_INFINITY) {
            return "Inf";
        }
        if (tcpa == Double.NEGATIVE_INFINITY) {
            return "-Inf";
        }
        return String.format(Locale.ROOT, "%.3f", tcpa);
    }
}
