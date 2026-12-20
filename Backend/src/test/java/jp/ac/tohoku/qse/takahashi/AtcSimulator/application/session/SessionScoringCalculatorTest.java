package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringDeduction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionScoringCalculator.EpisodeAttribution;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

class SessionScoringCalculatorTest {

    private static final Instant T0 = Instant.parse("2026-12-20T00:00:00Z");

    private static final List<String> FIXED_ORDER = List.of(
            SessionScoringCalculator.CATEGORY_STCA_WHITE_ALERT,
            SessionScoringCalculator.CATEGORY_STCA_RED_ALERT,
            SessionScoringCalculator.CATEGORY_STCA_SEPARATION_VIOLATION,
            SessionScoringCalculator.CATEGORY_MSAW_MSA,
            SessionScoringCalculator.CATEGORY_MSAW_LOW);

    @Test
    void cleanSessionIsPerfectScore() {
        ScoringReport scoring = SessionScoringCalculator.score(new EpisodeAttribution(0, 0, 0, 0, 0), false);
        assertThat(scoring.rulesVersion()).isEqualTo("v1");
        assertThat(scoring.baseScore()).isEqualTo(100L);
        assertThat(scoring.score()).isEqualTo(100L);
        assertThat(scoring.grade()).isEqualTo("A");
        assertThat(scoring.totalDeduction()).isZero();
        assertThat(scoring.truncated()).isFalse();
        assertThat(scoring.deductions()).extracting(ScoringDeduction::category).containsExactlyElementsOf(FIXED_ORDER);
        assertThat(scoring.deductions()).allSatisfy(row -> {
            assertThat(row.count()).isZero();
            assertThat(row.seconds()).isZero();
            assertThat(row.points()).isZero();
        });
        assertFormulaInvariant(scoring);
    }

    @Test
    void eachCategoryDeductsIndependently() {
        ScoringReport white = SessionScoringCalculator.score(new EpisodeAttribution(3, 0, 0, 0, 0), false);
        assertThat(row(white, "STCA_WHITE_ALERT").points()).isEqualTo(6L);
        assertThat(white.totalDeduction()).isEqualTo(6L);
        assertThat(white.score()).isEqualTo(94L);

        ScoringReport red = SessionScoringCalculator.score(new EpisodeAttribution(0, 2, 0, 0, 0), false);
        assertThat(row(red, "STCA_RED_ALERT").points()).isEqualTo(10L);
        assertThat(red.totalDeduction()).isEqualTo(10L);
        assertThat(red.score()).isEqualTo(90L);

        ScoringReport separation = SessionScoringCalculator.score(new EpisodeAttribution(0, 0, 7, 0, 0), false);
        assertThat(row(separation, "STCA_SEPARATION_VIOLATION").count()).isZero();
        assertThat(row(separation, "STCA_SEPARATION_VIOLATION").seconds()).isEqualTo(7L);
        assertThat(row(separation, "STCA_SEPARATION_VIOLATION").points()).isEqualTo(7L);
        assertThat(separation.totalDeduction()).isEqualTo(7L);
        assertThat(separation.score()).isEqualTo(93L);

        ScoringReport msa = SessionScoringCalculator.score(new EpisodeAttribution(0, 0, 0, 4, 0), false);
        assertThat(row(msa, "MSAW_MSA").points()).isEqualTo(12L);
        assertThat(msa.totalDeduction()).isEqualTo(12L);
        assertThat(msa.score()).isEqualTo(88L);

        ScoringReport low = SessionScoringCalculator.score(new EpisodeAttribution(0, 0, 0, 0, 1), false);
        assertThat(row(low, "MSAW_LOW").points()).isEqualTo(6L);
        assertThat(low.totalDeduction()).isEqualTo(6L);
        assertThat(low.score()).isEqualTo(94L);

        assertFormulaInvariant(white);
        assertFormulaInvariant(red);
        assertFormulaInvariant(separation);
        assertFormulaInvariant(msa);
        assertFormulaInvariant(low);
    }

    @Test
    void stcaWhiteEscalatingToRedCountsOnceAsRed() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 2, AlertLevel.WHITE_CONFLICT, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 5, AlertLevel.RED_CONFLICT, AlertLevel.SAFE, false));
        SessionReport report = reportAt(5, events);
        assertThat(report.stca().episodeCount()).isEqualTo(1);
        assertThat(count(report, "STCA_WHITE_ALERT")).isZero();
        assertThat(count(report, "STCA_RED_ALERT")).isEqualTo(1);
        assertThat(seconds(report, "STCA_SEPARATION_VIOLATION")).isEqualTo(3);
        assertThat(report.scoring().totalDeduction()).isEqualTo(5L + 3L);
        assertThat(report.scoring().score()).isEqualTo(92L);
    }

    @Test
    void stcaSeparateWhiteThenRedEpisodesCountAsOneEach() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 0, AlertLevel.SAFE, AlertLevel.WHITE_CONFLICT, false),
                conflict("AAA", "BBB", 3, AlertLevel.WHITE_CONFLICT, AlertLevel.SAFE, false),
                conflict("AAA", "BBB", 6, AlertLevel.SAFE, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 9, AlertLevel.RED_CONFLICT, AlertLevel.SAFE, false));
        SessionReport report = reportAt(9, events);
        assertThat(report.stca().episodeCount()).isEqualTo(2);
        assertThat(count(report, "STCA_WHITE_ALERT")).isEqualTo(1);
        assertThat(count(report, "STCA_RED_ALERT")).isEqualTo(1);
        assertThat(count(report, "STCA_WHITE_ALERT") + count(report, "STCA_RED_ALERT"))
                .isEqualTo(report.stca().episodeCount());
        assertThat(seconds(report, "STCA_SEPARATION_VIOLATION")).isEqualTo(3);
        assertThat(report.scoring().totalDeduction()).isEqualTo(2L + 5L + 3L);
    }

    @Test
    void msawMsaEscalatingToLowCountsOnceAsLow() {
        List<SessionEvent> events = List.of(
                msaw("MSAW1", 0, Optional.empty(), Optional.of(MsawAlertType.MSA)),
                msaw("MSAW1", 3, Optional.of(MsawAlertType.MSA), Optional.of(MsawAlertType.LOW)),
                msaw("MSAW1", 7, Optional.of(MsawAlertType.LOW), Optional.empty()));
        SessionReport report = reportAt(7, events);
        assertThat(report.msaw().episodeCount()).isEqualTo(1);
        assertThat(count(report, "MSAW_MSA")).isZero();
        assertThat(count(report, "MSAW_LOW")).isEqualTo(1);
        assertThat(report.scoring().totalDeduction()).isEqualTo(6L);
        assertThat(report.scoring().score()).isEqualTo(94L);
    }

    @Test
    void msawSeparateMsaThenLowEpisodesCountAsOneEach() {
        List<SessionEvent> events = List.of(
                msaw("MSAW1", 0, Optional.empty(), Optional.of(MsawAlertType.MSA)),
                msaw("MSAW1", 2, Optional.of(MsawAlertType.MSA), Optional.empty()),
                msaw("MSAW1", 5, Optional.empty(), Optional.of(MsawAlertType.LOW)),
                msaw("MSAW1", 8, Optional.of(MsawAlertType.LOW), Optional.empty()));
        SessionReport report = reportAt(8, events);
        assertThat(report.msaw().episodeCount()).isEqualTo(2);
        assertThat(count(report, "MSAW_MSA")).isEqualTo(1);
        assertThat(count(report, "MSAW_LOW")).isEqualTo(1);
        assertThat(count(report, "MSAW_MSA") + count(report, "MSAW_LOW")).isEqualTo(report.msaw().episodeCount());
        assertThat(report.scoring().totalDeduction()).isEqualTo(3L + 6L);
    }

    @Test
    void scoreClampsToZeroWhileTotalDeductionStaysUnclamped() {
        ScoringReport scoring = SessionScoringCalculator.score(new EpisodeAttribution(51, 0, 0, 0, 0), false);
        assertThat(scoring.totalDeduction()).isEqualTo(102L);
        assertThat(scoring.score()).isZero();
        assertThat(scoring.grade()).isEqualTo("F");
        assertFormulaInvariant(scoring);
    }

    @ParameterizedTest
    @CsvSource({
        "5, 0, 0, 0, 0, 90, A",
        "3, 1, 0, 0, 0, 89, B",
        "10, 0, 0, 0, 0, 80, B",
        "8, 1, 0, 0, 0, 79, C",
        "15, 0, 0, 0, 0, 70, C",
        "13, 1, 0, 0, 0, 69, D",
        "20, 0, 0, 0, 0, 60, D",
        "18, 1, 0, 0, 0, 59, F",
        "50, 0, 0, 0, 0, 0, F"
    })
    void gradeBoundaries(
            long white,
            long red,
            long separationSeconds,
            long msa,
            long low,
            long expectedScore,
            String expectedGrade) {
        ScoringReport scoring =
                SessionScoringCalculator.score(new EpisodeAttribution(white, red, separationSeconds, msa, low), false);
        assertThat(scoring.score()).isEqualTo(expectedScore);
        assertThat(scoring.grade()).isEqualTo(expectedGrade);
        assertThat(scoring.totalDeduction()).isEqualTo(100L - expectedScore);
        assertFormulaInvariant(scoring);
    }

    @Test
    void noSessionEmptyReportIsPerfectScore() {
        SessionReport report = SessionReport.empty();
        assertThat(report.scoring().rulesVersion()).isEqualTo("v1");
        assertThat(report.scoring().baseScore()).isEqualTo(100L);
        assertThat(report.scoring().score()).isEqualTo(100L);
        assertThat(report.scoring().grade()).isEqualTo("A");
        assertThat(report.scoring().totalDeduction()).isZero();
        assertThat(report.scoring().truncated()).isFalse();
        assertThat(report.scoring().deductions()).hasSize(5);
        assertThat(SessionReportCalculator.calculate(SessionReportSnapshot.empty()).scoring().score())
                .isEqualTo(100L);
    }

    @Test
    void truncatedFlagPropagatesIntoScoring() {
        List<SessionEvent> events = List.of(
                conflict("AAA", "BBB", 4, AlertLevel.WHITE_CONFLICT, AlertLevel.RED_CONFLICT, true),
                conflict("AAA", "BBB", 8, AlertLevel.RED_CONFLICT, AlertLevel.SAFE, false));
        SessionReportSnapshot snapshot = new SessionReportSnapshot("drop", T0, 8, List.of(), events, 0, 1);
        SessionReport report = SessionReportCalculator.calculate(snapshot);
        assertThat(report.truncated()).isTrue();
        assertThat(report.scoring().truncated()).isTrue();
        assertThat(count(report, "STCA_RED_ALERT")).isEqualTo(1);
        assertThat(report.scoring().score()).isLessThan(100L);
    }

    @Test
    void formulaInvariantHoldsForCombinedDeductions() {
        ScoringReport scoring = SessionScoringCalculator.score(new EpisodeAttribution(2, 1, 5, 3, 1), false);
        assertThat(scoring.deductions()).extracting(ScoringDeduction::category).containsExactlyElementsOf(FIXED_ORDER);
        assertThat(row(scoring, "STCA_WHITE_ALERT"))
                .satisfies(r -> {
                    assertThat(r.count()).isEqualTo(2);
                    assertThat(r.pointsPerOccurrence()).isEqualTo(2);
                    assertThat(r.pointsPerSecond()).isZero();
                });
        assertThat(row(scoring, "STCA_RED_ALERT"))
                .satisfies(r -> {
                    assertThat(r.count()).isEqualTo(1);
                    assertThat(r.pointsPerOccurrence()).isEqualTo(5);
                });
        assertThat(row(scoring, "STCA_SEPARATION_VIOLATION"))
                .satisfies(r -> {
                    assertThat(r.count()).isZero();
                    assertThat(r.seconds()).isEqualTo(5);
                    assertThat(r.pointsPerSecond()).isEqualTo(1);
                });
        assertThat(row(scoring, "MSAW_MSA").pointsPerOccurrence()).isEqualTo(3);
        assertThat(row(scoring, "MSAW_LOW").pointsPerOccurrence()).isEqualTo(6);
        assertThat(scoring.totalDeduction()).isEqualTo(2 * 2 + 5 + 5 + 3 * 3 + 6);
        assertThat(scoring.score()).isEqualTo(100L - scoring.totalDeduction());
        assertFormulaInvariant(scoring);
    }

    private static void assertFormulaInvariant(ScoringReport scoring) {
        long sum = 0L;
        for (ScoringDeduction row : scoring.deductions()) {
            assertThat(row.points())
                    .isEqualTo(row.count() * row.pointsPerOccurrence() + row.seconds() * row.pointsPerSecond());
            sum += row.points();
        }
        assertThat(scoring.totalDeduction()).isEqualTo(sum);
        assertThat(scoring.score()).isEqualTo(Math.max(0L, 100L - scoring.totalDeduction()));
    }

    private static ScoringDeduction row(ScoringReport scoring, String category) {
        return scoring.deductions().stream()
                .filter(d -> d.category().equals(category))
                .findFirst()
                .orElseThrow();
    }

    private static long count(SessionReport report, String category) {
        return row(report.scoring(), category).count();
    }

    private static long seconds(SessionReport report, String category) {
        return row(report.scoring(), category).seconds();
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
}
