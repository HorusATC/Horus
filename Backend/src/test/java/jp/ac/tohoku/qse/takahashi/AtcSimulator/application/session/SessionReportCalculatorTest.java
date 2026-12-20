package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.MsawAircraftReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.StcaPairReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

class SessionReportCalculatorTest {

    private static final Instant T0 = Instant.parse("2026-12-20T00:00:00Z");

    @Test
    void noSessionReturnsFullyZeroedReport() {
        SessionReport report = SessionReportCalculator.calculate(SessionReportSnapshot.empty());
        assertThat(report.scenarioName()).isNull();
        assertThat(report.startedAtUtc()).isNull();
        assertThat(report.simTimeSeconds()).isZero();
        assertThat(report.distinctAircraftCount()).isZero();
        assertThat(report.trackSampleCount()).isZero();
        assertThat(report.eventCount()).isZero();
        assertThat(report.truncated()).isFalse();
        assertThat(report.droppedTrackSamples()).isZero();
        assertThat(report.droppedEvents()).isZero();
        assertThat(report.operatorInputs().total()).isZero();
        assertThat(report.operatorInputs().succeeded()).isZero();
        assertThat(report.operatorInputs().failed()).isZero();
        assertThat(report.operatorInputs().byPathPattern()).isEmpty();
        assertThat(report.stca().episodeCount()).isZero();
        assertThat(report.stca().pairs()).isEmpty();
        assertThat(report.msaw().episodeCount()).isZero();
        assertThat(report.msaw().aircraft()).isEmpty();
        assertThat(report.scoring().rulesVersion()).isEqualTo("v1");
        assertThat(report.scoring().baseScore()).isEqualTo(100L);
        assertThat(report.scoring().score()).isEqualTo(100L);
        assertThat(report.scoring().grade()).isEqualTo("A");
        assertThat(report.scoring().totalDeduction()).isZero();
        assertThat(report.scoring().truncated()).isFalse();
        assertThat(report.scoring().deductions()).hasSize(5);
    }

    @Test
    void postLoadSimTimeZeroHasMetadataAndZeroAlerts() {
        SessionReportSnapshot snapshot = new SessionReportSnapshot(
                "demo", T0, 0, List.of(), List.of(), 0, 0);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.scenarioName()).isEqualTo("demo");
        assertThat(report.startedAtUtc()).isEqualTo(T0);
        assertThat(report.simTimeSeconds()).isZero();
        assertThat(report.stca().episodeCount()).isZero();
        assertThat(report.msaw().episodeCount()).isZero();
        assertThat(report.operatorInputs().total()).isZero();
        assertThat(report.truncated()).isFalse();
    }

    @Test
    void unnamedScenarioKeepsNullScenarioNameWithStartedAt() {
        SessionReportSnapshot snapshot = new SessionReportSnapshot(
                null, T0, 0, List.of(), List.of(), 0, 0);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.scenarioName()).isNull();
        assertThat(report.startedAtUtc()).isEqualTo(T0);
    }

    @Test
    void exampleRow1_whiteThenClear() {
        // SAFE→WHITE@0, WHITE→SAFE@5 → white=5, episode=1, last=4
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 5, AlertLevel.WHITE_CONFLICT, AlertLevel.SAFE, false));
        SessionReport report = reportAt(5, events);
        StcaPairReport pair = report.stca().pairs().get(0);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().whiteAlertSeconds()).isEqualTo(5);
        assertThat(report.stca().redAlertSeconds()).isZero();
        assertThat(report.stca().totalAlertSeconds()).isEqualTo(5);
        assertThat(pair.maxAlertLevel()).isEqualTo(AlertLevel.WHITE_CONFLICT);
        assertThat(pair.firstSimTimeSeconds()).isEqualTo(0);
        assertThat(pair.lastSimTimeSeconds()).isEqualTo(4);
        assertThat(pair.activeAtEnd()).isFalse();
        assertThat(scoringCount(report, "STCA_WHITE_ALERT")).isEqualTo(1);
        assertThat(scoringCount(report, "STCA_RED_ALERT")).isZero();
        assertThat(report.scoring().totalDeduction()).isEqualTo(2L);
        assertThat(report.scoring().score()).isEqualTo(98L);
        assertThat(report.scoring().grade()).isEqualTo("A");
    }

    @Test
    void exampleRow2_redThenClear() {
        // SAFE→RED@0, RED→SAFE@3 → red=3
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 3, AlertLevel.RED_CONFLICT, AlertLevel.SAFE, false));
        SessionReport report = reportAt(3, events);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().redAlertSeconds()).isEqualTo(3);
        assertThat(report.stca().whiteAlertSeconds()).isZero();
        assertThat(report.stca().separationViolationSeconds()).isEqualTo(3);
        assertThat(report.stca().pairs().get(0).maxAlertLevel()).isEqualTo(AlertLevel.RED_CONFLICT);
    }

    @Test
    void exampleRow3_whiteRedWhiteSafeSingleEpisode() {
        // SAFE→WHITE@0 → RED@2 → WHITE@4 → SAFE@7: white=5, red=2, max=RED, 1 episode
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 2, AlertLevel.WHITE_CONFLICT, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 4, AlertLevel.RED_CONFLICT, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 7, AlertLevel.WHITE_CONFLICT, AlertLevel.SAFE, false));
        SessionReport report = reportAt(7, events);
        StcaPairReport pair = report.stca().pairs().get(0);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().whiteAlertSeconds()).isEqualTo(5);
        assertThat(report.stca().redAlertSeconds()).isEqualTo(2);
        assertThat(report.stca().totalAlertSeconds()).isEqualTo(7);
        assertThat(report.stca().separationViolationSeconds()).isEqualTo(2);
        assertThat(pair.maxAlertLevel()).isEqualTo(AlertLevel.RED_CONFLICT);
        assertThat(pair.firstSimTimeSeconds()).isEqualTo(0);
        assertThat(pair.lastSimTimeSeconds()).isEqualTo(6);
        assertThat(pair.activeAtEnd()).isFalse();
        assertThat(scoringCount(report, "STCA_WHITE_ALERT")).isZero();
        assertThat(scoringCount(report, "STCA_RED_ALERT")).isEqualTo(1);
        assertThat(scoringSeconds(report, "STCA_SEPARATION_VIOLATION")).isEqualTo(2);
        assertThat(scoringCount(report, "STCA_WHITE_ALERT") + scoringCount(report, "STCA_RED_ALERT"))
                .isEqualTo(report.stca().episodeCount());
    }

    @Test
    void exampleRow4_ongoingWhiteAtEnd() {
        // SAFE→WHITE@1, still open at simTime=5 → duration=4, last=4, activeAtEnd
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 1, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false));
        SessionReport report = reportAt(5, events);
        StcaPairReport pair = report.stca().pairs().get(0);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().whiteAlertSeconds()).isEqualTo(4);
        assertThat(pair.firstSimTimeSeconds()).isEqualTo(1);
        assertThat(pair.lastSimTimeSeconds()).isEqualTo(4);
        assertThat(pair.activeAtEnd()).isTrue();
    }

    @Test
    void whiteToRedToWhiteWithoutSafeIsSingleEpisode() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 3, AlertLevel.WHITE_CONFLICT, AlertLevel.RED_CONFLICT, false),
                conflict("AAA", "BBB", 6, AlertLevel.RED_CONFLICT, AlertLevel.WHITE_CONFLICT, false));
        SessionReport report = reportAt(10, events);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().whiteAlertSeconds()).isEqualTo(3 + 4);
        assertThat(report.stca().redAlertSeconds()).isEqualTo(3);
        assertThat(report.stca().pairs().get(0).maxAlertLevel()).isEqualTo(AlertLevel.RED_CONFLICT);
        assertThat(report.stca().pairs().get(0).activeAtEnd()).isTrue();
        assertThat(report.stca().pairs().get(0).lastSimTimeSeconds()).isEqualTo(9);
    }

    @Test
    void msawLowToMsaIsSingleEpisode() {
        List<SessionEvent> events = List.of(
                msaw("MSAW1", 0, Optional.empty(), Optional.of(MsawAlertType.LOW)),
                msaw("MSAW1", 4, Optional.of(MsawAlertType.LOW), Optional.of(MsawAlertType.MSA)),
                msaw("MSAW1", 9, Optional.of(MsawAlertType.MSA), Optional.empty()));
        SessionReport report = reportAt(9, events);
        MsawAircraftReport row = report.msaw().aircraft().get(0);
        assertThat(report.msaw().episodeCount()).isEqualTo(1);
        assertThat(report.msaw().lowSeconds()).isEqualTo(4);
        assertThat(report.msaw().msaSeconds()).isEqualTo(5);
        assertThat(report.msaw().totalAlertSeconds()).isEqualTo(9);
        assertThat(row.firstSimTimeSeconds()).isEqualTo(0);
        assertThat(row.lastSimTimeSeconds()).isEqualTo(8);
        assertThat(row.activeAtEnd()).isFalse();
        assertThat(scoringCount(report, "MSAW_MSA")).isZero();
        assertThat(scoringCount(report, "MSAW_LOW")).isEqualTo(1);
        assertThat(scoringCount(report, "MSAW_MSA") + scoringCount(report, "MSAW_LOW"))
                .isEqualTo(report.msaw().episodeCount());
    }

    @Test
    void multiPairAndMultiAircraftSortLexicographically() {
        List<SessionEvent> events = List.of(
                conflict("ZZZ", "AAA", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("BBB", "CCC", 0, AlertLevel.SAFE, AlertLevel.RED_CONFLICT, false),
                msaw("ZULU", 0, Optional.empty(), Optional.of(MsawAlertType.LOW)),
                msaw("ALPHA", 0, Optional.empty(), Optional.of(MsawAlertType.MSA)));
        SessionReport report = reportAt(2, events);
        assertThat(report.stca().pairs())
                .extracting(p -> p.callsignA() + "/" + p.callsignB())
                .containsExactly("AAA/ZZZ", "BBB/CCC");
        assertThat(report.msaw().aircraft()).extracting(MsawAircraftReport::callsign).containsExactly("ALPHA", "ZULU");
    }

    @Test
    void operatorInputsCount4xxAsFailedAndSortPathPatterns() {
        Instant wall = T0;
        List<SessionEvent> events = List.of(
                new OperatorInput(
                        new SimTime(0), wall, HttpVerb.POST, "/api/z", "/api/z", Optional.empty(), 200, "{}", false),
                new OperatorInput(
                        new SimTime(0),
                        wall,
                        HttpVerb.POST,
                        "/api/a/{x}",
                        "/api/a/1",
                        Optional.empty(),
                        400,
                        "{}",
                        false),
                new OperatorInput(
                        new SimTime(1),
                        wall,
                        HttpVerb.PUT,
                        "/api/a/{x}",
                        "/api/a/2",
                        Optional.empty(),
                        201,
                        "{}",
                        false));
        SessionReport report = reportAt(2, events);
        assertThat(report.operatorInputs().total()).isEqualTo(3);
        assertThat(report.operatorInputs().succeeded()).isEqualTo(2);
        assertThat(report.operatorInputs().failed()).isEqualTo(1);
        assertThat(report.operatorInputs().byPathPattern())
                .extracting(r -> r.pathPattern() + ":" + r.count() + ":" + r.succeeded() + ":" + r.failed())
                .containsExactly("/api/a/{x}:2:1:1", "/api/z:1:1:0");
    }

    @Test
    void droppedStartClearIsNotAnEpisodeButTruncated() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 3, AlertLevel.WHITE_CONFLICT, AlertLevel.SAFE, false));
        SessionReportSnapshot snapshot = new SessionReportSnapshot(
                "drop", T0, 5, List.of(), events, 0, 2);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.truncated()).isTrue();
        assertThat(report.droppedEvents()).isEqualTo(2);
        assertThat(report.stca().episodeCount()).isZero();
        assertThat(report.stca().pairs()).isEmpty();
        assertThat(report.scoring().truncated()).isTrue();
        assertThat(report.scoring().score()).isEqualTo(100L);
    }

    @Test
    void droppedStartStillActiveBeginsAtEventSimTime() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 4, AlertLevel.WHITE_CONFLICT, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 8, AlertLevel.RED_CONFLICT, AlertLevel.SAFE, false));
        SessionReportSnapshot snapshot = new SessionReportSnapshot(
                "drop-active", T0, 8, List.of(), events, 0, 1);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.truncated()).isTrue();
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(report.stca().redAlertSeconds()).isEqualTo(4);
        assertThat(report.stca().pairs().get(0).firstSimTimeSeconds()).isEqualTo(4);
        assertThat(report.stca().pairs().get(0).lastSimTimeSeconds()).isEqualTo(7);
        assertThat(report.stca().pairs().get(0).maxAlertLevel()).isEqualTo(AlertLevel.RED_CONFLICT);
    }

    @Test
    void simTimeSecondsEqualOpenStartYieldsZeroDurationAndLastEqualsOpenStart() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 5, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false));
        SessionReport report = reportAt(5, events);
        StcaPairReport pair = report.stca().pairs().get(0);
        assertThat(report.stca().totalAlertSeconds()).isZero();
        assertThat(pair.firstSimTimeSeconds()).isEqualTo(5);
        assertThat(pair.lastSimTimeSeconds()).isEqualTo(5);
        assertThat(pair.activeAtEnd()).isTrue();
    }

    @Test
    void distinctAircraftCountUsesTrackSamplesOnly() {
        List<TrackSample> tracks = List.of(
                track("A", 0),
                track("B", 0),
                track("A", 1));
        List<SessionEvent> events = List.of(
                conflict("A", "B", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false));
        SessionReportSnapshot snapshot = new SessionReportSnapshot("tracks", T0, 2, tracks, events, 0, 0);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.distinctAircraftCount()).isEqualTo(2);
        assertThat(report.trackSampleCount()).isEqualTo(3);
        assertThat(report.eventCount()).isEqualTo(1);
    }

    private static long scoringCount(SessionReport report, String category) {
        return report.scoring().deductions().stream()
                .filter(d -> d.category().equals(category))
                .findFirst()
                .orElseThrow()
                .count();
    }

    private static long scoringSeconds(SessionReport report, String category) {
        return report.scoring().deductions().stream()
                .filter(d -> d.category().equals(category))
                .findFirst()
                .orElseThrow()
                .seconds();
    }

    private static SessionReport reportAt(long simTimeSeconds, List<SessionEvent> events) {
        return SessionReportCalculator.calculate(
                new SessionReportSnapshot("ex", T0, simTimeSeconds, List.of(), events, 0, 0));
    }

    private static ConflictAlertChange conflict(
            String a, String b, long sim, AlertLevel from, AlertLevel to, boolean violation) {
        return new ConflictAlertChange(new SimTime(sim), T0, a, b, from, to, violation);
    }

    private static MsawAlertChange msaw(
            String callsign, long sim, Optional<MsawAlertType> from, Optional<MsawAlertType> to) {
        return new MsawAlertChange(new SimTime(sim), T0, callsign, from, to);
    }

    private static TrackSample track(String callsign, long sim) {
        return new TrackSample(
                new SimTime(sim),
                callsign,
                35.0,
                139.0,
                10000.0,
                250.0,
                90.0,
                90.0,
                0.0,
                "1200",
                0.0,
                Optional.empty());
    }
}
