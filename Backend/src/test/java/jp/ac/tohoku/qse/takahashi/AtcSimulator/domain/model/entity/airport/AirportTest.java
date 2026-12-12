package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

class AirportTest {

    @Test
    void rejectsSwappedLatLonOutsideJapanBox() {
        assertThatThrownBy(() -> new Airport(
                        AirportIcao.of("RJTT"),
                        Optional.empty(),
                        "Tokyo",
                        new GeoPoint(40.0, 100.0),
                        List.of()))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsNegativeLongitudeSignError() {
        assertThatThrownBy(() -> new Airport(
                        AirportIcao.of("RJTT"),
                        Optional.empty(),
                        "Tokyo",
                        new GeoPoint(35.5533, -139.7811),
                        List.of()))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsBlankName() {
        assertThatThrownBy(() -> new Airport(
                        AirportIcao.of("RJTT"),
                        Optional.empty(),
                        "  ",
                        new GeoPoint(35.5533, 139.7811),
                        List.of()))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void rejectsRunwayWithDifferentIcao() {
        RunwayDefinition runway = new RunwayDefinition(
                AirportIcao.of("RJAA"), "16R", 160, 35.0, 140.0, 3000);
        assertThatThrownBy(() -> new Airport(
                        AirportIcao.of("RJTT"),
                        Optional.empty(),
                        "Tokyo",
                        new GeoPoint(35.5533, 139.7811),
                        List.of(runway)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void geoPointRejectsOutOfRange() {
        assertThatThrownBy(() -> new GeoPoint(91.0, 0.0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GeoPoint(0.0, 181.0)).isInstanceOf(IllegalArgumentException.class);
    }
}
