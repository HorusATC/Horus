
package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.*;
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
 * Spec 20261206-msaw-heading-aligned-corridor: B1–B8 and N1–N11.
 */
@DisplayName("MSAW heading-aligned corridor selection")
class HeadingAlignedCorridorTest {

    private static final double RJTT_16L_COURSE = 149.88;
    private static final double RJTT_22_COURSE = 215.01;
    private static final double RJTT_34L_COURSE = 329.88;
    private static final double RJTT_ELEVATION_FT = 20.0;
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
        rwy16L = runwayCatalog.findRunway("RJTT", "16L").orElseThrow();
        rwy16R = runwayCatalog.findRunway("RJTT", "16R").orElseThrow();
        rwy22 = runwayCatalog.findRunway("RJTT", "22").orElseThrow();
        rwy34L = runwayCatalog.findRunway("RJTT", "34L").orElseThrow();
        rwy04 = runwayCatalog.findRunway("RJTT", "04").orElseThrow();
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
        @DisplayName("B4: B2 geometry at glideslope 160–180 kt does not raise MSA/PREDICTED")
        void b4_noMsawPredictedOnSkewedParallelFinal() {
            double[] point = pointLeftOf16L(1.5, 0.8);
            for (double gs : new double[] {160.0, 170.0, 180.0}) {
                double alt = RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 1.5;
                Aircraft aircraft = createAircraft(
                        "B4_" + (int) gs, point[0], point[1], alt, RJTT_16L_COURSE, gs, -gs * 5.3);
                MsawAlert alert = msawDetector.detectAlert(aircraft);
                if (alert != null) {
                    assertNotEquals(
                            MsawAlertType.MSA,
                            alert.type(),
                            "gs=" + gs + " must not be MSA/PREDICTED (got " + alert + ")");
                }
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
            // Literal 30.0 so mutating APPROACH_COURSE_ALIGNMENT_MAX_DEG cannot rewrite the fixture.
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
    @DisplayName("Normal ops non-regression (N)")
    class NormalOpsTests {

        @Test
        @DisplayName("N1: 16L centerline 1.5/3.0 NM glideslope selects 16L, no new MSA/PREDICTED")
        void n1_16LCenterlineQuiet() {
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
                    assertNoMsawPredicted(aircraft, "N1 nm=" + nm + " gs=" + gs);
                }
            }
        }

        @Test
        @DisplayName("N2: 16L left 0.3 NM 1.5 NM parallel selects 16L, no corridor-exit alert")
        void n2_16LSlightLeftQuiet() {
            double[] point = pointLeftOf(rwy16L, 1.5, 0.3);
            assertEquals("16L", selectAt(point, RJTT_16L_COURSE).designator());
            Aircraft aircraft = createAircraft(
                    "N2",
                    point[0],
                    point[1],
                    RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * 1.5,
                    RJTT_16L_COURSE,
                    160,
                    -160 * 5.3);
            assertNoMsawPredicted(aircraft, "N2");
        }

        @Test
        @DisplayName("N3: 16R centerline 1.5/3.0 NM selects 16R, no corridor-exit alert")
        void n3_16RCenterlineQuiet() {
            for (double nm : new double[] {1.5, 3.0}) {
                double[] point = pointOnFinal(rwy16R, nm);
                assertEquals("16R", selectAt(point, RJTT_16L_COURSE).designator());
                Aircraft aircraft = createAircraft(
                        "N3_" + nm,
                        point[0],
                        point[1],
                        RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                        RJTT_16L_COURSE,
                        150,
                        -150 * 5.3);
                assertNoMsawPredicted(aircraft, "N3 nm=" + nm);
            }
        }

        @Test
        @DisplayName("N4: 22 centerline and ±0.3 NM selects 22, no corridor-exit alert")
        void n4_22ApproachQuiet() {
            for (double nm : new double[] {1.5, 3.0}) {
                for (double xtk : new double[] {0.0, -0.3, 0.3}) {
                    double[] point = xtk == 0.0 ? pointOnFinal(rwy22, nm) : pointLeftOf(rwy22, nm, Math.abs(xtk));
                    if (xtk > 0) {
                        // right of approach = pilot right = course + 90
                        point = pointOffsetLateral(rwy22, nm, Math.abs(xtk), true);
                    } else if (xtk < 0) {
                        point = pointLeftOf(rwy22, nm, Math.abs(xtk));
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
                    assertNoMsawPredicted(aircraft, "N4 nm=" + nm + " xtk=" + xtk);
                }
            }
        }

        @Test
        @DisplayName("N5: 34L centerline 1.5/3.0 NM selects 34L, no area MSA/PREDICTED")
        void n5_34LCenterlineQuiet() {
            for (double nm : new double[] {1.5, 3.0}) {
                double[] point = pointOnFinal(rwy34L, nm);
                assertEquals("34L", selectAt(point, RJTT_34L_COURSE).designator());
                Aircraft aircraft = createAircraft(
                        "N5_" + nm,
                        point[0],
                        point[1],
                        RJTT_ELEVATION_FT + GLIDEPATH_FT_PER_NM * nm,
                        RJTT_34L_COURSE,
                        150,
                        -150 * 5.3);
                assertNoMsawPredicted(aircraft, "N5 nm=" + nm);
            }
        }

        @Test
        @DisplayName("N6: T-P7 past-threshold (RJAA 16R/34L) still suppresses")
        void n6_pastThresholdStillQuiet() {
            for (String designator : new String[] {"16R", "34L"}) {
                RunwayDefinition rwy = runwayCatalog.findRunway("RJAA", designator).orElseThrow();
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

            double outbound = (RJTT_16L_COURSE + 180.0) % 360.0;
            double[] atOutside = GeodeticUtils.offsetPointNm(
                    rwy16R.thresholdLatitude(), rwy16R.thresholdLongitude(), outbound, 10.002);
            ClosestCenterlineRunway.Selection outsideSel = selectAt(atOutside, RJTT_16L_COURSE);
            assertNull(outsideSel);
            MsawAlert outside = msawDetector.detectAlert(
                    createAircraft("N9_OUT", atOutside[0], atOutside[1], 2000, RJTT_16L_COURSE, 150, 0));
            assertNotNull(outside);
            assertEquals(MsawAlertType.MSA, outside.type());
        }

        @Test
        @DisplayName("N10: GO AROUND / DEPART / SID 8.0 / departure 5.0 inclusive expectations unchanged")
        void n10_departAndSidBoundariesUnchanged() {
            // DEPART corridor 5.0 inclusive: at 5.0 NM on heading stays suppressed while initialClimb.
            var rwy = runwayCatalog.findRunway("RJTT", "34L").orElseThrow();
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
            // 16R at 5 NM, 0.8 NM on the 16R-only side (outbound−90), track course+10° (diverging).
            // Predicted leaves the corridor outside threshold suppression (unlike T-P8).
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
            // 16L right 0.8 NM ≈ closer to 16R; same track 149.88 keeps both in aligned set.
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

    /**
     * Position-only |xtk| choice: pass a track far from every approach course so the
     * alignment set is empty and selection falls back (documents the pre-fix overlap).
     */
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

    /** Pilot-left of the approach (course − 90°). */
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

    private void assertNoMsawPredicted(Aircraft aircraft, String label) {
        MsawAlert alert = msawDetector.detectAlert(aircraft);
        if (alert != null) {
            assertNotEquals(
                    MsawAlertType.MSA,
                    alert.type(),
                    label + " must not raise MSA/PREDICTED (got " + alert.type() + "/" + alert.trigger() + ")");
        }
    }

    private Aircraft createAircraft(
            String callsign,
            double lat,
            double lon,
            double altFt,
            double heading,
            double groundSpeed,
            double verticalSpeed) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(altFt)),
                new AircraftVector(
                        new Heading(heading),
                        new GroundSpeed(groundSpeed),
                        new VerticalSpeed(verticalSpeed)),
                "HND",
                "RJTT",
                "NRT",
                "RJAA",
                "2024-12-13T15:00:00Z");
    }
}
