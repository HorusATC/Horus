package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;
import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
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

@DisplayName("MSAW Detector Tests")
class MsawDetectorTest {

    private static final double RJTT_THRESHOLD_LAT = 35.55624167;
    private static final double RJTT_THRESHOLD_LON = 139.77171944;
    private static final double RJTT_APPROACH_HEADING = 149.88;
    private static final double RJTT_ELEVATION_FT = 20.0;
    private static final double FLOOR_GRADIENT_FT_PER_NM = 300.0;

    private MsawDetector msawDetector;
    private MsaCatalog msaCatalog;
    private RunwayCatalog runwayCatalog;

    @BeforeEach
    void setUp() {
        msaCatalog = new MsaCatalog();
        runwayCatalog = new RunwayCatalog();
        msawDetector = new MsawDetector(msaCatalog, runwayCatalog);
    }

    @Nested
    @DisplayName("Area MSA Detection Tests")
    class AreaMsaTests {

        @Test
        @DisplayName("Aircraft below MSA in Kanto plain area triggers MSA alert (current altitude)")
        void testBelowMsaCurrentAltitude() {
            Aircraft aircraft = createAircraft("TEST001",
                    35.5, 139.5, 2000,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Alert should be triggered when below MSA");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(2500.0, alert.msaFt());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
        }

        @Test
        @DisplayName("Aircraft at or above MSA does not trigger alert")
        void testAtOrAboveMsa() {
            Aircraft aircraft = createAircraft("TEST002",
                    35.5, 139.5, 2500,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "No alert when at or above MSA");
        }

        @Test
        @DisplayName("Aircraft will descend below MSA in 45 seconds triggers PREDICTED alert")
        void testPredictedViolation() {
            Aircraft aircraft = createAircraft("TEST003",
                    35.5, 139.5, 3000,
                    90, 250, -800);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Alert should be triggered for predicted violation");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
        }

        @Test
        @DisplayName("Aircraft above MSA and not descending does not trigger alert")
        void testAboveMsaNotDescending() {
            Aircraft aircraft = createAircraft("TEST004",
                    35.5, 139.5, 10000,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "No alert when well above MSA");
        }

        @Test
        @DisplayName("Aircraft in west mountains area uses higher MSA (10000 ft)")
        void testWestMountainsHigherMsa() {
            Aircraft aircraft = createAircraft("TEST005",
                    35.2, 138.8, 9000,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Alert should trigger in mountain area");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(10000.0, alert.msaFt());
        }

        @Test
        @DisplayName("Overlapping polygons use highest MSA")
        void testOverlappingPolygonsUseHighest() {
            List<MsaCatalog.LatLon> square = List.of(
                    new MsaCatalog.LatLon(35.0, 139.0),
                    new MsaCatalog.LatLon(36.0, 139.0),
                    new MsaCatalog.LatLon(36.0, 140.0),
                    new MsaCatalog.LatLon(35.0, 140.0));
            MsaCatalog overlappingCatalog = new MsaCatalog(
                    45.0, 1.0, 1.0, 10.0, 300.0,
                    List.of(),
                    List.of(
                            new MsaCatalog.MsaArea("low", "low", 2500.0, square),
                            new MsaCatalog.MsaArea("high", "high", 8000.0, square)));
            MsawDetector overlappingDetector = new MsawDetector(overlappingCatalog, runwayCatalog);

            Aircraft aircraft = createAircraft("TEST_OVERLAP",
                    35.5, 139.5, 5000,
                    90, 250, 0);
            MsawAlert alert = overlappingDetector.detectAlert(aircraft);

            assertNotNull(alert, "Should alert when below the higher overlapping MSA");
            assertEquals(8000.0, alert.msaFt(), "Higher overlapping MSA must win");
            assertEquals(MsawAlertType.MSA, alert.type());
        }

        @Test
        @DisplayName("Aircraft outside all areas does not trigger alert")
        void testOutsideAllAreas() {
            Aircraft aircraft = createAircraft("TEST006",
                    40.0, 145.0, 1000,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "No alert when outside defined areas");
        }
    }

    @Nested
    @DisplayName("Approach Corridor LOW Tests")
    class ApproachCorridorTests {

        @Test
        @DisplayName("Aircraft below approach floor at ~5 NM on final triggers LOW")
        void testBelowApproachFloorAtFiveNm() {
            double distanceNm = 5.0;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft aircraft = createAircraft("TEST_APPR_LOW",
                    point[0], point[1], floorFt - 200,
                    RJTT_APPROACH_HEADING, 150, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Must alert LOW when below approach floor outside suppression");
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
            assertEquals(floorFt, alert.msaFt(), 1.0);
        }

        @Test
        @DisplayName("Proper 3° ILS altitude at ~5 NM (~1600 ft) does not trigger alert")
        void testProperIlsAtFiveNm() {
            double distanceNm = 5.0;
            double[] point = pointOnFinalNm(distanceNm);
            // On-path ~3°: elevation + 300*5 = 1520; use ~1600 ft as a proper ILS altitude
            Aircraft aircraft = createAircraft("TEST_APPR_ILS",
                    point[0], point[1], 1600,
                    RJTT_APPROACH_HEADING, 150, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "Proper ILS altitude at 5 NM must not alert");
        }

        @Test
        @DisplayName("Aircraft exactly at approach floor does not trigger alert")
        void testExactlyAtApproachFloor() {
            double distanceNm = 5.0;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft aircraft = createAircraft("TEST_APPR_EXACT",
                    point[0], point[1], floorFt,
                    RJTT_APPROACH_HEADING, 150, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "Exactly-at-floor must be treated as no alert");
        }
    }

    @Nested
    @DisplayName("Suppression Zone Tests")
    class SuppressionZoneTests {

        @Test
        @DisplayName("Aircraft at 0.9 NM from threshold below floor is suppressed")
        void testInsideSuppressionZoneAtZeroPointNineNm() {
            double distanceNm = 0.9;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft aircraft = createAircraft("TEST_SUPP_IN",
                    point[0], point[1], Math.max(50, floorFt - 100),
                    RJTT_APPROACH_HEADING, 80, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "Within 1.0 NM of threshold must suppress MSAW");
        }

        @Test
        @DisplayName("Aircraft at 2.0 NM on 16R final below floor triggers LOW (outside all threshold suppressions)")
        void testOutsideAllSuppressionZonesOnFinal() {
            // With 12 catalog ends, 1.1 NM on 16R final is still inside RWY 22's 1 NM suppression.
            double distanceNm = 2.0;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft aircraft = createAircraft("TEST_SUPP_OUT",
                    point[0], point[1], floorFt - 100,
                    RJTT_APPROACH_HEADING, 150, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Outside every 1.0 NM threshold suppression must alert when below floor");
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
        }

        @Test
        @DisplayName("initialClimb within departure corridor suppresses MSAW; outside corridor does not")
        void testInitialClimbDepartureCorridorSuppression() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "16R").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_DEP_CORR",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    3000);
            assertFalse(
                    aircraft.isDeparturePhaseMsawInhibitActive(),
                    "plain DEPART must not arm SID beyond-corridor suppress");

            double[] inside = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    3.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(inside[0]),
                    new Longitude(inside[1]),
                    new Altitude(200)));
            assertNull(msawDetector.detectAlert(aircraft),
                    "initialClimb inside 5 NM × ±1 NM departure corridor must suppress MSAW");

            double[] outside = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    6.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(outside[0]),
                    new Longitude(outside[1]),
                    new Altitude(200)));
            MsawAlert outsideAlert = msawDetector.detectAlert(aircraft);
            assertNotNull(outsideAlert,
                    "Beyond 5 NM departure corridor MSAW must apply with existing rules");
        }

        @Test
        @DisplayName("plain DEPART leveling at 2000 ft beyond corridor alerts like main")
        void testPlainDepartLevelingBelowMsaBeyondCorridorAlerts() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_PLAIN_2000",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    2000);

            Integer firstAlertSec = null;
            Double firstAlertDistNm = null;
            for (int t = 0; t <= 300; t++) {
                MsawAlert alert = msawDetector.detectAlert(aircraft);
                double distNm = GeodeticUtils.calculateHorizontalDistance(
                        aircraft.getAircraftPosition(),
                        new AircraftPosition(
                                new Latitude(endpoints.startLatitude()),
                                new Longitude(endpoints.startLongitude()),
                                new Altitude(0)));
                if (alert != null && firstAlertSec == null) {
                    firstAlertSec = t;
                    firstAlertDistNm = distNm;
                    break;
                }
                aircraft.calculateNextAircraftVector(1.0);
                aircraft.calculateNextAircraftPosition(1.0);
            }
            assertNotNull(firstAlertSec, "plain DEPART climb 2000 must eventually MSAW beyond corridor");
            assertTrue(
                    firstAlertDistNm != null && firstAlertDistNm > 5.0,
                    "first alert must be beyond 5 NM corridor (got " + firstAlertDistNm + " NM at t="
                            + firstAlertSec + ")");
            assertTrue(
                    firstAlertSec <= 130,
                    "main-equivalent timing ~112 s; got t=" + firstAlertSec);
        }

        @Test
        @DisplayName("SID-phase MSAW inhibit does not apply to arrivals below MSA")
        void testDeparturePhaseInhibitDoesNotApplyToArrivals() {
            double distanceNm = 2.0;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft arrival = createAircraft(
                    "TEST_ARR_NO_INHIBIT",
                    point[0],
                    point[1],
                    Math.min(floorFt - 100, 2000),
                    RJTT_APPROACH_HEADING,
                    150,
                    0);

            assertFalse(
                    arrival instanceof CommercialAircraft c && c.isDeparturePhaseMsawInhibitActive(),
                    "arrivals must not arm SID-phase MSAW inhibit");
            MsawAlert alert = msawDetector.detectAlert(arrival);
            assertNotNull(alert, "arrival below floor/MSA without DEPART must still alert");
        }

        @Test
        @DisplayName("after SID handback, beyond-corridor inhibit suppresses below MSA near origin")
        void testDeparturePhaseInhibitAfterSidHandback() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_DEP_PHASE",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    9000);
            aircraft.armSidHandbackAfterInitialClimb(
                    new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure
                            .ProcedureVaConstraint(330.0, 700));

            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(endpoints.startLatitude()),
                    new Longitude(endpoints.startLongitude()),
                    new Altitude(700)));
            aircraft.calculateNextAircraftVector(1.0);
            assertFalse(aircraft.isInitialClimbActive());
            assertTrue(aircraft.isDeparturePhaseMsawInhibitActive());

            double[] offCorridor = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    90.0,
                    3.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(offCorridor[0]),
                    new Longitude(offCorridor[1]),
                    new Altitude(800)));
            assertNull(
                    msawDetector.detectAlert(aircraft),
                    "SID-phase departure below MSA near origin must stay suppressed");
        }

        @Test
        @DisplayName("SID MSAW suppress ends at area MSA and never re-arms on later descent")
        void testSidMsawSuppressEndsAtMsaWithNoRearmOnDescent() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_NO_REARM",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    9000);
            aircraft.armSidHandbackAfterInitialClimb(
                    new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure
                            .ProcedureVaConstraint(330.0, 700));

            double[] near = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    90.0,
                    3.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(near[0]),
                    new Longitude(near[1]),
                    new Altitude(800)));
            assertNull(msawDetector.detectAlert(aircraft));
            assertTrue(aircraft.isDeparturePhaseMsawInhibitActive());

            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(near[0]),
                    new Longitude(near[1]),
                    new Altitude(2500)));
            assertNull(msawDetector.detectAlert(aircraft), "at MSA must not alert");
            assertFalse(
                    aircraft.isDeparturePhaseMsawInhibitActive(),
                    "reaching area MSA must permanently end SID MSAW suppress");

            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(near[0]),
                    new Longitude(near[1]),
                    new Altitude(800)));
            MsawAlert afterDescent = msawDetector.detectAlert(aircraft);
            assertNotNull(afterDescent, "later descent below MSA must alert; suppress must not re-arm");
            assertFalse(aircraft.isDeparturePhaseMsawInhibitActive());
        }

        @Test
        @DisplayName("vector heading 250 + descend 1000 after SID handback alerts promptly")
        void testVectorOffSidAfterHandbackAlertsPromptly() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_VECTOR_OFF",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    9000);
            aircraft.armSidHandbackAfterInitialClimb(
                    new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure
                            .ProcedureVaConstraint(330.0, 700));

            Integer firstAlertSec = null;
            boolean vectored = false;
            for (int t = 0; t <= 200; t++) {
                double alt = aircraft.getAircraftPosition().altitude.toDouble();
                if (!vectored && alt >= 1500) {
                    aircraft.setNavigationMode(
                            jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan
                                    .NavigationMode.HEADING);
                    aircraft.setInstructedVector(new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain
                            .model.valueObject.Position.InstructedVector(
                            new Heading(250),
                            new Altitude(1000),
                            new GroundSpeed(200)));
                    vectored = true;
                    assertFalse(
                            aircraft.isDeparturePhaseMsawInhibitActive(),
                            "controller vector-off must end SID MSAW suppress immediately");
                }
                MsawAlert alert = msawDetector.detectAlert(aircraft);
                if (vectored && alert != null && firstAlertSec == null) {
                    firstAlertSec = t;
                    break;
                }
                aircraft.calculateNextAircraftVector(1.0);
                aircraft.calculateNextAircraftPosition(1.0);
            }
            assertTrue(vectored, "must reach 1500 ft and vector off");
            assertNotNull(firstAlertSec, "after vector-off + descend 1000, MSAW must alert");
            assertTrue(
                    firstAlertSec <= 120,
                    "must alert promptly after vector-off (main-equivalent ~54 s from start); got t="
                            + firstAlertSec);
        }
    }

    @Nested
    @DisplayName("Threshold Inversion Tests - Ensuring correct logic")
    class ThresholdInversionTests {

        @Test
        @DisplayName("Inverting threshold (alert when above MSA) should fail test")
        void testInvertedThresholdFails() {
            Aircraft aboveMsa = createAircraft("TEST_ABOVE",
                    35.5, 139.5, 5000,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aboveMsa);

            assertNull(alert, "Aircraft above MSA should NOT trigger alert - if this fails, threshold logic is inverted");
        }

        @Test
        @DisplayName("Aircraft exactly at MSA boundary does not trigger alert")
        void testExactlyAtMsaBoundary() {
            Aircraft aircraft = createAircraft("TEST_BOUNDARY",
                    35.5, 139.5, 2500,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNull(alert, "Aircraft exactly at MSA should not trigger alert");
        }

        @Test
        @DisplayName("Aircraft 1 foot below MSA triggers alert")
        void testOneFootBelowMsa() {
            Aircraft aircraft = createAircraft("TEST_ONE_BELOW",
                    35.5, 139.5, 2499,
                    90, 250, 0);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Aircraft 1 foot below MSA should trigger alert");
            assertEquals(MsawAlertType.MSA, alert.type());
        }
    }

    @Nested
    @DisplayName("SID 8 NM radius boundary (T-R)")
    class SidRadiusBoundaryTests {

        @Test
        @DisplayName("T-R1: 7.9 NM from origin stays suppressed")
        void radiusSevenPointNineNmStaysSuppressed() {
            SidArmedFixture fixture = armSid34L("TEST_R1");
            placeAtBearingDistance(fixture, 90.0, 7.9, 800);
            assertMeasuredDistanceNear(fixture, 7.9, 0.01);
            assertNull(msawDetector.detectAlert(fixture.aircraft()));
            assertTrue(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
        }

        @Test
        @DisplayName("T-R2: specified 8.0 NM (round-trip ~8.000001) stays suppressed")
        void radiusEightNmInclusiveStaysSuppressed() {
            SidArmedFixture fixture = armSid34L("TEST_R2");
            placeAtBearingDistance(fixture, 90.0, 8.0, 800);
            double measured = measuredDistanceFromOriginNm(fixture);
            assertTrue(measured > 8.0, "round-trip must exceed nominal 8.0 (got " + measured + ")");
            // Literal band from measured round-trip (~8.000001); do not derive from epsilon constant.
            assertTrue(measured < 8.00001, "round-trip must stay near 8.000001 (got " + measured + ")");
            assertNull(
                    msawDetector.detectAlert(fixture.aircraft()),
                    "8.0 NM inclusive (with geodetic noise) must stay suppressed");
            assertTrue(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
        }

        @Test
        @DisplayName("T-R3: 8.002 NM ends suppress and alerts MSA")
        void radiusEightPointZeroZeroTwoNmEndsSuppress() {
            SidArmedFixture fixture = armSid34L("TEST_R3");
            placeAtBearingDistance(fixture, 90.0, 8.002, 800);
            assertMeasuredDistanceNear(fixture, 8.002, 0.01);
            MsawAlert alert = msawDetector.detectAlert(fixture.aircraft());
            assertNotNull(alert);
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
            assertEquals(2500.0, alert.msaFt());
            assertFalse(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
            assertNotNull(msawDetector.detectAlert(fixture.aircraft()), "same point must not re-arm");
            assertFalse(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
        }

        @Test
        @DisplayName("T-R4: after leaving 8.002 NM, return to 7.9 NM does not re-arm")
        void afterRadiusExitNoRearmInside() {
            SidArmedFixture fixture = armSid34L("TEST_R4");
            placeAtBearingDistance(fixture, 90.0, 8.002, 800);
            assertNotNull(msawDetector.detectAlert(fixture.aircraft()));
            assertFalse(fixture.aircraft().isDeparturePhaseMsawInhibitActive());

            placeAtBearingDistance(fixture, 90.0, 7.9, 800);
            MsawAlert alert = msawDetector.detectAlert(fixture.aircraft());
            assertNotNull(alert, "must not re-arm inside former radius");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
            assertEquals(2500.0, alert.msaFt());
            assertFalse(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
        }
    }

    @Nested
    @DisplayName("Instructed altitude clear below MSA (T-C)")
    class InstructedClearBoundaryTests {

        @Test
        @DisplayName("T-C0: setInstructedVector alone does not clear suppress flag")
        void setInstructedVectorAloneKeepsFlag() {
            SidArmedFixture fixture = armSid34L("TEST_C0");
            placeAtBearingDistance(fixture, 90.0, 3.0, 800);
            assertTrue(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
            fixture.aircraft().setInstructedVector(
                    new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector(
                            new Heading(90),
                            new Altitude(2000),
                            new GroundSpeed(180)));
            assertTrue(
                    fixture.aircraft().isDeparturePhaseMsawInhibitActive(),
                    "setInstructedVector must not clear suppress by itself");
        }

        @Test
        @DisplayName("T-C1: instructed 9000 / 2500 / 2499.5 keep suppress")
        void instructedAtOrAboveMsaKeepsSuppress() {
            for (double instructed : new double[] {9000.0, 2500.0, 2499.5}) {
                SidArmedFixture fixture = armSid34L("TEST_C1_" + (int) (instructed * 10));
                placeAtBearingDistance(fixture, 90.0, 3.0, 800);
                fixture.aircraft().setInstructedVector(
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position
                                .InstructedVector(
                                new Heading(90),
                                new Altitude(instructed),
                                new GroundSpeed(180)));
                assertNull(
                        msawDetector.detectAlert(fixture.aircraft()),
                        "instructed " + instructed + " must keep suppress");
                assertTrue(
                        fixture.aircraft().isDeparturePhaseMsawInhibitActive(),
                        "instructed " + instructed + " must leave flag armed");
            }
        }

        @Test
        @DisplayName("T-C2: instructed 2499 / 2000 ends suppress and alerts")
        void instructedBelowMsaEndsSuppress() {
            for (double instructed : new double[] {2499.0, 2000.0}) {
                SidArmedFixture fixture = armSid34L("TEST_C2_" + (int) instructed);
                placeAtBearingDistance(fixture, 90.0, 3.0, 800);
                fixture.aircraft().setInstructedVector(
                        new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position
                                .InstructedVector(
                                new Heading(90),
                                new Altitude(instructed),
                                new GroundSpeed(180)));
                MsawAlert alert = msawDetector.detectAlert(fixture.aircraft());
                assertNotNull(alert, "instructed " + instructed + " must alert");
                assertEquals(MsawAlertType.MSA, alert.type());
                assertEquals(MsawTrigger.CURRENT, alert.trigger());
                assertEquals(2500.0, alert.msaFt());
                assertFalse(fixture.aircraft().isDeparturePhaseMsawInhibitActive());
                assertNotNull(
                        msawDetector.detectAlert(fixture.aircraft()),
                        "must not re-arm after instructed clear below MSA");
            }
        }
    }

    @Nested
    @DisplayName("Prediction boundary and corridor exit (T-P)")
    class PredictionBoundaryTests {

        @Test
        @DisplayName("T-P1: 3100 ft at -800 fpm predicts exactly 2500 — no alert")
        void predictedExactlyAtMsaNoAlert() {
            Aircraft aircraft = createAircraft("TEST_P1", 35.5, 139.5, 3100, 90, 250, -800);
            double predictedAlt = 3100.0 + (-800.0) * (45.0 / 60.0);
            assertEquals(2500.0, predictedAlt, 0.0);
            assertNull(msawDetector.detectAlert(aircraft));
        }

        @Test
        @DisplayName("T-P2: 3099 ft at -800 fpm predicts 2499 — PREDICTED MSA")
        void predictedOneFootBelowMsaAlerts() {
            Aircraft aircraft = createAircraft("TEST_P2", 35.5, 139.5, 3099, 90, 250, -800);
            double predictedAlt = 3099.0 + (-800.0) * (45.0 / 60.0);
            assertEquals(2499.0, predictedAlt, 0.0);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert);
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
            assertEquals(2500.0, alert.msaFt());
        }

        @Test
        @DisplayName("T-P3: at floor on final, outbound, predicts LOW")
        void predictedLowOnApproachCorridor() {
            double distanceNm = 5.0;
            double floorFt = RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * distanceNm;
            double[] point = pointOnFinalNm(distanceNm);
            double outbound = (RJTT_APPROACH_HEADING + 180.0) % 360.0;
            Aircraft aircraft = createAircraft(
                    "TEST_P3", point[0], point[1], floorFt, outbound, 150, 0);

            AircraftPosition predicted = GeodeticUtils.predictPosition(
                    aircraft.getAircraftPosition(),
                    aircraft.getAircraftVector(),
                    msaCatalog.getPredictionTimeSeconds());
            ClosestCenterlineRunway.Selection selected =
                    ClosestCenterlineRunway.selectClosestCenterlineRunway(
                            predicted,
                            runwayCatalog.getAllRunways(),
                            msaCatalog.getApproachCorridorWidthNm(),
                            msaCatalog.getApproachCorridorExtensionNm(),
                            aircraft.getAircraftVector().trackDeg);
            assertNotNull(selected, "predicted point must remain in a corridor for LOW");
            double expectedFloor =
                    RJTT_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * selected.alongTrackNm();

            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert);
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
            assertEquals(expectedFloor, alert.msaFt(), 1.0);
        }

        @Test
        @DisplayName("T-P4: corridor exit predicts area MSA; level in corridor above floor does not")
        void corridorExitPredictedAreaMsa() {
            double[] point = pointOnFinalNm(9.0);
            double outbound = (RJTT_APPROACH_HEADING + 180.0) % 360.0;
            Aircraft descending = createAircraft(
                    "TEST_P4", point[0], point[1], 2800, outbound, 180, -500);
            AircraftPosition predicted = GeodeticUtils.predictPosition(
                    descending.getAircraftPosition(),
                    descending.getAircraftVector(),
                    msaCatalog.getPredictionTimeSeconds());
            double predictedAlt = predicted.altitude.toDouble();
            assertEquals(2425.0, predictedAlt, 0.1);
            assertNull(
                    ClosestCenterlineRunway.selectClosestCenterlineRunway(
                            predicted,
                            runwayCatalog.getAllRunways(),
                            msaCatalog.getApproachCorridorWidthNm(),
                            msaCatalog.getApproachCorridorExtensionNm(),
                            descending.getAircraftVector().trackDeg),
                    "predicted point must be outside approach corridor");

            MsawAlert alert = msawDetector.detectAlert(descending);
            assertNotNull(alert, "leaving corridor below area MSA must alert PREDICTED MSA");
            assertEquals(MsawAlertType.MSA, alert.type());
            assertEquals(MsawTrigger.PREDICTED, alert.trigger());
            assertEquals(2500.0, alert.msaFt());

            Aircraft levelAboveFloor = createAircraft(
                    "TEST_P4_LEVEL", point[0], point[1], 2800, outbound, 180, 0);
            assertNull(
                    msawDetector.detectAlert(levelAboveFloor),
                    "level above floor inside corridor must not alert");

            double[] fiveNm = pointOnFinalNm(5.0);
            Aircraft aboveFloorBelowMsa = createAircraft(
                    "TEST_P4_REG", fiveNm[0], fiveNm[1], 2000, RJTT_APPROACH_HEADING, 150, 0);
            assertNull(
                    msawDetector.detectAlert(aboveFloorBelowMsa),
                    "in corridor above floor but below area MSA must not raise area MSA");
        }

        @Test
        @DisplayName("T-P5: normal 3° landing short final must not raise MSA/PREDICTED")
        void normalLandingShortFinalNoMsawPredicted() {
            // 3° ≈ 318 ft/NM; probe used alt = 20 + 318*nm and vs ≈ -gs*5.3.
            double[] groundSpeedsKt = {130.0, 140.0, 160.0};
            double[] distancesNm = {1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9};
            for (double gs : groundSpeedsKt) {
                for (double nm : distancesNm) {
                    double[] point = pointOnFinalNm(nm);
                    double altFt = RJTT_ELEVATION_FT + 318.0 * nm;
                    double vsFpm = -gs * 5.3;
                    Aircraft aircraft = createAircraft(
                            "TEST_P5_" + gs + "_" + nm,
                            point[0],
                            point[1],
                            altFt,
                            RJTT_APPROACH_HEADING,
                            gs,
                            vsFpm);
                    MsawAlert alert = msawDetector.detectAlert(aircraft);
                    if (alert != null) {
                        assertNotEquals(
                                MsawAlertType.MSA,
                                alert.type(),
                                "landing gs=" + gs + " nm=" + nm + " must not be MSA/PREDICTED (got "
                                        + alert.type() + "/" + alert.trigger() + ")");
                    }
                }
            }
            // LND150-equivalent: 1.5 NM, ~497 ft, 140 kt, -700 fpm → no alert (main).
            double[] lnd = pointOnFinalNm(1.5);
            assertNull(
                    msawDetector.detectAlert(createAircraft(
                            "TEST_P5_LND150", lnd[0], lnd[1], 497, RJTT_APPROACH_HEADING, 140, -700)),
                    "LND150-equivalent short final must stay quiet");
        }

        @Test
        @DisplayName("T-P6: main-equivalent LOW/PREDICTED on final is preserved")
        void mainEquivalentLowPredictedOnFinalPreserved() {
            // Probe vs main: gs 130 → LOW/PREDICTED at 1.6; gs 160 → LOW/PREDICTED at 2.0.
            assertLowPredictedAt(1.6, 130.0);
            assertLowPredictedAt(2.0, 160.0);
        }

        @Test
        @DisplayName("T-P7: past-threshold clause alone suppresses MSA/PREDICTED (RJAA 16R/34L)")
        void pastThresholdClauseAloneSuppressesMsawPredicted() {
            // 1.5 NM final, 200 kt level → predicted ~1.04 NM past threshold (outside 1.0 NM zone).
            for (String designator : new String[] {"16R", "34L"}) {
                for (double altFt : new double[] {800.0, 1500.0}) {
                    RunwayDefinition rwy = runwayCatalog.findRunway(AirportIcao.of("RJAA"), designator).orElseThrow();
                    double outbound = (rwy.heading() + 180.0) % 360.0;
                    double[] point = GeodeticUtils.offsetPointNm(
                            rwy.thresholdLatitude(), rwy.thresholdLongitude(), outbound, 1.5);
                    Aircraft aircraft = createAircraft(
                            "TEST_P7_" + designator + "_" + (int) altFt,
                            point[0],
                            point[1],
                            altFt,
                            rwy.heading(),
                            200,
                            0);
                    AircraftPosition predicted = GeodeticUtils.predictPosition(
                            aircraft.getAircraftPosition(),
                            aircraft.getAircraftVector(),
                            msaCatalog.getPredictionTimeSeconds());
                    ClosestCenterlineRunway.Selection current =
                            ClosestCenterlineRunway.selectClosestCenterlineRunway(
                                    aircraft.getAircraftPosition(),
                                    runwayCatalog.getAllRunways(),
                                    msaCatalog.getApproachCorridorWidthNm(),
                                    msaCatalog.getApproachCorridorExtensionNm(),
                                    aircraft.getAircraftVector().trackDeg);
                    assertNotNull(current);
                    assertEquals(designator, current.designator());
                    assertNull(
                            ClosestCenterlineRunway.selectClosestCenterlineRunway(
                                    predicted,
                                    runwayCatalog.getAllRunways(),
                                    msaCatalog.getApproachCorridorWidthNm(),
                                    msaCatalog.getApproachCorridorExtensionNm(),
                                    aircraft.getAircraftVector().trackDeg),
                            "predicted must be outside every corridor");
                    assertFalse(
                            isWithinAnyThresholdSuppression(predicted),
                            "fixture must NOT rely on suppression-zone clause");
                    MsawDetector.ApproachCorridorCheck corridor =
                            new MsawDetector.ApproachCorridorCheck(
                                    true,
                                    current.alongTrackNm(),
                                    msaCatalog.getAirportElevationFt(current.airportIcao()),
                                    current.thresholdLatitude(),
                                    current.thresholdLongitude(),
                                    current.approachCourseHeading());
                    assertTrue(
                            MsawDetector.isPastSelectedApproachThreshold(predicted, corridor),
                            "fixture must rely on past-threshold clause");
                    assertNull(
                            msawDetector.detectAlert(aircraft),
                            "past-threshold-only landing must stay quiet (got alert for "
                                    + designator + " @ " + altFt + ")");
                }
            }
        }

        @Test
        @DisplayName("T-P8: suppression-zone clause alone suppresses MSA/PREDICTED (RJTT 04)")
        void suppressionZoneClauseAloneSuppressesMsawPredicted() {
            // 0.8 NM left of RJTT 04 final, heading +10° (diverging), 120 kt, 1.6–2.0 NM.
            RunwayDefinition rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "04").orElseThrow();
            double outbound = (rwy.heading() + 180.0) % 360.0;
            double lateralBearing = (outbound - 90.0 + 360.0) % 360.0;
            double heading = (rwy.heading() + 10.0) % 360.0;
            for (double nm = 1.6; nm <= 2.001; nm += 0.1) {
                double[] base = GeodeticUtils.offsetPointNm(
                        rwy.thresholdLatitude(), rwy.thresholdLongitude(), outbound, nm);
                double[] point = GeodeticUtils.offsetPointNm(base[0], base[1], lateralBearing, 0.8);
                double altFt = 19.0 + 318.0 * nm;
                Aircraft aircraft = createAircraft(
                        "TEST_P8_" + nm,
                        point[0],
                        point[1],
                        altFt,
                        heading,
                        120,
                        -120.0 * 5.3);
                ClosestCenterlineRunway.Selection current =
                        ClosestCenterlineRunway.selectClosestCenterlineRunway(
                                aircraft.getAircraftPosition(),
                                runwayCatalog.getAllRunways(),
                                msaCatalog.getApproachCorridorWidthNm(),
                                msaCatalog.getApproachCorridorExtensionNm(),
                                aircraft.getAircraftVector().trackDeg);
                assertNotNull(current, "current point must still be in a corridor at nm=" + nm);
                assertEquals("04", current.designator());
                assertEquals(0.8, Math.abs(current.crossTrackNm()), 1e-3);

                AircraftPosition predicted = GeodeticUtils.predictPosition(
                        aircraft.getAircraftPosition(),
                        aircraft.getAircraftVector(),
                        msaCatalog.getPredictionTimeSeconds());
                assertNull(
                        ClosestCenterlineRunway.selectClosestCenterlineRunway(
                                predicted,
                                runwayCatalog.getAllRunways(),
                                msaCatalog.getApproachCorridorWidthNm(),
                                msaCatalog.getApproachCorridorExtensionNm(),
                                aircraft.getAircraftVector().trackDeg),
                        "predicted must be outside every corridor at nm=" + nm);
                assertTrue(
                        isWithinAnyThresholdSuppression(predicted),
                        "fixture must rely on suppression-zone clause at nm=" + nm);
                MsawDetector.ApproachCorridorCheck corridor =
                        new MsawDetector.ApproachCorridorCheck(
                                true,
                                current.alongTrackNm(),
                                msaCatalog.getAirportElevationFt(current.airportIcao()),
                                current.thresholdLatitude(),
                                current.thresholdLongitude(),
                                current.approachCourseHeading());
                assertFalse(
                        MsawDetector.isPastSelectedApproachThreshold(predicted, corridor),
                        "fixture must NOT rely on past-threshold clause at nm=" + nm);
                assertNull(
                        msawDetector.detectAlert(aircraft),
                        "suppression-zone-only landing must stay quiet at nm=" + nm);
            }
        }

        private void assertLowPredictedAt(double distanceNm, double groundSpeedKt) {
            double[] point = pointOnFinalNm(distanceNm);
            double altFt = RJTT_ELEVATION_FT + 318.0 * distanceNm;
            Aircraft aircraft = createAircraft(
                    "TEST_P6_" + groundSpeedKt + "_" + distanceNm,
                    point[0],
                    point[1],
                    altFt,
                    RJTT_APPROACH_HEADING,
                    groundSpeedKt,
                    -groundSpeedKt * 5.3);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert, "gs=" + groundSpeedKt + " nm=" + distanceNm + " must alert");
            assertEquals(MsawAlertType.LOW, alert.type());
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
    }

    @Nested
    @DisplayName("Approach 10 NM and departure 5 NM inclusive ends (T-E)")
    class CorridorExtensionBoundaryTests {

        @Test
        @DisplayName("T-E1: 9.9 NM on final at 2000 ft is LOW")
        void ninePointNineNmLow() {
            assertApproachExtensionAlert(9.9, 2000, MsawAlertType.LOW, true);
        }

        @Test
        @DisplayName("T-E2: specified 10.0 NM (round-trip ~10.000002) at 2000 ft is LOW")
        void tenNmInclusiveLow() {
            double[] point = pointOnFinalNm(10.0);
            AircraftPosition pos = new AircraftPosition(
                    new Latitude(point[0]), new Longitude(point[1]), new Altitude(2000));
            RunwayDefinition rjtt = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "16R").orElseThrow();
            double measured = GeodeticUtils.calculateHorizontalDistance(
                    pos,
                    new AircraftPosition(
                            new Latitude(rjtt.thresholdLatitude()),
                            new Longitude(rjtt.thresholdLongitude()),
                            new Altitude(0)));
            assertTrue(measured > 10.0, "round-trip must exceed nominal 10.0 (got " + measured + ")");
            assertTrue(measured < 10.00001, "round-trip must stay near 10.000002 (got " + measured + ")");
            MsawAlert alert = msawDetector.detectAlert(createAircraft(
                    "TEST_E2", point[0], point[1], 2000, RJTT_APPROACH_HEADING, 150, 0));
            assertNotNull(alert);
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
        }

        @Test
        @DisplayName("T-E3: 10.002 NM on final at 2000 ft is area MSA")
        void tenPointZeroZeroTwoNmAreaMsa() {
            assertApproachExtensionAlert(10.002, 2000, MsawAlertType.MSA, true);
        }

        @Test
        @DisplayName("T-E4: plain DEPART at specified 5.0 NM stays suppressed; 5.002 NM alerts")
        void plainDepartFiveNmInclusive() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_E4",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    3000);

            double[] atFive = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    5.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(atFive[0]), new Longitude(atFive[1]), new Altitude(200)));
            double measuredFive = GeodeticUtils.calculateHorizontalDistance(
                    aircraft.getAircraftPosition(),
                    new AircraftPosition(
                            new Latitude(endpoints.startLatitude()),
                            new Longitude(endpoints.startLongitude()),
                            new Altitude(0)));
            assertTrue(measuredFive > 5.0, "round-trip 5.0 must exceed nominal (got " + measuredFive + ")");
            assertNull(
                    msawDetector.detectAlert(aircraft),
                    "specified 5.0 NM inclusive must stay in departure corridor suppress");

            double[] atFiveOutside = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    5.002);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(atFiveOutside[0]), new Longitude(atFiveOutside[1]), new Altitude(200)));
            assertNotNull(
                    msawDetector.detectAlert(aircraft),
                    "5.002 NM must be outside departure corridor");
        }

        @Test
        @DisplayName("T-E5: approach cross-track exactly 1.0 NM at ~7 NM is still LOW (inclusive)")
        void approachCrossTrackOneNmInclusive() {
            // Offset -90° from outbound stays on 16R; +90° is captured by parallel 16L.
            double outbound = (RJTT_APPROACH_HEADING + 180.0) % 360.0;
            double lateralBearing = (outbound - 90.0 + 360.0) % 360.0;
            double[] base = pointOnFinalNm(7.0);

            double[] atOne = GeodeticUtils.offsetPointNm(base[0], base[1], lateralBearing, 1.0);
            ClosestCenterlineRunway.Selection atOneSel =
                    ClosestCenterlineRunway.selectClosestCenterlineRunway(
                            new AircraftPosition(
                                    new Latitude(atOne[0]), new Longitude(atOne[1]), new Altitude(2000)),
                            runwayCatalog.getAllRunways(),
                            msaCatalog.getApproachCorridorWidthNm(),
                            msaCatalog.getApproachCorridorExtensionNm(),
                            RJTT_APPROACH_HEADING);
            assertNotNull(atOneSel);
            assertEquals("16R", atOneSel.designator());
            assertEquals(1.0, Math.abs(atOneSel.crossTrackNm()), 1e-4);
            MsawAlert inside = msawDetector.detectAlert(createAircraft(
                    "TEST_E5_IN", atOne[0], atOne[1], 2000, RJTT_APPROACH_HEADING, 150, 0));
            assertNotNull(inside, "xtk 1.0 NM inclusive must stay in approach corridor");
            assertEquals(MsawAlertType.LOW, inside.type());
            assertEquals(MsawTrigger.CURRENT, inside.trigger());

            double[] atOutside = GeodeticUtils.offsetPointNm(base[0], base[1], lateralBearing, 1.002);
            ClosestCenterlineRunway.Selection outsideSel =
                    ClosestCenterlineRunway.selectClosestCenterlineRunway(
                            new AircraftPosition(
                                    new Latitude(atOutside[0]),
                                    new Longitude(atOutside[1]),
                                    new Altitude(2000)),
                            runwayCatalog.getAllRunways(),
                            msaCatalog.getApproachCorridorWidthNm(),
                            msaCatalog.getApproachCorridorExtensionNm(),
                            RJTT_APPROACH_HEADING);
            assertNull(outsideSel, "xtk 1.002 NM must leave the approach corridor");
            MsawAlert outside = msawDetector.detectAlert(createAircraft(
                    "TEST_E5_OUT", atOutside[0], atOutside[1], 2000, RJTT_APPROACH_HEADING, 150, 0));
            assertNotNull(outside);
            assertEquals(MsawAlertType.MSA, outside.type());
            assertEquals(MsawTrigger.CURRENT, outside.trigger());
            assertEquals(2500.0, outside.msaFt());
        }

        @Test
        @DisplayName("T-E6: departure corridor half-width exactly 1.0 NM stays suppressed")
        void departureHalfWidthOneNmInclusive() {
            var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
            var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
            CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                    "TEST_E6",
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    200,
                    endpoints.runwayHeadingDeg(),
                    180,
                    0);
            aircraft.beginInitialClimb(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.startElevationFt(),
                    endpoints.runwayHeadingDeg(),
                    endpoints.derElevationFt(),
                    null,
                    3000);

            double[] along = GeodeticUtils.offsetPointNm(
                    endpoints.startLatitude(),
                    endpoints.startLongitude(),
                    endpoints.runwayHeadingDeg(),
                    3.0);
            double leftBearing = (endpoints.runwayHeadingDeg() + 90.0) % 360.0;
            double[] atOne = GeodeticUtils.offsetPointNm(along[0], along[1], leftBearing, 1.0);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(atOne[0]), new Longitude(atOne[1]), new Altitude(200)));
            assertNull(
                    msawDetector.detectAlert(aircraft),
                    "half-width 1.0 NM inclusive must stay in departure corridor suppress");

            double[] atOutside = GeodeticUtils.offsetPointNm(along[0], along[1], leftBearing, 1.002);
            aircraft.setAircraftPosition(new AircraftPosition(
                    new Latitude(atOutside[0]), new Longitude(atOutside[1]), new Altitude(200)));
            assertNotNull(
                    msawDetector.detectAlert(aircraft),
                    "half-width 1.002 NM must be outside departure corridor");
        }

        private void assertApproachExtensionAlert(
                double distanceNm, double altFt, MsawAlertType expectedType, boolean expectAlert) {
            double[] point = pointOnFinalNm(distanceNm);
            Aircraft aircraft = createAircraft(
                    "TEST_E_" + distanceNm, point[0], point[1], altFt, RJTT_APPROACH_HEADING, 150, 0);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            if (!expectAlert) {
                assertNull(alert);
                return;
            }
            assertNotNull(alert);
            assertEquals(expectedType, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
            if (expectedType == MsawAlertType.MSA) {
                assertEquals(2500.0, alert.msaFt());
            }
        }
    }

    @Nested
    @DisplayName("Threshold suppression 1.0 NM exclusive (T-S)")
    class ThresholdSuppressionBoundaryTests {

        private static final double RJAA_16L_LAT = 35.8052;
        private static final double RJAA_16L_LON = 140.37810833;
        private static final double RJAA_ELEVATION_FT = 140.0;
        private static final double ISOLATED_BEARING_DEG = 305.0;

        @Test
        @DisplayName("T-S1: RJAA 16L 0.9 NM at bearing 305° suppresses")
        void zeroPointNineNmSuppresses() {
            double[] point = GeodeticUtils.offsetPointNm(
                    RJAA_16L_LAT, RJAA_16L_LON, ISOLATED_BEARING_DEG, 0.9);
            double floorFt = RJAA_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * 0.9;
            Aircraft aircraft = createAircraft(
                    "TEST_S1", point[0], point[1], Math.max(50, floorFt - 100), 305, 80, 0);
            assertNull(msawDetector.detectAlert(aircraft), "0.9 NM must suppress");
        }

        @Test
        @DisplayName("T-S2: exclusive radius helper pins < vs <= at exact 1.0")
        void exclusiveRadiusHelperPinsLessThan() {
            assertFalse(
                    MsawDetector.isInsideExclusiveRadiusNm(1.0, 1.0),
                    "distance == radius must not suppress");
            assertTrue(MsawDetector.isInsideExclusiveRadiusNm(0.9, 1.0));
            assertFalse(MsawDetector.isInsideExclusiveRadiusNm(1.0005, 1.0));
        }

        @Test
        @DisplayName("T-S2: RJAA 16L specified 1.0 NM at bearing 305° does not suppress")
        void specifiedOneNmDoesNotSuppress() {
            double[] point = GeodeticUtils.offsetPointNm(
                    RJAA_16L_LAT, RJAA_16L_LON, ISOLATED_BEARING_DEG, 1.0);
            AircraftPosition pos = new AircraftPosition(
                    new Latitude(point[0]), new Longitude(point[1]), new Altitude(200));
            double nearestNm = Double.POSITIVE_INFINITY;
            String nearestId = null;
            for (var runway : runwayCatalog.getAllRunways()) {
                double d = GeodeticUtils.calculateHorizontalDistance(
                        pos,
                        new AircraftPosition(
                                new Latitude(runway.thresholdLatitude()),
                                new Longitude(runway.thresholdLongitude()),
                                new Altitude(0)));
                if (d < nearestNm) {
                    nearestNm = d;
                    nearestId = runway.airportIcao() + " " + runway.designator();
                }
            }
            // Round-trip is ~1.000000003 NM — still outside exclusive 1.0, inside 1.0+0.001.
            assertTrue(nearestNm > 1.0, "measured nearest must exceed nominal 1.0 (got " + nearestNm + ")");
            assertTrue(
                    nearestNm < 1.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM,
                    "measured nearest must stay under inclusive epsilon (got " + nearestNm + ")");
            assertEquals("RJAA 16L", nearestId);

            double floorFt = RJAA_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * nearestNm;
            Aircraft aircraft = createAircraft(
                    "TEST_S2", point[0], point[1], Math.max(50, floorFt - 100), 305, 80, 0);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(alert, "specified 1.0 NM (exclusive) must not suppress");
            assertEquals(MsawAlertType.LOW, alert.type());
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
        }

        @Test
        @DisplayName("T-S2b: 1.0005 NM must not suppress (rejects mistaken inclusive epsilon)")
        void onePoint0005NmDoesNotSuppress() {
            double[] point = GeodeticUtils.offsetPointNm(
                    RJAA_16L_LAT, RJAA_16L_LON, ISOLATED_BEARING_DEG, 1.0005);
            AircraftPosition pos = new AircraftPosition(
                    new Latitude(point[0]), new Longitude(point[1]), new Altitude(200));
            double nearestNm = GeodeticUtils.calculateHorizontalDistance(
                    pos,
                    new AircraftPosition(
                            new Latitude(RJAA_16L_LAT),
                            new Longitude(RJAA_16L_LON),
                            new Altitude(0)));
            assertTrue(nearestNm > 1.0);
            assertTrue(
                    nearestNm < 1.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM,
                    "fixture must sit inside a mistaken inclusive band (got " + nearestNm + ")");
            double floorFt = RJAA_ELEVATION_FT + FLOOR_GRADIENT_FT_PER_NM * nearestNm;
            Aircraft aircraft = createAircraft(
                    "TEST_S2B", point[0], point[1], Math.max(50, floorFt - 100), 305, 80, 0);
            MsawAlert alert = msawDetector.detectAlert(aircraft);
            assertNotNull(
                    alert,
                    "must not apply inclusive epsilon to exclusive 1.0 NM suppression");
            assertEquals(MsawAlertType.LOW, alert.type());
        }

        @Test
        @DisplayName("T-S3: 16R final at 1.0 NM stays suppressed via another threshold circle")
        void sixteenRFinalOneNmStillInOtherCircle() {
            double[] point = pointOnFinalNm(1.0);
            AircraftPosition pos = new AircraftPosition(
                    new Latitude(point[0]), new Longitude(point[1]), new Altitude(200));
            boolean insideOther = false;
            for (var runway : runwayCatalog.getAllRunways()) {
                if ("RJTT".equals(runway.airportIcao()) && "16R".equals(runway.designator())) {
                    continue;
                }
                double d = GeodeticUtils.calculateHorizontalDistance(
                        pos,
                        new AircraftPosition(
                                new Latitude(runway.thresholdLatitude()),
                                new Longitude(runway.thresholdLongitude()),
                                new Altitude(0)));
                if (d < 1.0) {
                    insideOther = true;
                    break;
                }
            }
            assertTrue(insideOther, "fixture requires another threshold within 1.0 NM");
            Aircraft aircraft = createAircraft(
                    "TEST_S3", point[0], point[1], 100, RJTT_APPROACH_HEADING, 80, 0);
            assertNull(msawDetector.detectAlert(aircraft), "multi-threshold OR must suppress");
        }
    }

    @Nested
    @DisplayName("Null and Edge Cases")
    class EdgeCaseTests {

        @Test
        @DisplayName("Null aircraft returns null alert")
        void testNullAircraft() {
            MsawAlert alert = msawDetector.detectAlert(null);

            assertNull(alert, "Null aircraft should return null alert");
        }

        @Test
        @DisplayName("Aircraft climbing away from low altitude clears alert")
        void testClimbingAway() {
            Aircraft aircraft = createAircraft("TEST_CLIMB",
                    35.5, 139.5, 2400,
                    90, 250, 1500);

            MsawAlert alert = msawDetector.detectAlert(aircraft);

            assertNotNull(alert, "Should alert for current low altitude");
            assertEquals(MsawTrigger.CURRENT, alert.trigger());
        }

        @Test
        @DisplayName("isBelowMinimum treats exact floor and within epsilon as not below")
        void testAltitudeFloorEpsilon() {
            assertFalse(MsawDetector.isBelowMinimum(1520.0, 1520.0));
            assertFalse(MsawDetector.isBelowMinimum(1520.0, 1520.0 + MsawDetector.ALTITUDE_FLOOR_EPSILON_FT));
            assertTrue(MsawDetector.isBelowMinimum(1520.0 - MsawDetector.ALTITUDE_FLOOR_EPSILON_FT - 0.01, 1520.0));
        }
    }

    /**
     * Point on the RJTT 16R final, {@code distanceNm} outbound from the threshold
     * along the reciprocal of the approach course (same geometry as RunwayCatalog).
     */
    private double[] pointOnFinalNm(double distanceNm) {
        RunwayDefinition rjtt = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "16R")
                .orElseThrow(() -> new IllegalStateException("RJTT 16R missing from RunwayCatalog"));
        var geometry = runwayCatalog.buildFinalApproachGeometry(rjtt)
                .orElseThrow(() -> new IllegalStateException("RJTT final geometry missing"));
        double outbound = (geometry.approachCourseHeading() + 180.0) % 360.0;
        return GeodeticUtils.offsetPointNm(
                RJTT_THRESHOLD_LAT, RJTT_THRESHOLD_LON, outbound, distanceNm);
    }

    private record SidArmedFixture(
            CommercialAircraft aircraft,
            double originLat,
            double originLon) {}

    private SidArmedFixture armSid34L(String callsign) {
        var rwy = runwayCatalog.findRunway(AirportIcao.of("RJTT"), "34L").orElseThrow();
        var endpoints = runwayCatalog.resolveDepartureEndpoints(rwy).orElseThrow();
        CommercialAircraft aircraft = (CommercialAircraft) createAircraft(
                callsign,
                endpoints.startLatitude(),
                endpoints.startLongitude(),
                200,
                endpoints.runwayHeadingDeg(),
                180,
                0);
        aircraft.beginInitialClimb(
                endpoints.startLatitude(),
                endpoints.startLongitude(),
                endpoints.startElevationFt(),
                endpoints.runwayHeadingDeg(),
                endpoints.derElevationFt(),
                null,
                9000);
        aircraft.armSidHandbackAfterInitialClimb(
                new jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure
                        .ProcedureVaConstraint(330.0, 700));
        aircraft.setAircraftPosition(new AircraftPosition(
                new Latitude(endpoints.startLatitude()),
                new Longitude(endpoints.startLongitude()),
                new Altitude(700)));
        aircraft.calculateNextAircraftVector(1.0);
        assertFalse(aircraft.isInitialClimbActive());
        assertTrue(aircraft.isDeparturePhaseMsawInhibitActive());
        return new SidArmedFixture(
                aircraft, endpoints.startLatitude(), endpoints.startLongitude());
    }

    private void placeAtBearingDistance(
            SidArmedFixture fixture, double bearingDeg, double distanceNm, double altFt) {
        double[] point = GeodeticUtils.offsetPointNm(
                fixture.originLat(), fixture.originLon(), bearingDeg, distanceNm);
        fixture.aircraft().setAircraftPosition(new AircraftPosition(
                new Latitude(point[0]), new Longitude(point[1]), new Altitude(altFt)));
    }

    private double measuredDistanceFromOriginNm(SidArmedFixture fixture) {
        return GeodeticUtils.calculateHorizontalDistance(
                fixture.aircraft().getAircraftPosition(),
                new AircraftPosition(
                        new Latitude(fixture.originLat()),
                        new Longitude(fixture.originLon()),
                        new Altitude(0)));
    }

    private void assertMeasuredDistanceNear(
            SidArmedFixture fixture, double nominalNm, double toleranceNm) {
        double measured = measuredDistanceFromOriginNm(fixture);
        assertEquals(nominalNm, measured, toleranceNm, "measured distance from origin");
    }

    private Aircraft createAircraft(String callsign, double lat, double lon, double altFt,
                                    double heading, double groundSpeed, double verticalSpeed) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                new AircraftPosition(
                        new Latitude(lat),
                        new Longitude(lon),
                        new Altitude(altFt)
                ),
                new AircraftVector(
                        new Heading(heading),
                        new GroundSpeed(groundSpeed),
                        new VerticalSpeed(verticalSpeed)
                ), Optional.of(AirportIata.of("HND")), Optional.of(AirportIcao.of("RJTT")), Optional.of(AirportIata.of("NRT")), Optional.of(AirportIcao.of("RJAA")),
                "2024-12-13T15:00:00Z"
        );
    }
}
