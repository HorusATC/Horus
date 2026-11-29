package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

/**
 * Current geodetic separation vs applied minimum (independent of TCPA / EPSILON).
 */
class CurrentSeparationViolationTest {

    private static final double RJTT_LAT = 35.5494;
    private static final double RJTT_LON = 139.7798;
    private static final double ALT_FT = 5000.0;
    private static final double HEADING_DEG = 90.0;
    private static final double GS_KT = 250.0;
    private static final double LATERAL_NM = 2.805;

    private ConflictDetector conflictDetector;

    @BeforeEach
    void setUp() {
        conflictDetector = new ConflictDetector();
    }

    @Test
    @DisplayName("平行同速・現在 2.8 NM: current true, predicted false, not SAFE (M1/M5)")
    void parallelSameSpeedUnderMinimum_flagsCurrentNotPredicted() {
        Aircraft a = aircraftAt("PAR1", RJTT_LAT, RJTT_LON, GS_KT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, LATERAL_NM);
        Aircraft b = aircraftAt("PAR2", offset[0], offset[1], GS_KT);

        double currentNm = GeodeticUtils.calculateHorizontalDistance(
                a.getAircraftPosition(), b.getAircraftPosition());
        assertTrue(currentNm < 3.0 && currentNm > 2.5, "expected ~2.8 NM, got " + currentNm);

        RiskAssessment result = conflictDetector.calculateConflictRisk(a, b);

        assertEquals(HorizontalMinimumKind.TERMINAL, result.getHorizontalMinimumKind());
        assertEquals(3.0, result.getRequiredHorizontalSeparationNm(), 0.01);
        assertEquals(Double.POSITIVE_INFINITY, result.getTimeToClosest());
        assertTrue(result.isCurrentSeparationViolation());
        assertFalse(result.isConflictPredicted());
        assertTrue(result.isSeparationAlert());
        assertTrue(result.getAlertLevel().isHigherThan(AlertLevel.SAFE)
                || result.getAlertLevel() == AlertLevel.WHITE_CONFLICT);
        assertTrue(result.getRiskLevel() >= 30.0);
        assertFalse(Double.isNaN(result.getRiskLevel()));
        assertFalse(Double.isInfinite(result.getRiskLevel()));
    }

    @Test
    @DisplayName("発散中だが現在は基準内: current true, predicted false (M2)")
    void divergingInsideMinimum_flagsCurrent() {
        // Same altitude, ~2.8 NM E–W apart, flying away → TCPA < 0
        Aircraft west = aircraftAt("DIVW", RJTT_LAT, RJTT_LON, 270.0, GS_KT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 90.0, LATERAL_NM);
        Aircraft east = aircraftAt("DIVE", offset[0], offset[1], 90.0, GS_KT);

        RiskAssessment result = conflictDetector.calculateConflictRisk(west, east);

        double currentNm = GeodeticUtils.calculateHorizontalDistance(
                west.getAircraftPosition(), east.getAircraftPosition());
        assertTrue(currentNm < 3.0, "still inside terminal minimum");
        assertTrue(result.getTimeToClosest() < 0.0, "diverging → TCPA negative");
        assertTrue(result.isCurrentSeparationViolation());
        assertFalse(result.isConflictPredicted());
        assertTrue(result.isSeparationAlert());
        assertTrue(result.getRiskLevel() >= 30.0);
        assertFalse(result.getAlertLevel() == AlertLevel.SAFE);
    }

    @Test
    @DisplayName("発散・現在基準内: current H/V は現在測地で CPA と一致しない")
    void divergingInsideMinimum_currentDistancesArePresentGeometryNotCpa() {
        // Past CPA, still inside terminal min; relative vertical motion so CPA V ≠ now V
        Aircraft west = aircraftAt("DIVW", RJTT_LAT, RJTT_LON, 270.0, GS_KT, ALT_FT, 1500.0);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 90.0, LATERAL_NM);
        Aircraft east = aircraftAt("DIVE", offset[0], offset[1], 90.0, GS_KT, ALT_FT + 400.0, -1500.0);

        double expectedH = GeodeticUtils.calculateHorizontalDistance(
                west.getAircraftPosition(), east.getAircraftPosition());
        double expectedV = GeodeticUtils.calculateVerticalDistance(
                west.getAircraftPosition(), east.getAircraftPosition());

        RiskAssessment result = conflictDetector.calculateConflictRisk(west, east);

        assertTrue(result.getTimeToClosest() < 0.0, "past CPA / diverging");
        assertTrue(expectedH < 3.0 && expectedV < 1000.0);
        assertTrue(result.isCurrentSeparationViolation());
        assertFalse(result.isConflictPredicted());

        assertEquals(expectedH, result.getCurrentHorizontalDistance(), 1e-9);
        assertEquals(expectedV, result.getCurrentVerticalDistance(), 1e-9);
        assertTrue(
                Math.abs(result.getCurrentHorizontalDistance() - result.getClosestHorizontalDistance()) > 0.05,
                "current H must differ from CPA H (got now="
                        + result.getCurrentHorizontalDistance()
                        + " cpa="
                        + result.getClosestHorizontalDistance()
                        + ")");
        assertTrue(
                Math.abs(result.getCurrentVerticalDistance() - result.getClosestVerticalDistance()) > 50.0,
                "current V must differ from CPA V (got now="
                        + result.getCurrentVerticalDistance()
                        + " cpa="
                        + result.getClosestVerticalDistance()
                        + ")");
    }

    @Test
    @DisplayName("接近中・現在は基準外だが予測欠如: current H/V は現在測地で CPA と一致しない")
    void convergingPredictedOutsideNow_currentDistancesArePresentGeometryNotCpa() {
        // Head-on ~8 NM apart; vertical closing so CPA is under both minima while now is clear
        Aircraft eastbound = aircraftAt("APP1", RJTT_LAT, RJTT_LON, 90.0, GS_KT, ALT_FT, 1200.0);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 90.0, 8.0);
        Aircraft westbound =
                aircraftAt("APP2", offset[0], offset[1], 270.0, GS_KT, ALT_FT + 1800.0, -1200.0);

        double expectedH = GeodeticUtils.calculateHorizontalDistance(
                eastbound.getAircraftPosition(), westbound.getAircraftPosition());
        double expectedV = GeodeticUtils.calculateVerticalDistance(
                eastbound.getAircraftPosition(), westbound.getAircraftPosition());

        RiskAssessment result = conflictDetector.calculateConflictRisk(eastbound, westbound);

        assertTrue(result.getTimeToClosest() > 0.0 && Double.isFinite(result.getTimeToClosest()));
        assertTrue(expectedH >= 3.0 || expectedV >= 1000.0, "present geometry outside simultaneous min");
        assertFalse(result.isCurrentSeparationViolation());
        assertTrue(result.isConflictPredicted());

        assertEquals(expectedH, result.getCurrentHorizontalDistance(), 1e-9);
        assertEquals(expectedV, result.getCurrentVerticalDistance(), 1e-9);
        assertTrue(
                Math.abs(result.getCurrentHorizontalDistance() - result.getClosestHorizontalDistance()) > 0.5,
                "current H must differ from CPA H");
        assertTrue(
                Math.abs(result.getCurrentVerticalDistance() - result.getClosestVerticalDistance()) > 100.0,
                "current V must differ from CPA V");
    }

    @Test
    @DisplayName("過去 CPA は基準内だが現在は基準外: current false (M2)")
    void pastCpaButNowClear_notFlaggedCurrent() {
        // Opposite tracks already well past CPA; current >> minimum, CPA was close
        Aircraft westbound = aircraftAt("WEST", RJTT_LAT, RJTT_LON, 270.0, GS_KT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 90.0, 18.0);
        Aircraft eastbound = aircraftAt("EAST", offset[0], offset[1], 90.0, GS_KT);

        RiskAssessment result = conflictDetector.calculateConflictRisk(westbound, eastbound);

        double currentNm = GeodeticUtils.calculateHorizontalDistance(
                westbound.getAircraftPosition(), eastbound.getAircraftPosition());
        assertTrue(currentNm > 3.0, "current outside terminal minimum");
        assertTrue(result.getTimeToClosest() < 0.0);
        assertTrue(result.getClosestHorizontalDistance() < 3.0
                        || result.isSeparationViolation(),
                "CPA-based isSeparationViolation may still be true");
        assertFalse(result.isCurrentSeparationViolation());
        assertFalse(result.isConflictPredicted());
        assertFalse(result.isSeparationAlert());
    }

    @Test
    @DisplayName("相対速度 EPSILON 未満でも現在欠如 (M3)")
    void nearZeroRelativeSpeed_belowEpsilon_flagsCurrent() {
        // 0.19 kt ≈ 0.098 m/s horizontal < EPSILON 0.1 m/s
        assertCurrentOnBothSidesOfEpsilon(0.19);
    }

    @Test
    @DisplayName("相対速度 EPSILON 直上でも現在欠如 (M3)")
    void nearZeroRelativeSpeed_aboveEpsilon_flagsCurrent() {
        assertCurrentOnBothSidesOfEpsilon(0.20);
    }

    @Test
    @DisplayName("接近中の予測は conflictPredicted のまま (M4)")
    void approachingPredictedPair_keepsConflictPredictedSemantics() {
        Aircraft a = aircraftAt("APP1", RJTT_LAT, RJTT_LON, 90.0, GS_KT, ALT_FT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 90.0, 8.0);
        Aircraft b = aircraftAt("APP2", offset[0], offset[1], 270.0, GS_KT, ALT_FT);

        RiskAssessment result = conflictDetector.calculateConflictRisk(a, b);

        assertTrue(result.getTimeToClosest() >= 0.0
                && Double.isFinite(result.getTimeToClosest()));
        assertTrue(result.isConflictPredicted());
        // May also be currently inside once close, but prediction path unchanged
        assertTrue(result.isSeparationAlert());
    }

    @Test
    @DisplayName("垂直ちょうど 1000 ft は欠如でない（厳密 < 1000）")
    void verticalBoundary_exactlyThousandFeetIsNotCurrentViolation() {
        Aircraft base = aircraftAt("VBASE", RJTT_LAT, RJTT_LON, HEADING_DEG, GS_KT, ALT_FT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, LATERAL_NM);

        Aircraft under = aircraftAt("V999", offset[0], offset[1], HEADING_DEG, GS_KT, ALT_FT + 999.0);
        RiskAssessment underResult = conflictDetector.calculateConflictRisk(base, under);
        assertEquals(999.0, underResult.getCurrentVerticalDistance(), 1e-9);
        assertTrue(underResult.isCurrentSeparationViolation());

        Aircraft atLimit = aircraftAt("V1000", offset[0], offset[1], HEADING_DEG, GS_KT, ALT_FT + 1000.0);
        RiskAssessment atLimitResult = conflictDetector.calculateConflictRisk(base, atLimit);
        assertEquals(1000.0, atLimitResult.getCurrentVerticalDistance(), 1e-9);
        assertFalse(atLimitResult.isCurrentSeparationViolation(),
                "V == 1000 ft must not flag when comparison is strict <");
    }

    @Test
    @DisplayName("水平ちょうど適用海里は欠如でない（厳密 < required）")
    void horizontalBoundary_exactlyAtMinimumIsNotCurrentViolation() {
        Aircraft a = aircraftAt("HBASE", RJTT_LAT, RJTT_LON, HEADING_DEG, GS_KT, ALT_FT);
        final double requiredNm = 3.0;

        // Binary-search offset so geodetic H equals required exactly
        double lo = 2.9;
        double hi = 3.1;
        Aircraft bEq = null;
        double hEq = 0;
        for (int i = 0; i < 60; i++) {
            double mid = (lo + hi) / 2.0;
            double[] pos = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, mid);
            Aircraft cand = aircraftAt("HEQ", pos[0], pos[1], HEADING_DEG, GS_KT, ALT_FT);
            double h = GeodeticUtils.calculateHorizontalDistance(
                    a.getAircraftPosition(), cand.getAircraftPosition());
            if (h < requiredNm) {
                lo = mid;
            } else {
                hi = mid;
            }
            bEq = cand;
            hEq = h;
        }
        assertEquals(requiredNm, hEq, 1e-9, "search must land exactly on the horizontal minimum");
        RiskAssessment eq = conflictDetector.calculateConflictRisk(a, bEq);
        assertEquals(requiredNm, eq.getRequiredHorizontalSeparationNm(), 0.01);
        assertEquals(requiredNm, eq.getCurrentHorizontalDistance(), 1e-9);
        assertFalse(eq.isCurrentSeparationViolation(),
                "H == required must not flag when comparison is strict <");

        double[] under = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, 2.95);
        Aircraft bUnder = aircraftAt("HUND", under[0], under[1], HEADING_DEG, GS_KT, ALT_FT);
        RiskAssessment und = conflictDetector.calculateConflictRisk(a, bUnder);
        assertTrue(und.getCurrentHorizontalDistance() < requiredNm);
        assertTrue(und.isCurrentSeparationViolation());
    }

    private void assertCurrentOnBothSidesOfEpsilon(double deltaGsKt) {
        Aircraft a = aircraftAt("EPS1", RJTT_LAT, RJTT_LON, GS_KT);
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, LATERAL_NM);
        Aircraft b = aircraftAt("EPS2", offset[0], offset[1], GS_KT + deltaGsKt);

        RiskAssessment result = conflictDetector.calculateConflictRisk(a, b);

        assertTrue(result.isCurrentSeparationViolation(),
                "ΔGS=" + deltaGsKt + " kt must still flag current");
        assertFalse(Double.isNaN(result.getRiskLevel()));
        assertFalse(Double.isInfinite(result.getRiskLevel()));
        assertTrue(result.getRiskLevel() >= 30.0);
        // Prediction stays false when TCPA is infinite or non-positive
        if (result.getTimeToClosest() < 0 || result.getTimeToClosest() == Double.POSITIVE_INFINITY) {
            assertFalse(result.isConflictPredicted());
        }
    }

    private static Aircraft aircraftAt(String callsign, double lat, double lon, double groundSpeedKt) {
        return aircraftAt(callsign, lat, lon, HEADING_DEG, groundSpeedKt, ALT_FT, 0.0);
    }

    private static Aircraft aircraftAt(String callsign, double lat, double lon,
                                       double headingDeg, double groundSpeedKt) {
        return aircraftAt(callsign, lat, lon, headingDeg, groundSpeedKt, ALT_FT, 0.0);
    }

    private static Aircraft aircraftAt(String callsign, double lat, double lon,
                                       double headingDeg, double groundSpeedKt, double altitudeFt) {
        return aircraftAt(callsign, lat, lon, headingDeg, groundSpeedKt, altitudeFt, 0.0);
    }

    private static Aircraft aircraftAt(String callsign, double lat, double lon,
                                       double headingDeg, double groundSpeedKt,
                                       double altitudeFt, double verticalSpeedFpm) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(altitudeFt)),
                new AircraftVector(
                        new Heading(headingDeg),
                        new GroundSpeed(groundSpeedKt),
                        new VerticalSpeed(verticalSpeedFpm)),
                "HND", "RJTT", "ITM", "RJOO", "2026-11-29T00:00:00Z");
    }
}
