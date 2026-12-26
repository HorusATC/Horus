package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindField;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

class WindFieldAltitudeSeamTest {

    @Test
    void aircraftQueriesWindFieldWithItsOwnAltitude() {
        AtomicReference<Double> queriedAltitudeFt = new AtomicReference<>();
        WindField altitudeSensitive = (lat, lon, altitudeFt) -> {
            queriedAltitudeFt.set(altitudeFt);
            if (altitudeFt >= 10_000.0) {
                return HorizontalWind.measured(270, 40);
            }
            return HorizontalWind.measured(90, 10);
        };

        CommercialAircraft low = aircraftAt(5_000, 90.0, 200.0);
        low.setWindField(altitudeSensitive);
        assertEquals(5_000.0, queriedAltitudeFt.get(), 1e-9);
        assertEquals(190.0, low.getAircraftVector().groundSpeed.toDouble(), 1e-9);
        assertEquals(90.0, low.getAircraftVector().trackDeg, 1e-9);

        CommercialAircraft high = aircraftAt(15_000, 90.0, 200.0);
        high.setWindField(altitudeSensitive);
        assertEquals(15_000.0, queriedAltitudeFt.get(), 1e-9);
        assertEquals(240.0, high.getAircraftVector().groundSpeed.toDouble(), 1e-9);
        assertEquals(90.0, high.getAircraftVector().trackDeg, 1e-9);

        assertNotEquals(
                low.getAircraftVector().groundSpeed.toDouble(),
                high.getAircraftVector().groundSpeed.toDouble());
    }

    private static CommercialAircraft aircraftAt(double altitudeFt, double headingDeg, double tasKt) {
        return new CommercialAircraft(
                new Callsign("WALT01"),
                new AircraftType("B738"),
                new AircraftPosition(
                        new Latitude(35.0), new Longitude(139.0), new Altitude(altitudeFt)),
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
}
