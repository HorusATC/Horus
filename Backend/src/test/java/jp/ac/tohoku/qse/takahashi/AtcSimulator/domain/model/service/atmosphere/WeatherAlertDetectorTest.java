package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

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
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.AircraftLocationDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

class WeatherAlertDetectorTest {

    private static final double CELL_LAT = 35.0;
    private static final double CELL_LON = 139.0;
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private MutableWeatherCellProvider cells;
    private WeatherAlertDetector detector;

    @BeforeEach
    void setUp() {
        cells = new MutableWeatherCellProvider();
        detector = new WeatherAlertDetector(cells);
    }

    @Test
    void insideAtExactRadiusTriggersInside() {
        cells.set(List.of(cell(10.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        double[] atRadius = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 90.0, 10.0);
        Aircraft aircraft = aircraft("RAD_EQ", atRadius[0], atRadius[1], 10000, 90, 250, 0);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.INSIDE, alert.trigger());
        assertEquals(WeatherCellIntensity.MODERATE, alert.intensity());
        assertTrue(measuredDistanceNm(aircraft) <= 10.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM);
    }

    @Test
    void insideAtRadiusPlusEpsilonTriggersInside() {
        cells.set(List.of(cell(10.0, WeatherCellIntensity.HEAVY, 0, 60000)));
        double[] atEpsilon = GeodeticUtils.offsetPointNm(
                CELL_LAT, CELL_LON, 90.0, 10.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM * 0.5);
        Aircraft aircraft = aircraft("RAD_EPS", atEpsilon[0], atEpsilon[1], 10000, 90, 250, 0);
        double measured = measuredDistanceNm(aircraft);
        assertTrue(measured > 10.0);
        assertTrue(measured <= 10.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.INSIDE, alert.trigger());
    }

    @Test
    void outsideBeyondRadiusPlusEpsilonDoesNotTriggerInside() {
        cells.set(List.of(cell(10.0, WeatherCellIntensity.HEAVY, 0, 60000)));
        double[] outside = GeodeticUtils.offsetPointNm(
                CELL_LAT, CELL_LON, 90.0, 10.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM + 0.1);
        Aircraft aircraft = aircraft("RAD_OUT", outside[0], outside[1], 10000, 90, 250, 0);
        assertTrue(measuredDistanceNm(aircraft) > 10.0 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM);

        assertNull(detector.detectAlert(aircraft));
    }

    @Test
    void altitudeBoundariesInclusiveAndBaseEqualsTop() {
        cells.set(List.of(cell(20.0, WeatherCellIntensity.MODERATE, 5000, 5000)));
        Aircraft atBase = aircraft("ALT_EQ", CELL_LAT, CELL_LON, 5000, 90, 200, 0);
        Aircraft below = aircraft("ALT_LO", CELL_LAT, CELL_LON, 4999.9, 90, 200, 0);
        Aircraft above = aircraft("ALT_HI", CELL_LAT, CELL_LON, 5000.1, 90, 200, 0);

        assertEquals(WeatherAlertTrigger.INSIDE, detector.detectAlert(atBase).trigger());
        assertNull(detector.detectAlert(below));
        assertNull(detector.detectAlert(above));
    }

    @Test
    void missingBaseAndTopUseDefaultBand() {
        cells.set(List.of(new WeatherCell(
                CELL_LAT, CELL_LON, 15.0, WeatherCellIntensity.EXTREME, null, null)));
        Aircraft atZero = aircraft("DEF_LO", CELL_LAT, CELL_LON, 0, 90, 200, 0);
        Aircraft atTop = aircraft("DEF_HI", CELL_LAT, CELL_LON, 60000, 90, 200, 0);
        Aircraft aboveTop = aircraft("DEF_OVER", CELL_LAT, CELL_LON, 60000.1, 90, 200, 0);

        assertEquals(WeatherAlertTrigger.INSIDE, detector.detectAlert(atZero).trigger());
        assertEquals(WeatherAlertTrigger.INSIDE, detector.detectAlert(atTop).trigger());
        assertNull(detector.detectAlert(aboveTop));
    }

    @Test
    void smallCellCrossedMidSweepIsPredicted() {
        cells.set(List.of(cell(0.5, WeatherCellIntensity.HEAVY, 0, 60000)));
        double distanceToCenterNm = 5.0;
        double[] start = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, distanceToCenterNm);
        double groundSpeedKt = 180.0;
        Aircraft aircraft = aircraft("TINY", start[0], start[1], 10000, 90, groundSpeedKt, 0);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
        assertEquals(WeatherCellIntensity.HEAVY, alert.intensity());

        AircraftPosition cellCenter = new AircraftPosition(
                new Latitude(CELL_LAT), new Longitude(CELL_LON), new Altitude(0));
        AircraftPosition atCenterTime = GeodeticUtils.predictPosition(
                aircraft.getAircraftPosition(), aircraft.getAircraftVector(), 100.0);
        assertTrue(GeodeticUtils.calculateHorizontalDistance(atCenterTime, cellCenter)
                <= 0.5 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM);
        AircraftPosition at120s = GeodeticUtils.predictPosition(
                aircraft.getAircraftPosition(), aircraft.getAircraftVector(), 120.0);
        assertTrue(GeodeticUtils.calculateHorizontalDistance(at120s, cellCenter)
                > 0.5 + GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM);
    }

    @Test
    void entryJustInsideHorizonIsPredicted() {
        cells.set(List.of(cell(5.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        double groundSpeedKt = 300.0;
        double nmIn120s = groundSpeedKt * (WeatherAlertDetector.PREDICTION_HORIZON_SECONDS / 3600.0);
        double distanceNm = nmIn120s + 5.0 - 0.05;
        double[] start = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, distanceNm);
        Aircraft aircraft = aircraft("IN120", start[0], start[1], 10000, 90, groundSpeedKt, 0);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
    }

    @Test
    void entryJustOutsideHorizonDoesNotAlert() {
        cells.set(List.of(cell(5.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        double groundSpeedKt = 300.0;
        double nmIn120s = groundSpeedKt * (WeatherAlertDetector.PREDICTION_HORIZON_SECONDS / 3600.0);
        double distanceNm = nmIn120s + 5.0 + 0.5;
        double[] start = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, distanceNm);
        Aircraft aircraft = aircraft("OUT120", start[0], start[1], 10000, 90, groundSpeedKt, 0);

        assertNull(detector.detectAlert(aircraft));
    }

    @Test
    void climbingIntoBandIsPredicted() {
        cells.set(List.of(cell(20.0, WeatherCellIntensity.HEAVY, 10000, 12000)));
        Aircraft aircraft = aircraft("CLIMB", CELL_LAT, CELL_LON, 8000, 90, 200, 1500);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
    }

    @Test
    void descendingIntoBandIsPredicted() {
        cells.set(List.of(cell(20.0, WeatherCellIntensity.HEAVY, 10000, 12000)));
        Aircraft aircraft = aircraft("DESC", CELL_LAT, CELL_LON, 14000, 90, 200, -1500);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
    }

    @Test
    void overlappingPrefersInsideOverPredictedExtreme() {
        cells.set(List.of(
                new WeatherCell(CELL_LAT, CELL_LON + 0.25, 5.0, WeatherCellIntensity.EXTREME, 0, 60000),
                new WeatherCell(CELL_LAT, CELL_LON, 30.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        Aircraft insideModerate = aircraft("OV_IN", CELL_LAT, CELL_LON, 10000, 90, 200, 0);

        WeatherAlert alert = detector.detectAlert(insideModerate);

        assertEquals(WeatherAlertTrigger.INSIDE, alert.trigger());
        assertEquals(WeatherCellIntensity.MODERATE, alert.intensity());
    }

    @Test
    void overlappingPredictedPrefersHigherIntensity() {
        double[] west = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, 15.0);
        cells.set(List.of(
                new WeatherCell(CELL_LAT, CELL_LON, 10.0, WeatherCellIntensity.MODERATE, 0, 60000),
                new WeatherCell(CELL_LAT, CELL_LON, 10.0, WeatherCellIntensity.HEAVY, 0, 60000)));
        Aircraft approaching = aircraft("OV_INT", west[0], west[1], 10000, 90, 300, 0);

        WeatherAlert alert = detector.detectAlert(approaching);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
        assertEquals(WeatherCellIntensity.HEAVY, alert.intensity());
    }

    @Test
    void overlappingSameIntensityPrefersEarlierEntryThenLowerIndex() {
        double[] nearCenter = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 90.0, 8.0);
        double[] farCenter = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 90.0, 18.0);
        double[] start = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, 5.0);
        cells.set(List.of(
                new WeatherCell(farCenter[0], farCenter[1], 2.0, WeatherCellIntensity.MODERATE, 0, 60000),
                new WeatherCell(nearCenter[0], nearCenter[1], 2.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        Aircraft towardNearFirst = aircraft("OV_EARLY", start[0], start[1], 10000, 90, 360, 0);

        WeatherAlert earlier = detector.detectAlert(towardNearFirst);
        assertNotNull(earlier);
        assertEquals(WeatherAlertTrigger.PREDICTED, earlier.trigger());
        assertEquals(WeatherCellIntensity.MODERATE, earlier.intensity());

        cells.set(List.of(
                new WeatherCell(CELL_LAT, CELL_LON, 10.0, WeatherCellIntensity.MODERATE, 0, 60000),
                new WeatherCell(CELL_LAT, CELL_LON, 10.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        double[] west = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, 15.0);
        Aircraft approaching = aircraft("OV_IDX", west[0], west[1], 10000, 90, 300, 0);
        WeatherAlert lowerIndex = detector.detectAlert(approaching);
        assertNotNull(lowerIndex);
        assertEquals(WeatherAlertTrigger.PREDICTED, lowerIndex.trigger());
        assertEquals(WeatherCellIntensity.MODERATE, lowerIndex.intensity());
    }

    @Test
    void lightIntensityNeverAlerts() {
        cells.set(List.of(cell(20.0, WeatherCellIntensity.LIGHT, 0, 60000)));
        Aircraft aircraft = aircraft("LIGHT", CELL_LAT, CELL_LON, 10000, 90, 200, 0);
        assertNull(detector.detectAlert(aircraft));
    }

    @Test
    void stationaryCellRegressionPredictedUnchanged() {
        cells.set(List.of(cell(5.0, WeatherCellIntensity.MODERATE, 0, 60000)));
        double groundSpeedKt = 300.0;
        double nmIn120s = groundSpeedKt * (WeatherAlertDetector.PREDICTION_HORIZON_SECONDS / 3600.0);
        double distanceNm = nmIn120s + 5.0 - 0.05;
        double[] start = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, distanceNm);
        Aircraft aircraft = aircraft("STATREG", start[0], start[1], 10000, 90, groundSpeedKt, 0);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
    }

    @Test
    void driftingCellSweepingOntoStationaryAircraftIsPredicted() {
        double radiusNm = 5.0;
        double driftSpeedKt = 150.0;
        double distanceNm = radiusNm + 3.0;
        double[] cellAnchor = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 270.0, distanceNm);
        cells.set(List.of(new WeatherCell(
                cellAnchor[0],
                cellAnchor[1],
                radiusNm,
                WeatherCellIntensity.HEAVY,
                0,
                60000,
                driftSpeedKt,
                90.0)));
        Aircraft aircraft = aircraft("SWEEP", CELL_LAT, CELL_LON, 10000, 0, 0, 0);

        WeatherAlert alert = detector.detectAlert(aircraft);

        assertNotNull(alert);
        assertEquals(WeatherAlertTrigger.PREDICTED, alert.trigger());
        assertEquals(WeatherCellIntensity.HEAVY, alert.intensity());
    }

    @Test
    void coMovingParallelOutsideRadiusDoesNotAlert() {
        double radiusNm = 5.0;
        double[] cellCenter = GeodeticUtils.offsetPointNm(CELL_LAT, CELL_LON, 0.0, radiusNm + 2.0);
        cells.set(List.of(new WeatherCell(
                cellCenter[0],
                cellCenter[1],
                radiusNm,
                WeatherCellIntensity.HEAVY,
                0,
                60000,
                300.0,
                90.0)));
        Aircraft aircraft = aircraft("COMOVE", CELL_LAT, CELL_LON, 10000, 90, 300, 0);

        assertNull(detector.detectAlert(aircraft));
    }

    @Test
    void noCellsOmitsWeatherAlertKeyInLocationDtoJson() throws Exception {
        cells.set(List.of());
        AircraftLocationDto dto = new AircraftLocationDto(
                "NOCELL",
                new AircraftLocationDto.PositionDto(CELL_LAT, CELL_LON, 10000),
                new AircraftLocationDto.VectorDto(90, 250, 0, 90),
                new AircraftLocationDto.InstructedVectorDto(90, 250, 10000, null, null),
                null,
                "JET",
                "B738",
                "HND",
                "RJTT",
                "NRT",
                "RJAA",
                "2024-12-13T15:00:00Z",
                null,
                "NONE",
                "HEADING",
                false,
                false,
                false,
                false,
                0.0,
                null,
                null,
                null,
                null,
                null);
        String json = OBJECT_MAPPER.writeValueAsString(dto);
        JsonNode node = OBJECT_MAPPER.readTree(json);
        assertFalse(node.has("weatherAlert"));
    }

    private static double measuredDistanceNm(Aircraft aircraft) {
        return GeodeticUtils.calculateHorizontalDistance(
                aircraft.getAircraftPosition(),
                new AircraftPosition(new Latitude(CELL_LAT), new Longitude(CELL_LON), new Altitude(0)));
    }

    private static WeatherCell cell(
            double radiusNm, WeatherCellIntensity intensity, Integer base, Integer top) {
        return new WeatherCell(CELL_LAT, CELL_LON, radiusNm, intensity, base, top);
    }

    private static Aircraft aircraft(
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
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                "2024-12-13T15:00:00Z");
    }

    private static final class MutableWeatherCellProvider implements WeatherCellProvider {
        private List<WeatherCell> cells = List.of();

        void set(List<WeatherCell> next) {
            cells = List.copyOf(new ArrayList<>(next));
        }

        @Override
        public List<WeatherCell> currentCells() {
            return cells;
        }
    }
}
