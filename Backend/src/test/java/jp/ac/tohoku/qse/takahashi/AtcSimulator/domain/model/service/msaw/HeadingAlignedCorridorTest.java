package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;
import static org.junit.jupiter.api.Assertions.*;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.*;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.MsaCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

/**
 * Spec 20261206-msaw-heading-aligned-corridor: B1–B8, N1–N11, wiring pins, accepted diffs.
 */
@DisplayName("MSAW heading-aligned corridor selection")
class HeadingAlignedCorridorTest {

    private static final double RJTT_16L_COURSE = 149.88;
    private static final double RJTT_22_COURSE = 215.01;
    private static final double RJTT_34L_COURSE = 329.88;
    private static final double RJTT_ELEVATION_FT = 20.0;
    private static final double FLOOR_GRADIENT_FT_PER_NM = 300.0;
    private static final double GLIDEPATH_FT_PER_NM = 318.0;

    private MsawDetector msawDetector;
    private MsaCatalog msaCatalog;
    private RunwayCatalog runwayCatalog;
    private RunwayDefinition rwy16L;
    private RunwayDefinition rwy16R;
    private RunwayDefinition rwy22;
    private RunwayDefinition rwy34L;
    private RunwayDefinition rwy04;

    @BeforeEach
    void setUp() {
        msaCatalog = new MsaCatalog();
        runwayCatalog = new RunwayCatalog();
        msawDetector = new MsawDetector(msaCatalog, runwayCatalog);
        rwy16L = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "16L").orElseThrow();
        rwy16R = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "16R").orElseThrow();
        rwy22 = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "22").orElseThrow();
        rwy34L = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
        rwy04 = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "04").orElseThrow();
        assertEquals(RJTT_16L_COURSE, rwy16L.heading(), 1e-9);
        assertEquals(RJTT_22_COURSE, rwy22.heading(), 1e-9);
        assertEquals(RJTT_34L_COURSE, rwy34L.heading(), 1e-9);
    }

    @Nested
    @DisplayName("Boundary / targeted fix (B)")
    class BoundaryTests {

        @Test
        @DisplayName("B1: 16L 1.3 NM left 0.8 NM track 149.88 selects 16L")
        void b1_selects16LAt1p3NmLeft0p8() {
            assertEquals("16L", selectAt(pointLeftOf16L(1.3, 0.8), RJTT_16L_COURSE).designator());
            assertEquals(
                    "22",
                    selectAtIgnoringAlignment(pointLeftOf16L(1.3, 0.8)).designator(),
                    "fixture must be the overlap where |xtk| alone picks 22");
        }

        @Test
        @DisplayName("B2: 16L 1.5 NM left 0.8 NM track 149.88 selects 16L")
        void b2_selects16LAt1p5NmLeft0p8() {
            assertEquals("16L", selectAt(pointLeftOf16L(1.5, 0.8), RJTT_16L_COURSE).designator());
        }

        @Test
        @DisplayName("B3: 16L 1.7 NM left 0.8 NM track 149.88 selects 16L")
        void b3_selects16LAt1p7NmLeft0p8() {
            assertEquals("16L", selectAt(pointLeftOf16L(1.7, 0.8), RJTT_16L_COURSE).designator());
        }

        @Test
        @DisplayName("B4: B2 geometry at glideslope 160–180 kt → no alert (clears main MSA/PREDICTED)")
        void b4_noAlertOnSkewedParallelFinal() {
            double[] point = pointLeftOf16L(1.5, 0.8);
            for (double gs : new double[] {160.0, 170.0, 180.0}) {
                double alt = RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 1.5;
                Aircraft aircraft = createAircraft(
                        "B4_" + (int) gs, point[0], point[1], alt, RJTT_16L_COURSE, gs, -gs * 5.3);
                MsawAlert alert = msawDetector.detectAlert(aircraft);
                assertNull(alert, "gs=" + gs + " must be quiet after selecting 16L (got " + alert + ")");
            }
        }

        @Test
        @DisplayName("B5: B2 position with track 215.01 selects 22")
        void b5_true22ApproachSelects22() {
            assertEquals("22", selectAt(pointLeftOf16L(1.5, 0.8), RJTT_22_COURSE).designator());
        }

        @Test
        @DisplayName("B6: exactly 30.0° from 16L course still prefers 16L")
        void b6_exactlyThirtyDegreesIncludes16L() {
            assertEquals(30.0, ClosestCenterlineRunway.APPROACH_COURSE_ALIGNMENT_MAX_DEG, 0.0);
            double[] point = pointLeftOf16L(1.5, 0.8);
            double track = RJTT_16L_COURSE + 30.0;
            assertEquals(30.0, ClosestCenterlineRunway.smallestHeadingDelta(track, RJTT_16L_COURSE), 0.0);
            assertTrue(ClosestCenterlineRunway.smallestHeadingDelta(track, RJTT_22_COURSE) > 30.0);
            assertEquals("16L", selectAt(point, track).designator());
        }

        @Test
        @DisplayName("B7: 30.002° outside 16L gate falls back; does not select 16L")
        void b7_justOutsideThirtyDoesNotSelect16L() {
            assertEquals(30.0, ClosestCenterlineRunway.APPROACH_COURSE_ALIGNMENT_MAX_DEG, 0.0);
            double[] point = pointLeftOf16L(1.5, 0.8);
            double track = RJTT_16L_COURSE + 30.002;
            double delta16L = ClosestCenterlineRunway.smallestHeadingDelta(track, RJTT_16L_COURSE);
            double delta22 = ClosestCenterlineRunway.smallestHeadingDelta(track, RJTT_22_COURSE);
            assertEquals(30.002, delta16L, 1e-9);
            assertTrue(delta16L > 30.0);
            assertTrue(delta22 > 30.0);
            ClosestCenterlineRunway.Selection selected = selectAt(point, track);
            assertNotEquals("16L", selected.designator());
            assertEquals("22", selected.designator());
        }

        @Test
        @DisplayName("B8: 16L 3.0 NM left 0.8 NM still selects 16L")
        void b8_threeNmStill16L() {
            assertEquals("16L", selectAt(pointLeftOf16L(3.0, 0.8), RJTT_16L_COURSE).designator());
        }
    }

    @Nested
    @DisplayName("Wiring: current and predicted track arguments")
    class TrackWiringTests {

        @Test
        @DisplayName("Predicted checkApproachCorridor uses vector.trackDeg (not 0 / +180 / heading)")
        void predictedCorridorUsesGroundTrack() {
            // 16L 2.5 NM left 0.8, track=course, heading=course+35°, 140 kt on glide → quiet.
            // Predicted point is still in the 16L/22 overlap: track keeps 16L (above floor);
            // track 0.0, track+180, or heading (+35) would pick 22 and raise LOW/PREDICTED.
            double[] point = pointLeftOf16L(2.5, 0.8);
            double heading = RJTT_16L_COURSE + 35.0;
            double track = RJTT_16L_COURSE;
            assertNotEquals(heading, track);
            assertTrue(ClosestCenterlineRunway.smallestHeadingDelta(heading, track) > 30.0);

            Aircraft aircraft = createAircraftWithTrack(
                    "WIRING_PRED",
                    point[0],
                    point[1],
                    RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 2.5,
                    heading,
                    track,
                    140,
                    -140 * 5.3);
            AircraftPosition predicted = GeodeticUtils.predictPosition(
                    aircraft.getAircraftPosition(),
                    aircraft.getAircraftVector(),
                    msaCatalog.getPredictionTimeSeconds());
            ClosestCenterlineRunway.Selection withTrack = selectAt(
                    new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()}, track);
            ClosestCenterlineRunway.Selection withZero = selectAt(
                    new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()}, 0.0);
            ClosestCenterlineRunway.Selection withReciprocal = selectAt(
                    new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()},
                    track + 180.0);
            ClosestCenterlineRunway.Selection withHeading = selectAt(
                    new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()}, heading);
            assertNotNull(withTrack);
            assertEquals("16L", withTrack.designator());
            assertNotNull(withZero);
            assertEquals("22", withZero.designator());
            assertEquals("22", withReciprocal.designator());
            assertEquals("22", withHeading.designator());
            assertNotEquals(withTrack.designator(), withZero.designator());

            assertNull(
                    msawDetector.detectAlert(aircraft),
                    "correct track at predicted must stay quiet; 0/+180/heading mutants raise LOW/PREDICTED");
        }

        @Test
        @DisplayName("Current checkApproachCorridor uses trackDeg, not heading (35° crab)")
        void currentCorridorUsesGroundTrackNotHeading() {
            // Overlap where heading+35° falls back to 22 but track keeps 16L.
            double[] point = pointLeftOf16L(1.5, 0.8);
            double heading = RJTT_16L_COURSE + 35.0;
            double track = RJTT_16L_COURSE;
            assertNotEquals(heading, track);
            ClosestCenterlineRunway.Selection byTrack = selectAt(point, track);
            ClosestCenterlineRunway.Selection byHeading = selectAt(point, heading);
            assertEquals("16L", byTrack.designator());
            assertEquals("22", byHeading.designator());
            assertNotEquals(byTrack.designator(), byHeading.designator());

            double floor16L =
                    RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * byTrack.alongTrackNm();
            double floor22 =
                    RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * byHeading.alongTrackNm();
            assertNotEquals(floor16L, floor22, 0.5);
            // Below 16L floor but above 22 floor → LOW/CURRENT only when current uses track.
            double altFt = floor16L - 10.0;
            assertTrue(altFt > floor22);
            Aircraft aircraft = createAircraftWithTrack(
                    "WIRING_CUR", point[0], point[1], altFt, heading, track, 10, 0);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert);
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
            assertEquals(floor16L, alert.msaFt(), 1.0);
        }
    }

    @Nested
    @DisplayName("Accepted behaviour change vs main (self-check 24)")
    class AcceptedBehaviourChangeTests {

        @Test
        @DisplayName("Cleared: 16L left 0.8 parallel final is none (was MSA/PREDICTED on main)")
        void clearedCrossingFalseMsawPredicted() {
            // Representative of the 26 MSA/PREDICTED→none and #161 r2 seven cases.
            double[] point = pointLeftOf16L(1.5, 0.8);
            assertNull(msawDetector.detectAlert(createAircraft(
                    "CLR_MSA",
                    point[0],
                    point[1],
                    RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 1.5,
                    RJTT_16L_COURSE,
                    160,
                    -160 * 5.3)));
        }

        @Test
        @DisplayName("Accepted new: 16R left 0.3 NM track course−10° → LOW/PREDICTED")
        void acceptedNewLowPredictedOnParallelOffset() {
            // Representative of the 54 none→LOW/PREDICTED LAND cases (16R off −0.3/−0.8, etc.).
            // Predicted stays on the flown parallel end's floor a few feet below glide.
            double[] point = pointLeftOf(rwy16R, 2.5, 0.3);
            double track = RJTT_16L_COURSE - 10.0;
            assertEquals("16R", selectAt(point, track).designator());
            Aircraft aircraft = createAircraft(
                    "NEW_LOW",
                    point[0],
                    point[1],
                    RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 2.5,
                    track,
                    160,
                    -160 * 5.3);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert);
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
        }
    }

    @Nested
    @DisplayName("smallestHeadingDelta wrap-around")
    class SmallestHeadingDeltaTests {

        @Test
        @DisplayName("350° vs 10° is 20° (not 340°)")
        void wrapAroundAcrossZero() {
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(350.0, 10.0), 0.0);
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(10.0, 350.0), 0.0);
        }

        @Test
        @DisplayName("Inputs outside 0..360 normalize (e.g. −360, 720)")
        void normalizesOutOfRangeInputs() {
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(350.0 - 360.0, 10.0), 0.0);
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(350.0 + 720.0, 10.0), 0.0);
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(350.0, 10.0 - 360.0), 0.0);
            assertEquals(20.0, ClosestCenterlineRunway.smallestHeadingDelta(350.0, 10.0 + 720.0), 0.0);
            assertEquals(0.0, ClosestCenterlineRunway.smallestHeadingDelta(-360.0, 720.0), 0.0);
        }

        @Test
        @DisplayName("Near-zero course: ±30.0 across 0° is inclusive 30.0")
        void nearZeroCourseInclusiveBoundary() {
            // No catalog end sits under 30°, so use synthetic north-ish courses.
            assertEquals(30.0, ClosestCenterlineRunway.smallestHeadingDelta(5.01 + 30.0, 5.01), 0.0);
            assertEquals(
                    30.0,
                    ClosestCenterlineRunway.smallestHeadingDelta(5.01 - 30.0 + 360.0, 5.01),
                    1e-9);
            assertEquals(
                    30.002,
                    ClosestCenterlineRunway.smallestHeadingDelta(5.01 - 30.002 + 360.0, 5.01),
                    1e-9);
        }
    }

    @Nested
    @DisplayName("Normal ops non-regression (N)")
    class NormalOpsTests {

        @Test
        @DisplayName("N1: 16L centerline — exact alert expectations")
        void n1_16LCenterlineExactAlerts() {
            // 1.5 NM @ 120 kt on 318 ft/NM glide: LOW/PREDICTED (same near-threshold class as main).
            // 1.5 NM @ 150/180 and 3.0 NM @ 120–180: none.
            for (double nm : new double[] {1.5, 3.0}) {
                for (double gs : new double[] {120.0, 150.0, 180.0}) {
                    double[] point = pointOnFinal(rwy16L, nm);
                    assertEquals("16L", selectAt(point, RJTT_16L_COURSE).designator());
                    Aircraft aircraft = createAircraft(
                            "N1_" + nm + "_" + gs,
                            point[0],
                            point[1],
                            RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                            RJTT_16L_COURSE,
                            gs,
                            -gs * 5.3);
                    MsawAlert alert = msawDetector.detectAlert(aircraft);
                    if (nm == 1.5 && gs == 120.0) {
                        assertNotNull(alert, "N1 1.5 NM @ 120 kt");
                        assertEquals(MsawAlertType.LOW, alert.type());
                        assertEquals(MsawTrigger.PREDICTED, alert.trigger());
                    } else {
                        assertNull(alert, "N1 nm=" + nm + " gs=" + gs);
                    }
                }
            }
        }

        @Test
        @DisplayName("N2: 16L left 0.3 NM 1.5 NM parallel → none")
        void n2_16LSlightLeftQuiet() {
            double[] point = pointLeftOf(rwy16L, 1.5, 0.3);
            assertEquals("16L", selectAt(point, RJTT_16L_COURSE).designator());
            assertNull(msawDetector.detectAlert(createAircraft(
                    "N2",
                    point[0],
                    point[1],
                    RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 1.5,
                    RJTT_16L_COURSE,
                    160,
                    -160 * 5.3)));
        }

        @Test
        @DisplayName("N3: 16R centerline 1.5/3.0 NM → none")
        void n3_16RCenterlineQuiet() {
            for (double nm : new double[] {1.5, 3.0}) {
                double[] point = pointOnFinal(rwy16R, nm);
                assertEquals("16R", selectAt(point, RJTT_16L_COURSE).designator());
                assertNull(
                        msawDetector.detectAlert(createAircraft(
                                "N3_" + nm,
                                point[0],
                                point[1],
                                RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                                RJTT_16L_COURSE,
                                150,
                                -150 * 5.3)),
                        "N3 nm=" + nm);
            }
        }

        @Test
        @DisplayName("N4: 22 centerline and ±0.3 NM — exact alert expectations")
        void n4_22ApproachExactAlerts() {
            for (double nm : new double[] {1.5, 3.0}) {
                for (double xtk : new double[] {0.0, -0.3, 0.3}) {
                    double[] point;
                    if (xtk == 0.0) {
                        point = pointOnFinal(rwy22, nm);
                    } else if (xtk < 0) {
                        point = pointLeftOf(rwy22, nm, Math.abs(xtk));
                    } else {
                        point = pointOffsetLateral(rwy22, nm, Math.abs(xtk), true);
                    }
                    assertEquals("22", selectAt(point, RJTT_22_COURSE).designator(), "nm=" + nm + " xtk=" + xtk);
                    Aircraft aircraft = createAircraft(
                            "N4_" + nm + "_" + xtk,
                            point[0],
                            point[1],
                            RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                            RJTT_22_COURSE,
                            150,
                            -150 * 5.3);
                    MsawAlert alert = msawDetector.detectAlert(aircraft);
                    if (nm == 1.5) {
                        assertNotNull(alert, "N4 1.5 NM xtk=" + xtk);
                        assertEquals(MsawAlertType.LOW, alert.type());
                        assertEquals(MsawTrigger.PREDICTED, alert.trigger());
                    } else {
                        assertNull(alert, "N4 3.0 NM xtk=" + xtk);
                    }
                }
            }
        }

        @Test
        @DisplayName("N5: 34L centerline 1.5/3.0 NM → none")
        void n5_34LCenterlineQuiet() {
            for (double nm : new double[] {1.5, 3.0}) {
                double[] point = pointOnFinal(rwy34L, nm);
                assertEquals("34L", selectAt(point, RJTT_34L_COURSE).designator());
                assertNull(
                        msawDetector.detectAlert(createAircraft(
                                "N5_" + nm,
                                point[0],
                                point[1],
                                RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                                RJTT_34L_COURSE,
                                150,
                                -150 * 5.3)),
                        "N5 nm=" + nm);
            }
        }

        @Test
        @DisplayName("N6: T-P7 past-threshold (RJAA 16R/34L) still suppresses")
        void n6_pastThresholdStillQuiet() {
            for (String designator : new String[] {"16R", "34L"}) {
                RunwayDefinition rwy = runwayCatalog.findRunway(AirportIcao.of("RJAA"), designator).orElseThrow();
                double outbound = (rwy.heading() + 180.0) % 360.0;
                double[] point = GeodeticUtils.offsetPointNm(
                        rwy.thresholdLatitude(), rwy.thresholdLongitude(), outbound, 1.5);
                Aircraft aircraft = createAircraft(
                        "N6_" + designator, point[0], point[1], 1500, rwy.heading(), 200, 0);
                AircraftPosition predicted = GeodeticUtils.predictPosition(
                        aircraft.getAircraftPosition(),
                        aircraft.getAircraftVector(),
                        msaCatalog.getPredictionTimeSeconds());
                ClosestCenterlineRunway.Selection current = selectAt(point, rwy.heading());
                assertEquals(designator, current.designator());
                assertNull(selectAt(
                        new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()},
                        rwy.heading()));
                MsawDetector.ApproachCorridorCheck corridor = new MsawDetector.ApproachCorridorCheck(
                        true,
                        current.alongTrackNm(),
                        msaCatalog.getAirportElevationFt(current.airportIcao()),
                        current.thresholdLatitude(),
                        current.thresholdLongitude(),
                        current.approachCourseHeading());
                assertTrue(MsawDetector.isPastSelectedApproachThreshold(predicted, corridor));
                assertNull(msawDetector.detectAlert(aircraft));
            }
        }

        @Test
        @DisplayName("N7: T-P8 suppression-zone clause (RJTT 04) still suppresses")
        void n7_suppressionZoneStillQuiet() {
            double outbound = (rwy04.heading() + 180.0) % 360.0;
            double lateralBearing = (outbound - 90.0 + 360.0) % 360.0;
            double heading = (rwy04.heading() + 10.0) % 360.0;
            for (double nm = 1.6; nm <= 2.001; nm += 0.1) {
                double[] base = GeodeticUtils.offsetPointNm(
                        rwy04.thresholdLatitude(), rwy04.thresholdLongitude(), outbound, nm);
                double[] point = GeodeticUtils.offsetPointNm(base[0], base[1], lateralBearing, 0.8);
                Aircraft aircraft = createAircraft(
                        "N7_" + nm,
                        point[0],
                        point[1],
                        19.0 + GLIDEPATH_FT_PER_NM * nm,
                        heading,
                        120,
                        -120.0 * 5.3);
                assertEquals("04", selectAt(point, heading).designator());
                assertNull(msawDetector.detectAlert(aircraft), "N7 nm=" + nm);
            }
        }

        @Test
        @DisplayName("N8: threshold suppression 0.9 NM yes / exactly 1.0 NM no (RJAA 16L @ 305°)")
        void n8_thresholdSuppressionBoundary() {
            final double lat = 35.8052;
            final double lon = 140.37810833;
            final double bearing = 305.0;
            double[] inside = GeodeticUtils.offsetPointNm(lat, lon, bearing, 0.9);
            assertNull(msawDetector.detectAlert(
                    createAircraft("N8_IN", inside[0], inside[1], 100, bearing, 80, 0)));
            double[] atOne = GeodeticUtils.offsetPointNm(lat, lon, bearing, 1.0);
            MsawAlert atBoundary = msawDetector.detectAlert(
                    createAircraft("N8_1", atOne[0], atOne[1], 100, bearing, 80, 0));
            assertNotNull(atBoundary, "exactly 1.0 NM must not suppress");
        }

        @Test
        @DisplayName("N9: approach along-track exactly 10.0 NM inclusive / 10.002 outside")
        void n9_tenNmInclusiveBoundary() {
            double[] atTen = pointOnFinal(rwy16R, 10.0);
            MsawAlert inside = msawDetector.detectAlert(
                    createAircraft("N9_IN", atTen[0], atTen[1], 2000, RJTT_16L_COURSE, 150, 0));
            assertNotNull(inside);
            assertEquals(MsawAlertType.LOW, inside.type());
            assertEquals(MsawTrigger.CURRENT, inside.trigger());

            double outbound = (RJTT_16L_COURSE + 180.0) % 360.0;
            double[] atOutside = GeodeticUtils.offsetPointNm(
                    rwy16R.thresholdLatitude(), rwy16R.thresholdLongitude(), outbound, 10.002);
            assertNull(selectAt(atOutside, RJTT_16L_COURSE));
            MsawAlert outside = msawDetector.detectAlert(
                    createAircraft("N9_OUT", atOutside[0], atOutside[1], 2000, RJTT_16L_COURSE, 150, 0));
            assertNotNull(outside);
            assertEquals(MsawAlertType.MSA, outside.type());
            assertEquals(MsawTrigger.CURRENT, outside.trigger());
        }

        @Test
        @DisplayName("N10: GO AROUND / DEPART / SID 8.0 / departure 5.0 inclusive expectations unchanged")
        void n10_departAndSidBoundariesUnchanged() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft climbing = (CommercialAircraft) createAircraft(
                    "N10_DEP",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    1500);
            climbing.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    9000);
            double[] atFive = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    5.0);
            climbing.setAircraftPosition(new AircraftPosition(
                    new Latitude(atFive[0]), new Longitude(atFive[1]), new Altitude(200)));
            assertNull(msawDetector.detectAlert(climbing), "DEPART 5.0 NM inclusive must suppress");

            double[] atOutside = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    5.002);
            climbing.setAircraftPosition(new AircraftPosition(
                    new Latitude(atOutside[0]), new Longitude(atOutside[1]), new Altitude(200)));
            assertNotNull(
                    msawDetector.detectAlert(climbing),
                    "DEPART 5.002 NM must leave corridor suppression");
        }

        @Test
        @DisplayName("N11: outbound 10° corridor exit still raises MSA/PREDICTED (non-crossing end)")
        void n11_sideExitStillAlerts() {
            double outbound = (RJTT_16L_COURSE + 180.0) % 360.0;
            double lateralBearing = (outbound - 90.0 + 360.0) % 360.0;
            double[] base = pointOnFinal(rwy16R, 5.0);
            double[] point = GeodeticUtils.offsetPointNm(base[0], base[1], lateralBearing, 0.8);
            double track = (RJTT_16L_COURSE + 10.0) % 360.0;
            Aircraft aircraft = createAircraft("N11", point[0], point[1], 2000, track, 180, 0);
            assertEquals("16R", selectAt(point, track).designator());
            AircraftPosition predicted = GeodeticUtils.predictPosition(
                    aircraft.getAircraftPosition(),
                    aircraft.getAircraftVector(),
                    msaCatalog.getPredictionTimeSeconds());
            assertNull(
                    selectAt(
                            new double[] {predicted.latitude.toDouble(), predicted.longitude.toDouble()},
                            track),
                    "predicted must leave corridor");
            assertFalse(
                    isWithinAnyThresholdSuppression(predicted),
                    "fixture must not rely on threshold suppression");
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert, "sideways corridor exit below area MSA must alert");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
        }

        private boolean isWithinAnyThresholdSuppression(AircraftPosition position) {
            double suppressionNm = msaCatalog.getSuppressionDistanceNm();
            for (var runway : runwayCatalog.getAllRunways()) {
                double distanceNm = GeodeticUtils.calculateHorizontalDistance(
                        position,
                        new AircraftPosition(
                                new Latitude(runway.thresholdLatitude()),
                                new Longitude(runway.thresholdLongitude()),
                                new Altitude(0)));
                if (MsawDetector.isInsideExclusiveRadiusNm(distanceNm, suppressionNm)) {
                    return true;
                }
            }
            return false;
        }

        @Test
        @DisplayName("Parallel 16L/16R: right of 16L toward 16R keeps |xtk| tie-break among aligned")
        void parallelRunwaysStillUseAbsXtk() {
            double[] point = pointOffsetLateral(rwy16L, 1.5, 0.8, true);
            ClosestCenterlineRunway.Selection selected = selectAt(point, RJTT_16L_COURSE);
            assertEquals("16R", selected.designator());
            assertEquals(
                    ClosestCenterlineRunway.smallestHeadingDelta(RJTT_16L_COURSE, rwy16L.heading()),
                    ClosestCenterlineRunway.smallestHeadingDelta(RJTT_16L_COURSE, rwy16R.heading()),
                    0.0);
        }
    }

    private ClosestCenterlineRunway.Selection selectAt(double[] point, double trackDeg) {
        AircraftPosition position = new AircraftPosition(
                new Latitude(point[0]), new Longitude(point[1]), new Altitude(2000));
        return ClosestCenterlineRunway.selectClosestCenterlineRunway(
                position,
                runwayCatalog.getAllRunways(),
                msaCatalog.getApproachCorridorWidthNm(),
                msaCatalog.getApproachCorridorExtensionNm(),
                trackDeg);
    }

    private ClosestCenterlineRunway.Selection selectAtIgnoringAlignment(double[] point) {
        return selectAt(point, 0.0);
    }

    private double[] pointLeftOf16L(double alongNm, double leftNm) {
        return pointLeftOf(rwy16L, alongNm, leftNm);
    }

    private double[] pointOnFinal(RunwayDefinition rwy, double alongNm) {
        double outbound = (rwy.heading() + 180.0) % 360.0;
        return GeodeticUtils.offsetPointNm(
                rwy.thresholdLatitude(), rwy.thresholdLongitude(), outbound, alongNm);
    }

    private double[] pointLeftOf(RunwayDefinition rwy, double alongNm, double leftNm) {
        return pointOffsetLateral(rwy, alongNm, leftNm, false);
    }

    private double[] pointOffsetLateral(
            RunwayDefinition rwy, double alongNm, double lateralNm, boolean right) {
        double[] along = pointOnFinal(rwy, alongNm);
        double lateralBearing = right
                ? (rwy.heading() + 90.0) % 360.0
                : (rwy.heading() - 90.0 + 360.0) % 360.0;
        return GeodeticUtils.offsetPointNm(along[0], along[1], lateralBearing, lateralNm);
    }

    private Aircraft createAircraft(
            String callsign,
            double lat,
            double lon,
            double altFt,
            double heading,
            double groundSpeed,
            double verticalSpeed) {
        return createAircraftWithTrack(
                callsign, lat, lon, altFt, heading, heading, groundSpeed, verticalSpeed);
    }

    private Aircraft createAircraftWithTrack(
            String callsign,
            double lat,
            double lon,
            double altFt,
            double heading,
            double trackDeg,
            double groundSpeed,
            double verticalSpeed) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(altFt)),
                new AircraftVector(
                        new Heading(heading),
                        new GroundSpeed(groundSpeed),
                        new VerticalSpeed(verticalSpeed),
                        trackDeg,
                        groundSpeed), Optional.of(AirportIata.of("HND")), Optional.of(AirportIcao.of("RJTT")), Optional.of(AirportIata.of("NRT")), Optional.of(AirportIcao.of("RJAA")),
                "2024-12-13T15:00:00Z");
    }
}
