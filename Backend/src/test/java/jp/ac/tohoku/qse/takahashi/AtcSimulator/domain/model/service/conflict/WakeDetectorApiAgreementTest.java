package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.DEGREES_TO_RADIANS;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.EARTH_RADIUS;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.NAUTICAL_MILES_TO_KM;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.WakeTurbulenceCategory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils;

/**
 * Pins ConflictDetector + HorizontalSeparationRequirements agreement for wake/API fields
 * (spec/20261206-wake-detector-api-agreement). Distances are measured with GeodeticUtils.
 */
class WakeDetectorApiAgreementTest {

    private static final double SITE_LAT = HorizontalSeparationRequirements.DEFAULT_RADAR_SITE_LAT;
    private static final double SITE_LON = HorizontalSeparationRequirements.DEFAULT_RADAR_SITE_LON;
    private static final double ALT_FT = 10_000.0;
    private static final double HEADING_EAST = 90.0;
    private static final double GS_KT = 250.0;
    private static final double MIN_VERTICAL_FT = 1000.0;

    private ConflictDetector detector;

    @BeforeEach
    void setUp() {
        detector = new ConflictDetectorImpl();
    }

    @Nested
    @DisplayName("B: wake / current-violation boundaries")
    class Boundaries {

        @Test
        @DisplayName("B1: terminal H-M in-trail at 4.999 NM → WAKE 5.0, current true")
        void b1_underFiveNmWakeCurrentTrue() {
            Pair pair = heavyMediumInTrail(4.999);
            assertTrue(pair.horizontalNm < 5.0);
            assertTrue(pair.horizontalNm > 4.99);
            assertWakeHm(pair, true);
        }

        @Test
        @DisplayName("B2: terminal H-M in-trail at exactly 5.000 NM → WAKE 5.0, current false")
        void b2_exactlyFiveNmWakeCurrentFalse() {
            Pair pair = exactSameLatEastWestWakePair(5.0, "B787", "B738");
            assertEquals(5.0, pair.horizontalNm, 0.0);
            assertWakeHm(pair, false);
        }

        @Test
        @DisplayName("B3: terminal H-M in-trail at 5.001 NM → WAKE 5.0, current false")
        void b3_justOverFiveNmWakeCurrentFalse() {
            Pair pair = heavyMediumInTrail(5.001);
            assertTrue(pair.horizontalNm > 5.0);
            assertWakeHm(pair, false);
        }

        @Test
        @DisplayName("B4: vertical exactly 1000.0 ft → WAKE remains, current false")
        void b4_verticalExactlyThousandWakeNoCurrent() {
            Pair pair = heavyMediumInTrail(4.2, MIN_VERTICAL_FT);
            assertEquals(MIN_VERTICAL_FT, pair.verticalFt, 0.0);
            assertWakeHm(pair, false);
        }

        @Test
        @DisplayName("B5: vertical 1000.1 ft → not wake, TERMINAL 3.0, current false")
        void b5_verticalJustOverThousandDropsWake() {
            Pair pair = heavyMediumInTrail(4.2, 1000.1);
            assertTrue(pair.verticalFt > MIN_VERTICAL_FT);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("B6: horizontal exactly 15.000 NM → WAKE 5.0, current false")
        void b6_exactlyFifteenNmStillWake() {
            Pair pair = exactSameLatEastWestWakePair(15.0, "B787", "B738");
            assertEquals(15.0, pair.horizontalNm, 0.0);
            assertWakeHm(pair, false);
        }

        @Test
        @DisplayName("B7: horizontal 15.001 NM → TERMINAL 3.0")
        void b7_justOverFifteenNmNotWake() {
            Pair pair = heavyMediumInTrail(15.001);
            assertTrue(pair.horizontalNm > 15.0);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("B8: heading diff 30.0° inclusive WAKE; 30.001° TERMINAL; wrap 359/1 WAKE")
        void b8_headingToleranceInclusiveAndWrap() {
            Pair atThirty = inTrailWithHeadings(4.2, HEADING_EAST, HEADING_EAST + 30.0, "B787", "B738", 0.0);
            assertWakeHm(atThirty, true);

            Pair justOver = inTrailWithHeadings(4.2, HEADING_EAST, HEADING_EAST + 30.001, "B787", "B738", 0.0);
            assertApplied(justOver, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);

            Pair wrap = inTrailWithHeadings(4.2, 359.0, 1.0, "B787", "B738", 0.0);
            assertWakeHm(wrap, true);
        }

        @Test
        @DisplayName("B9: relative bearing 135° and 225° inclusive WAKE; 134.9 / 225.1 TERMINAL")
        void b9_relativeBearingInclusiveEdges() {
            assertWakeHm(atRelativeBearingExact(4.2, 135.0), true);
            assertWakeHm(atRelativeBearingExact(4.2, 225.0), true);

            Pair justInsideLow = atRelativeBearingNear(4.2, 134.9);
            assertTrue(justInsideLow.measuredRelativeBearing < 135.0);
            assertApplied(justInsideLow, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);

            Pair justOutsideHigh = atRelativeBearingNear(4.2, 225.1);
            assertTrue(justOutsideHigh.measuredRelativeBearing > 225.0);
            assertApplied(justOutsideHigh, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("B10: both at site 40.0 NM inclusive → WAKE; one at 40.001 → ENROUTE 5.0")
        void b10_siteRadiusInclusiveVsOutside() {
            AircraftPosition sitePos = position(SITE_LAT, SITE_LON, 0);
            double[] atForty = exactDistanceFromSite(40.0);
            assertEquals(40.0, GeodeticUtils.calculateHorizontalDistance(
                    sitePos, position(atForty[0], atForty[1], 0)), 0.0);

            Pair inside = pairNearSiteBoundaryInside();
            assertTrue(inside.siteNmLeader <= 40.0);
            assertTrue(inside.siteNmFollower <= 40.0);
            assertEquals(40.0, Math.max(inside.siteNmLeader, inside.siteNmFollower), 0.0);
            assertWakeHm(inside, true);

            Pair outside = pairWithOneBeyondSite(40.001);
            assertTrue(outside.siteNmLeader > 40.0 || outside.siteNmFollower > 40.0);
            assertTrue(Math.max(outside.siteNmLeader, outside.siteNmFollower) >= 40.001);
            // Base and wake table are both 5.0 → kind stays ENROUTE; 4.2 NM is still a current violation.
            assertApplied(outside, 5.0, HorizontalMinimumKind.ENROUTE, null, null, true);
            assertNotEquals(HorizontalMinimumKind.WAKE, outside.assessment.getHorizontalMinimumKind());
        }

        @Test
        @DisplayName("B11: site-out J-M in-trail → WAKE 7.0 J-M")
        void b11_enrouteSuperMediumWakeSeven() {
            Pair pair = inTrailOutsideTerminal(4.2, "A388", "B738", 0.0);
            assertTrue(pair.siteNmLeader > 40.0 && pair.siteNmFollower > 40.0);
            assertApplied(
                    pair,
                    7.0,
                    HorizontalMinimumKind.WAKE,
                    WakeTurbulenceCategory.SUPER,
                    WakeTurbulenceCategory.MEDIUM,
                    true);
        }
    }

    @Nested
    @DisplayName("N: detector/API agreement and non-regression")
    class NormalOps {

        @Test
        @DisplayName("N3: applied matches resolve; flags use same requiredNm (D1-sensitive)")
        void n3_detectorAppliedMatchesResolveAndFlags() {
            Pair pair = heavyMediumInTrail(4.2);
            AppliedHorizontalSeparation resolved =
                    HorizontalSeparationRequirements.resolve(pair.leader, pair.follower);
            AppliedHorizontalSeparation applied = pair.assessment.getAppliedHorizontalSeparation();

            assertNotEquals(3.0, resolved.requiredNm());
            assertEquals(resolved.requiredNm(), applied.requiredNm(), 0.0);
            assertEquals(resolved.kind(), applied.kind());
            assertEquals(resolved.wakeLeaderCategory(), applied.wakeLeaderCategory());
            assertEquals(resolved.wakeFollowerCategory(), applied.wakeFollowerCategory());

            boolean expectedCurrent =
                    pair.horizontalNm < applied.requiredNm() && pair.verticalFt < MIN_VERTICAL_FT;
            assertEquals(expectedCurrent, pair.assessment.isCurrentSeparationViolation());
            assertTrue(pair.assessment.isCurrentSeparationViolation());
            assertEquals(5.0, applied.requiredNm(), 0.0);
            assertEquals(HorizontalMinimumKind.WAKE, applied.kind());

            // At 4.2 NM, TERMINAL 3.0 would not be a current violation — catches D1 swap.
            assertFalse(pair.horizontalNm < 3.0);
            assertTrue(pair.horizontalNm < 5.0);
        }

        @Test
        @DisplayName("N4: crossing 90° heading diff → TERMINAL 3.0")
        void n4_crossingNotInTrail() {
            Pair pair = inTrailWithHeadings(4.2, HEADING_EAST, HEADING_EAST + 90.0, "B787", "B738", 0.0);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("N5: opposite 180° → TERMINAL 3.0")
        void n5_oppositeNotInTrail() {
            Pair pair = inTrailWithHeadings(4.2, HEADING_EAST, HEADING_EAST + 180.0, "B787", "B738", 0.0);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("N6: M then H in trail → TERMINAL 3.0 (no wake uplift)")
        void n6_mediumThenHeavyNoWake() {
            Pair pair = inTrailWithTypes(4.2, "B738", "B787", 0.0);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, false);
        }

        @Test
        @DisplayName("N7: A388 then B738 in terminal → WAKE 7.0 J-M")
        void n7_superMediumInTerminal() {
            Pair pair = inTrailWithTypes(4.2, "A388", "B738", 0.0);
            assertApplied(
                    pair,
                    7.0,
                    HorizontalMinimumKind.WAKE,
                    WakeTurbulenceCategory.SUPER,
                    WakeTurbulenceCategory.MEDIUM,
                    true);
        }

        @Test
        @DisplayName("N8: terminal M-M at 2.5 NM → TERMINAL 3.0, current true, no wake categories")
        void n8_mediumMediumTerminalCurrent() {
            Pair pair = inTrailWithTypes(2.5, "B738", "A320", 0.0);
            assertTrue(pair.horizontalNm < 3.0);
            assertApplied(pair, 3.0, HorizontalMinimumKind.TERMINAL, null, null, true);
            assertNull(pair.assessment.getAppliedHorizontalSeparation().wakeLeaderCategory());
            assertNull(pair.assessment.getAppliedHorizontalSeparation().wakeFollowerCategory());
        }

        @Test
        @DisplayName("N9: M-M same speed parallel TCPA ∞ → current true (#153)")
        void n9_parallelSameSpeedCurrentViolation() {
            Pair pair = inTrailWithTypes(2.5, "B738", "A320", 0.0);
            assertEquals(Double.POSITIVE_INFINITY, pair.assessment.getTimeToClosest());
            assertTrue(pair.assessment.isCurrentSeparationViolation());
            assertFalse(pair.assessment.isConflictPredicted());
            assertEquals(HorizontalMinimumKind.TERMINAL, pair.assessment.getHorizontalMinimumKind());
            assertEquals(3.0, pair.assessment.getRequiredHorizontalSeparationNm(), 0.0);
        }

        @Test
        @DisplayName("N10: H-H in trail 3.5 NM via detector → WAKE 4.0 H-H, current true")
        void n10_heavyHeavyWakeFour() {
            Pair pair = inTrailWithTypes(3.5, "B787", "B777", 0.0);
            assertTrue(pair.horizontalNm > 3.0);
            assertTrue(pair.horizontalNm < 4.0);
            assertApplied(
                    pair,
                    4.0,
                    HorizontalMinimumKind.WAKE,
                    WakeTurbulenceCategory.HEAVY,
                    WakeTurbulenceCategory.HEAVY,
                    true);
        }
    }

    private void assertWakeHm(Pair pair, boolean currentViolation) {
        assertApplied(
                pair,
                5.0,
                HorizontalMinimumKind.WAKE,
                WakeTurbulenceCategory.HEAVY,
                WakeTurbulenceCategory.MEDIUM,
                currentViolation);
    }

    private void assertApplied(
            Pair pair,
            double requiredNm,
            HorizontalMinimumKind kind,
            WakeTurbulenceCategory leaderCat,
            WakeTurbulenceCategory followerCat,
            boolean currentViolation) {
        AppliedHorizontalSeparation resolved =
                HorizontalSeparationRequirements.resolve(pair.leader, pair.follower);
        AppliedHorizontalSeparation applied = pair.assessment.getAppliedHorizontalSeparation();

        assertEquals(requiredNm, resolved.requiredNm(), 0.0);
        assertEquals(kind, resolved.kind());
        assertEquals(leaderCat, resolved.wakeLeaderCategory());
        assertEquals(followerCat, resolved.wakeFollowerCategory());

        assertEquals(resolved.requiredNm(), applied.requiredNm(), 0.0);
        assertEquals(resolved.kind(), applied.kind());
        assertEquals(resolved.wakeLeaderCategory(), applied.wakeLeaderCategory());
        assertEquals(resolved.wakeFollowerCategory(), applied.wakeFollowerCategory());

        assertEquals(requiredNm, pair.assessment.getRequiredHorizontalSeparationNm(), 0.0);
        assertEquals(kind, pair.assessment.getHorizontalMinimumKind());
        assertEquals(currentViolation, pair.assessment.isCurrentSeparationViolation());

        boolean expected =
                pair.horizontalNm < requiredNm && pair.verticalFt < MIN_VERTICAL_FT;
        assertEquals(expected, pair.assessment.isCurrentSeparationViolation());
    }

    private Pair heavyMediumInTrail(double separationNm) {
        return heavyMediumInTrail(separationNm, 0.0);
    }

    private Pair heavyMediumInTrail(double separationNm, double verticalFt) {
        return inTrailWithTypes(separationNm, "B787", "B738", verticalFt);
    }

    private Pair inTrailWithTypes(double separationNm, String leaderType, String followerType, double verticalFt) {
        return inTrailWithHeadings(separationNm, HEADING_EAST, HEADING_EAST, leaderType, followerType, verticalFt);
    }

    private Pair inTrailWithHeadings(
            double separationNm,
            double leaderHeading,
            double followerHeading,
            String leaderType,
            String followerType,
            double verticalFt) {
        // Leader near site; follower behind on reciprocal of leader heading.
        double[] leaderOffset = measuredOffset(SITE_LAT, SITE_LON, 0.0, 5.0);
        double backBearing = GeodeticUtils.normalizeAngle(leaderHeading + 180.0);
        double[] followerOffset =
                measuredOffset(leaderOffset[0], leaderOffset[1], backBearing, separationNm);
        Aircraft leader = aircraft("LDR", leaderType, leaderOffset[0], leaderOffset[1], ALT_FT, leaderHeading);
        Aircraft follower = aircraft(
                "FLW", followerType, followerOffset[0], followerOffset[1], ALT_FT + verticalFt, followerHeading);
        return assess(leader, follower);
    }

    private Pair inTrailOutsideTerminal(
            double separationNm, String leaderType, String followerType, double verticalFt) {
        double[] leaderOffset = measuredOffset(SITE_LAT, SITE_LON, 90.0, 55.0);
        double[] followerOffset =
                measuredOffset(leaderOffset[0], leaderOffset[1], 270.0, separationNm);
        Aircraft leader = aircraft("LDR", leaderType, leaderOffset[0], leaderOffset[1], ALT_FT, HEADING_EAST);
        Aircraft follower = aircraft(
                "FLW", followerType, followerOffset[0], followerOffset[1], ALT_FT + verticalFt, HEADING_EAST);
        Pair pair = assess(leader, follower);
        assertTrue(pair.siteNmLeader > 40.0);
        assertTrue(pair.siteNmFollower > 40.0);
        return pair;
    }

    private Pair atRelativeBearingExact(double separationNm, double relativeBearingDeg) {
        return atRelativeBearing(separationNm, relativeBearingDeg, true);
    }

    private Pair atRelativeBearingNear(double separationNm, double relativeBearingDeg) {
        return atRelativeBearing(separationNm, relativeBearingDeg, false);
    }

    private Pair atRelativeBearing(double separationNm, double relativeBearingDeg, boolean requireBitExact) {
        double[] leaderOffset = measuredOffset(SITE_LAT, SITE_LON, 0.0, 5.0);
        // isFollower uses PositionUtils plate bearing after Latitude/Longitude normalize.
        double[] followerOffset = requireBitExact
                ? placeAtMeasuredRelativeBearing(
                        leaderOffset[0], leaderOffset[1], HEADING_EAST, relativeBearingDeg, separationNm)
                : placeNearRelativeBearing(
                        leaderOffset[0], leaderOffset[1], HEADING_EAST, relativeBearingDeg, separationNm);
        AircraftPosition leaderPos = position(leaderOffset[0], leaderOffset[1], 0);
        AircraftPosition followerPos = position(followerOffset[0], followerOffset[1], 0);
        double measuredRel = measuredRelativeBearing(leaderPos, followerPos, HEADING_EAST);
        if (requireBitExact) {
            assertEquals(relativeBearingDeg, measuredRel, 0.0,
                    "fixture relative bearing must be bit-exact for inclusive edges");
        } else {
            assertEquals(relativeBearingDeg, measuredRel, 0.05);
        }
        double measuredNm = GeodeticUtils.calculateHorizontalDistance(leaderPos, followerPos);
        assertEquals(separationNm, measuredNm, 0.05);
        Aircraft leader = aircraft("LDR", "B787", leaderOffset[0], leaderOffset[1], ALT_FT, HEADING_EAST);
        Aircraft follower = aircraft(
                "FLW", "B738", followerPos.latitude.toDouble(), followerPos.longitude.toDouble(),
                ALT_FT, HEADING_EAST);
        Pair pair = assess(leader, follower);
        return new Pair(
                pair.leader,
                pair.follower,
                pair.assessment,
                pair.horizontalNm,
                pair.verticalFt,
                pair.siteNmLeader,
                pair.siteNmFollower,
                measuredRel);
    }

    private static double[] placeNearRelativeBearing(
            double lat, double lon, double headingDeg, double relativeBearingDeg, double targetNm) {
        AircraftPosition leader = position(lat, lon, 0);
        double leaderLat = leader.latitude.toDouble();
        double leaderLon = leader.longitude.toDouble();
        double abs = GeodeticUtils.normalizeAngle(headingDeg + relativeBearingDeg);
        double brgRad = Math.toRadians(abs);
        double lo = 0.0;
        double hi = 1.0;
        double baseLat = leaderLat;
        double baseLon = leaderLon;
        for (int i = 0; i < 80; i++) {
            double scale = (lo + hi) / 2.0;
            baseLat = leaderLat + Math.cos(brgRad) * scale;
            baseLon = leaderLon + Math.sin(brgRad) * scale;
            double d = GeodeticUtils.calculateHorizontalDistance(leader, position(baseLat, baseLon, 0));
            if (d > targetNm) {
                hi = scale;
            } else {
                lo = scale;
            }
        }
        AircraftPosition follower = position(baseLat, baseLon, 0);
        return new double[] {
            follower.latitude.toDouble(),
            follower.longitude.toDouble(),
            GeodeticUtils.calculateHorizontalDistance(leader, follower)
        };
    }

    /**
     * ULP-search around a plate step so that, after Latitude/Longitude normalization,
     * {@link PositionUtils#calculateBearingToTarget} yields a bit-exact relative bearing.
     */
    private static double[] placeAtMeasuredRelativeBearing(
            double lat, double lon, double headingDeg, double relativeBearingDeg, double targetNm) {
        AircraftPosition leader = position(lat, lon, 0);
        // Use post-normalize leader coordinates — raw doubles can disagree after Latitude/Longitude.
        double leaderLat = leader.latitude.toDouble();
        double leaderLon = leader.longitude.toDouble();
        double abs = GeodeticUtils.normalizeAngle(headingDeg + relativeBearingDeg);
        double brgRad = Math.toRadians(abs);
        double lo = 0.0;
        double hi = 1.0;
        double baseLat = leaderLat;
        double baseLon = leaderLon;
        for (int i = 0; i < 80; i++) {
            double scale = (lo + hi) / 2.0;
            baseLat = leaderLat + Math.cos(brgRad) * scale;
            baseLon = leaderLon + Math.sin(brgRad) * scale;
            double d = GeodeticUtils.calculateHorizontalDistance(leader, position(baseLat, baseLon, 0));
            if (d > targetNm) {
                hi = scale;
            } else {
                lo = scale;
            }
        }
        // Latitude/Longitude normalize nudges the plate step; walk ULPs around the seed.
        for (int di = -8000; di <= 8000; di++) {
            double latI = ulpOffset(baseLat, di);
            for (int dj = -8000; dj <= 8000; dj++) {
                double lonJ = ulpOffset(baseLon, dj);
                AircraftPosition follower = position(latI, lonJ, 0);
                if (measuredRelativeBearing(leader, follower, headingDeg) != relativeBearingDeg) {
                    continue;
                }
                double d = GeodeticUtils.calculateHorizontalDistance(leader, follower);
                if (Math.abs(d - targetNm) <= 0.05) {
                    return new double[] {
                        follower.latitude.toDouble(), follower.longitude.toDouble(), d
                    };
                }
            }
        }
        throw new IllegalStateException(
                "Could not construct bit-exact relative bearing " + relativeBearingDeg);
    }

    private static double ulpOffset(double value, int ulps) {
        return Double.longBitsToDouble(Double.doubleToLongBits(value) + ulps);
    }

    private static double measuredRelativeBearing(
            AircraftPosition leader, AircraftPosition follower, double headingDeg) {
        double bearing = PositionUtils.calculateBearingToTarget(
                leader, follower.latitude.toDouble(), follower.longitude.toDouble());
        return GeodeticUtils.normalizeAngle(bearing - headingDeg);
    }

    private Pair exactSameLatEastWestWakePair(double exactNm, String leaderType, String followerType) {
        double[] coords = exactSameLatPair(exactNm);
        Aircraft leader = aircraft("LDR", leaderType, coords[0], coords[1], ALT_FT, HEADING_EAST);
        Aircraft follower = aircraft("FLW", followerType, coords[0], coords[2], ALT_FT, HEADING_EAST);
        Pair pair = assess(leader, follower);
        assertEquals(exactNm, pair.horizontalNm, 0.0);
        assertTrue(pair.siteNmLeader <= 40.0 && pair.siteNmFollower <= 40.0);
        return pair;
    }

    private Pair pairNearSiteBoundaryInside() {
        double[] atForty = exactDistanceFromSite(40.0);
        // Follower at exact 40 NM west-ish; leader 4.2 NM east of follower (toward site), both eastbound.
        double[] leaderPos = measuredOffset(atForty[0], atForty[1], HEADING_EAST, 4.2);
        Aircraft leader = aircraft("LDR", "B787", leaderPos[0], leaderPos[1], ALT_FT, HEADING_EAST);
        Aircraft follower = aircraft("FLW", "B738", atForty[0], atForty[1], ALT_FT, HEADING_EAST);
        Pair pair = assess(leader, follower);
        assertTrue(pair.horizontalNm > 3.0 && pair.horizontalNm < 5.0);
        return pair;
    }

    private Pair pairWithOneBeyondSite(double beyondNm) {
        double[] far = measuredOffset(SITE_LAT, SITE_LON, 270.0, beyondNm);
        double[] farther = measuredOffset(far[0], far[1], 270.0, 4.2);
        Aircraft leader = aircraft("LDR", "B787", far[0], far[1], ALT_FT, HEADING_EAST);
        Aircraft follower = aircraft("FLW", "B738", farther[0], farther[1], ALT_FT, HEADING_EAST);
        return assess(leader, follower);
    }

    private Pair assess(Aircraft leader, Aircraft follower) {
        double horizontal = GeodeticUtils.calculateHorizontalDistance(
                leader.getAircraftPosition(), follower.getAircraftPosition());
        double vertical = GeodeticUtils.calculateVerticalDistance(
                leader.getAircraftPosition(), follower.getAircraftPosition());
        double siteL = HorizontalSeparationRequirements.distanceToRadarSiteNm(leader.getAircraftPosition());
        double siteF = HorizontalSeparationRequirements.distanceToRadarSiteNm(follower.getAircraftPosition());
        RiskAssessment assessment = detector.calculateConflictRisk(leader, follower);
        assertNotNull(assessment);
        return new Pair(leader, follower, assessment, horizontal, vertical, siteL, siteF, Double.NaN);
    }

    /**
     * Same-latitude east-west pair whose planar distance is bit-exact {@code targetNm}.
     * @return [lat, lonLeader, lonFollower]
     */
    private static double[] exactSameLatPair(double targetNm) {
        double wantDeg = targetNm * NAUTICAL_MILES_TO_KM / (EARTH_RADIUS * DEGREES_TO_RADIANS);
        for (int i = 0; i < 3_000_000; i++) {
            double lat = 35.40 + i * 1e-7;
            if (lat > 35.70) {
                break;
            }
            double dLon = wantDeg / Math.cos(Math.toRadians(lat));
            double lonLeader = 139.75;
            double lonFollower = lonLeader - dLon;
            double measured = GeodeticUtils.calculateHorizontalDistance(
                    position(lat, lonLeader, 0), position(lat, lonFollower, 0));
            if (measured == targetNm) {
                double siteL = GeodeticUtils.calculateHorizontalDistance(
                        position(SITE_LAT, SITE_LON, 0), position(lat, lonLeader, 0));
                double siteF = GeodeticUtils.calculateHorizontalDistance(
                        position(SITE_LAT, SITE_LON, 0), position(lat, lonFollower, 0));
                if (siteL <= 40.0 && siteF <= 40.0) {
                    return new double[] {lat, lonLeader, lonFollower};
                }
            }
        }
        throw new IllegalStateException("Could not construct bit-exact " + targetNm + " NM pair in terminal");
    }

    private static double[] exactDistanceFromSite(double targetNm) {
        double wantDeg = targetNm * NAUTICAL_MILES_TO_KM / (EARTH_RADIUS * DEGREES_TO_RADIANS);
        for (int i = 0; i < 2_000_000; i++) {
            double lat = SITE_LAT + (i - 1_000_000) * 1e-7;
            double dLat = lat - SITE_LAT;
            double avgLat = (SITE_LAT + lat) / 2.0;
            double corrSq = wantDeg * wantDeg - dLat * dLat;
            if (corrSq <= 0) {
                continue;
            }
            double dLon = Math.sqrt(corrSq) / Math.cos(Math.toRadians(avgLat));
            double lon = SITE_LON - dLon;
            double measured = GeodeticUtils.calculateHorizontalDistance(
                    position(SITE_LAT, SITE_LON, 0), position(lat, lon, 0));
            if (measured == targetNm) {
                return new double[] {lat, lon};
            }
        }
        throw new IllegalStateException("Could not construct bit-exact site distance " + targetNm);
    }

    private static double[] measuredOffset(double lat, double lon, double bearingDeg, double targetNm) {
        double lo = targetNm * 0.999;
        double hi = targetNm * 1.001;
        double[] best = null;
        double bestErr = Double.POSITIVE_INFINITY;
        for (int i = 0; i < 80; i++) {
            double mid = (lo + hi) / 2.0;
            double[] p = GeodeticUtils.offsetPointNm(lat, lon, bearingDeg, mid);
            double d = GeodeticUtils.calculateHorizontalDistance(
                    position(lat, lon, 0), position(p[0], p[1], 0));
            double err = Math.abs(d - targetNm);
            if (err < bestErr) {
                bestErr = err;
                best = new double[] {p[0], p[1], d};
            }
            if (d == targetNm) {
                return best;
            }
            if (d > targetNm) {
                hi = mid;
            } else {
                lo = mid;
            }
        }
        assertNotNull(best);
        assertTrue(bestErr < 1e-9, "measured offset err " + bestErr + " for target " + targetNm);
        return best;
    }

    private static AircraftPosition position(double lat, double lon, double alt) {
        return new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(alt));
    }

    private static Aircraft aircraft(
            String callsign, String type, double lat, double lon, double alt, double heading) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType(type),
                position(lat, lon, alt),
                new AircraftVector(new Heading(heading), new GroundSpeed(GS_KT), new VerticalSpeed(0)), Optional.of(AirportIata.of("HND")), Optional.of(AirportIcao.of("RJTT")), Optional.of(AirportIata.of("NRT")), Optional.of(AirportIcao.of("RJAA")),
                "2026-12-06T00:00:00Z");
    }

    private record Pair(
            Aircraft leader,
            Aircraft follower,
            RiskAssessment assessment,
            double horizontalNm,
            double verticalFt,
            double siteNmLeader,
            double siteNmFollower,
            double measuredRelativeBearing) {}
}
