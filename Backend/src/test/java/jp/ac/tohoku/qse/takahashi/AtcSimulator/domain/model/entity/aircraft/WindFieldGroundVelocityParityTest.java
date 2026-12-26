package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.MathUtils;

class WindFieldGroundVelocityParityTest {

    @ParameterizedTest
    @CsvSource({
        "90.0, 120.0, 270, 20",
        "90.0, 120.0, 90, 20",
        "90.0, 120.0, 360, 20",
        "45.0, 250.0, 180, 30",
        "180.0, 200.0, 90, 15"
    })
    void groundSpeedAndTrackMatchPreRefactorFormula(
            double headingDeg, double tasKt, int windFromDeg, int windSpeedKt) {
        ExpectedGroundVelocity expected =
                preRefactorGroundVelocity(headingDeg, tasKt, windFromDeg, windSpeedKt);

        CommercialAircraft aircraft = aircraftAt(headingDeg, tasKt);
        aircraft.setAmbientWind(UniformWind.measured(windFromDeg, windSpeedKt));

        assertEquals(expected.groundSpeedKt, aircraft.getAircraftVector().groundSpeed.toDouble(), 1e-9);
        assertEquals(expected.trackDeg, aircraft.getAircraftVector().trackDeg, 1e-9);
        assertEquals(tasKt, aircraft.getAircraftVector().trueAirspeedKnots, 1e-9);
    }

    @Test
    void missingWindLeavesGroundSpeedEqualToTas() {
        CommercialAircraft aircraft = aircraftAt(90.0, 180.0);
        aircraft.setAmbientWind(UniformWind.missing());
        assertEquals(180.0, aircraft.getAircraftVector().groundSpeed.toDouble(), 1e-9);
        assertEquals(90.0, aircraft.getAircraftVector().trackDeg, 1e-9);
    }

    private static ExpectedGroundVelocity preRefactorGroundVelocity(
            double headingDeg, double trueAirspeedKt, int windFromDeg, int windSpeedKt) {
        double tas = Math.max(0.0, trueAirspeedKt);
        if (windSpeedKt <= 0 || tas == 0.0 && windSpeedKt == 0) {
            return new ExpectedGroundVelocity(tas, MathUtils.normalizeAngle(headingDeg));
        }
        double headingRad = Math.toRadians(headingDeg);
        double tasEast = tas * Math.sin(headingRad);
        double tasNorth = tas * Math.cos(headingRad);
        double fromRad = Math.toRadians(windFromDeg);
        double windEast = -windSpeedKt * Math.sin(fromRad);
        double windNorth = -windSpeedKt * Math.cos(fromRad);
        double gsEast = tasEast + windEast;
        double gsNorth = tasNorth + windNorth;
        double gs = Math.hypot(gsEast, gsNorth);
        if (gs < 1e-9) {
            return new ExpectedGroundVelocity(0.0, MathUtils.normalizeAngle(headingDeg));
        }
        double trackDeg = MathUtils.normalizeAngle(Math.toDegrees(Math.atan2(gsEast, gsNorth)));
        return new ExpectedGroundVelocity(gs, trackDeg);
    }

    private static CommercialAircraft aircraftAt(double headingDeg, double tasKt) {
        return new CommercialAircraft(
                new Callsign("WPAR01"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(35.0), new Longitude(139.0), new Altitude(10_000)),
                new AircraftVector(
                        new Heading(headingDeg),
                        new GroundSpeed(tasKt),
                        new VerticalSpeed(0)),
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                "2026-01-01T00:00:00Z");
    }

    private record ExpectedGroundVelocity(double groundSpeedKt, double trackDeg) {}
}
