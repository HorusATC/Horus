package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.EARTH_RADIUS;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants.NAUTICAL_MILES_TO_KM;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.PositionUtils;

/**
 * Pins CPA closest-horizontal agreement with GeodeticUtils for near-stationary pairs.
 */
class CpaDistanceAgreementTest {

    private ConflictDetector conflictDetector;

    @BeforeEach
    void setUp() {
        conflictDetector = new ConflictDetector();
    }

    @Test
    void underFiftyNmStationaryPairCpaMatchesGeodeticWithinOneNanoNm() {
        // ~10 NM east of RJTT: planar and GeodeticUtils both use the same approximation under 50 NM.
        Aircraft a = aircraft("CPA001", 35.5494, 139.7798, 10000, 90, 0, 0);
        Aircraft b = aircraft("CPA002", 35.5494, 139.7798 + 0.20, 10000, 90, 0, 0);

        double geodeticNm = GeodeticUtils.calculateHorizontalDistance(
                a.getAircraftPosition(), b.getAircraftPosition());
        assertThat(geodeticNm).isLessThan(50.0);

        RiskAssessment risk = conflictDetector.calculateConflictRisk(a, b);
        assertThat(risk.getClosestHorizontalDistance())
                .isCloseTo(geodeticNm, within(1e-9));
    }

    @Test
    void overFiftyNmStationaryPairRecordsPlanarVersusHaversineGap() {
        // Haneda–Itami scale (~234 NM): CPA uses planar relative position; GeodeticUtils switches to haversine.
        Aircraft haneda = aircraft("HND001", 35.5494, 139.7798, 30000, 270, 0, 0);
        Aircraft itami = aircraft("ITM001", 34.7855, 135.4382, 30000, 270, 0, 0);

        double planarNm = PositionUtils.calculateApproximateDistance(
                35.5494, 139.7798, 34.7855, 135.4382) / NAUTICAL_MILES_TO_KM;
        double geodeticNm = GeodeticUtils.calculateHorizontalDistance(
                haneda.getAircraftPosition(), itami.getAircraftPosition());
        assertThat(planarNm).isGreaterThan(50.0);
        assertThat(geodeticNm).isNotEqualTo(planarNm);

        RiskAssessment risk = conflictDetector.calculateConflictRisk(haneda, itami);
        double cpaNm = risk.getClosestHorizontalDistance();
        assertThat(cpaNm).isCloseTo(planarNm, within(1e-9));
        assertThat(Math.abs(cpaNm - geodeticNm)).isGreaterThan(0.01);

        // Sanity: earth radius used by planar is the shared constant (km).
        assertThat(EARTH_RADIUS).isEqualTo(6378.1);
    }

    private static Aircraft aircraft(
            String callsign,
            double lat,
            double lon,
            double alt,
            double heading,
            double groundSpeed,
            double verticalSpeed) {
        AircraftPosition position = new AircraftPosition(
                new Latitude(lat), new Longitude(lon), new Altitude(alt));
        AircraftVector vector = new AircraftVector(
                new Heading(heading), new GroundSpeed(groundSpeed), new VerticalSpeed(verticalSpeed));
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                position,
                vector,
                "HND",
                "RJTT",
                "ITM",
                "RJOO",
                "2026-12-13T00:00:00Z");
    }
}
