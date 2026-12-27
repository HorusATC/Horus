package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

class ScenarioWeatherStoreTest {

    @Test
    void stationaryCellUnchangedAfterAdvance() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell stationary =
                new WeatherCell(35.0, 139.0, 10.0, WeatherCellIntensity.MODERATE, 0, 60000);
        store.replaceAll(List.of(stationary));

        store.advance(3600.0);

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isEqualTo(35.0);
        assertThat(after.longitude()).isEqualTo(139.0);
        assertThat(after.driftSpeedKt()).isNull();
        assertThat(after.driftHeadingDeg()).isNull();
    }

    @Test
    void driftingCellAdvectsExactDistanceAndBearing() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell drifting = new WeatherCell(
                35.0, 139.0, 10.0, WeatherCellIntensity.HEAVY, 0, 60000, 60.0, 90.0);
        store.replaceAll(List.of(drifting));

        store.advance(3600.0);

        double[] expected = GeodeticUtils.offsetPointNm(35.0, 139.0, 90.0, 60.0);
        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isCloseTo(expected[0], within(1e-9));
        assertThat(after.longitude()).isCloseTo(expected[1], within(1e-9));
        assertThat(after.driftSpeedKt()).isEqualTo(60.0);
        assertThat(after.driftHeadingDeg()).isEqualTo(90.0);
    }

    @Test
    void advanceZeroAndNegativeIgnored() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell drifting = new WeatherCell(
                35.0, 139.0, 10.0, WeatherCellIntensity.HEAVY, 0, 60000, 60.0, 90.0);
        store.replaceAll(List.of(drifting));

        store.advance(0.0);
        store.advance(-5.0);
        store.advance(Double.NaN);

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isEqualTo(35.0);
        assertThat(after.longitude()).isEqualTo(139.0);
    }

    @Test
    void replaceAllResetsElapsedSimSeconds() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell drifting = new WeatherCell(
                35.0, 139.0, 10.0, WeatherCellIntensity.HEAVY, 0, 60000, 60.0, 90.0);
        store.replaceAll(List.of(drifting));
        store.advance(3600.0);
        assertThat(store.currentCells().get(0).longitude()).isNotEqualTo(139.0);

        store.replaceAll(List.of(drifting));

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isEqualTo(35.0);
        assertThat(after.longitude()).isEqualTo(139.0);
    }

    @Test
    void antimeridianLongitudeWrapsIntoRange() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell drifting = new WeatherCell(
                0.0, 179.5, 5.0, WeatherCellIntensity.LIGHT, null, null, 120.0, 90.0);
        store.replaceAll(List.of(drifting));

        store.advance(3600.0);

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.longitude()).isGreaterThanOrEqualTo(-180.0);
        assertThat(after.longitude()).isLessThanOrEqualTo(180.0);
        assertThat(after.longitude()).isLessThan(0.0);
    }

    @Test
    void zeroDriftSpeedWithHeadingStaysStationary() {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell zeroSpeed = new WeatherCell(
                35.0, 139.0, 10.0, WeatherCellIntensity.MODERATE, 0, 60000, 0.0, 180.0);
        store.replaceAll(List.of(zeroSpeed));

        store.advance(7200.0);

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isEqualTo(35.0);
        assertThat(after.longitude()).isEqualTo(139.0);
        assertThat(after.driftSpeedKt()).isEqualTo(0.0);
        assertThat(after.driftHeadingDeg()).isEqualTo(180.0);
    }

    @ParameterizedTest
    @CsvSource({
        "89.89006, 0.0, 0.0, 158.59705584, 90.0",
        "-89.89006, 45.0, 180.0, 158.59705584, -90.0"
    })
    void polewardDriftLandingOnPoleStaysFiniteWithinLatLonBounds(
            double startLatitudeDeg,
            double startLongitudeDeg,
            double driftHeadingDeg,
            double advanceSimSeconds,
            double expectedLatitudeDeg) {
        ScenarioWeatherStore store = new ScenarioWeatherStore();
        WeatherCell nearPole = new WeatherCell(
                startLatitudeDeg,
                startLongitudeDeg,
                5.0,
                WeatherCellIntensity.HEAVY,
                null,
                null,
                150.0,
                driftHeadingDeg);
        store.replaceAll(List.of(nearPole));

        store.advance(advanceSimSeconds);

        WeatherCell after = store.currentCells().get(0);
        assertThat(after.latitude()).isFinite();
        assertThat(after.longitude()).isFinite();
        assertThat(after.latitude()).isCloseTo(expectedLatitudeDeg, within(1e-9));
        assertThat(after.longitude()).isGreaterThanOrEqualTo(-180.0);
        assertThat(after.longitude()).isLessThan(180.0);
    }
}
