package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringDeduction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringReport;

public final class SessionScoringCalculator {

    public static final String RULES_VERSION = "v1";
    public static final long BASE_SCORE = 100L;

    public static final String CATEGORY_STCA_WHITE_ALERT = "STCA_WHITE_ALERT";
    public static final String CATEGORY_STCA_RED_ALERT = "STCA_RED_ALERT";
    public static final String CATEGORY_STCA_SEPARATION_VIOLATION = "STCA_SEPARATION_VIOLATION";
    public static final String CATEGORY_MSAW_MSA = "MSAW_MSA";
    public static final String CATEGORY_MSAW_LOW = "MSAW_LOW";

    private static final long WHITE_POINTS_PER_OCCURRENCE = 2L;
    private static final long RED_POINTS_PER_OCCURRENCE = 5L;
    private static final long SEPARATION_POINTS_PER_SECOND = 1L;
    private static final long MSA_POINTS_PER_OCCURRENCE = 3L;
    private static final long LOW_POINTS_PER_OCCURRENCE = 6L;

    private SessionScoringCalculator() {}

    public record EpisodeAttribution(
            long stcaWhiteEpisodeCount,
            long stcaRedEpisodeCount,
            long stcaSeparationViolationSeconds,
            long msawMsaEpisodeCount,
            long msawLowEpisodeCount) {}

    public static ScoringReport empty() {
        return score(new EpisodeAttribution(0, 0, 0, 0, 0), false);
    }

    public static ScoringReport score(EpisodeAttribution attribution, boolean truncated) {
        if (attribution == null) {
            throw new IllegalArgumentException("attribution is required");
        }
        ScoringDeduction white = occurrence(
                CATEGORY_STCA_WHITE_ALERT, attribution.stcaWhiteEpisodeCount(), WHITE_POINTS_PER_OCCURRENCE);
        ScoringDeduction red =
                occurrence(CATEGORY_STCA_RED_ALERT, attribution.stcaRedEpisodeCount(), RED_POINTS_PER_OCCURRENCE);
        ScoringDeduction separation = perSecond(
                CATEGORY_STCA_SEPARATION_VIOLATION,
                attribution.stcaSeparationViolationSeconds(),
                SEPARATION_POINTS_PER_SECOND);
        ScoringDeduction msa =
                occurrence(CATEGORY_MSAW_MSA, attribution.msawMsaEpisodeCount(), MSA_POINTS_PER_OCCURRENCE);
        ScoringDeduction low =
                occurrence(CATEGORY_MSAW_LOW, attribution.msawLowEpisodeCount(), LOW_POINTS_PER_OCCURRENCE);
        List<ScoringDeduction> deductions = List.of(white, red, separation, msa, low);
        long totalDeduction = 0L;
        for (ScoringDeduction row : deductions) {
            totalDeduction += row.points();
        }
        long score = Math.max(0L, BASE_SCORE - totalDeduction);
        return new ScoringReport(RULES_VERSION, BASE_SCORE, score, grade(score), totalDeduction, truncated, deductions);
    }

    static String grade(long score) {
        if (score >= 90L) {
            return "A";
        }
        if (score >= 80L) {
            return "B";
        }
        if (score >= 70L) {
            return "C";
        }
        if (score >= 60L) {
            return "D";
        }
        return "F";
    }

    private static ScoringDeduction occurrence(String category, long count, long pointsPerOccurrence) {
        long points = count * pointsPerOccurrence;
        return new ScoringDeduction(category, count, 0L, pointsPerOccurrence, 0L, points);
    }

    private static ScoringDeduction perSecond(String category, long seconds, long pointsPerSecond) {
        long points = seconds * pointsPerSecond;
        return new ScoringDeduction(category, 0L, seconds, 0L, pointsPerSecond, points);
    }
}
