package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDataSource;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

@DisplayName("MsawDetector with fake MsaDataSource and RunwayDataSource")
class MsawDetectorFakeDataSourceTest {

    @Test
    @DisplayName("builds detector with fakes and alerts below area MSA")
    void detectAlert_withFakeDataSources_alertsBelowAreaMsa() {
        List<MsaLatLon> square = List.of(
                new MsaLatLon(35.0, 139.0),
                new MsaLatLon(36.0, 139.0),
                new MsaLatLon(36.0, 140.0),
                new MsaLatLon(35.0, 140.0));
        FakeMsaDataSource msa = new FakeMsaDataSource(
                45.0,
                0.0,
                1.0,
                10.0,
                300.0,
                List.of(new MsaArea("test", "test", 5000.0, square)));
        FakeRunwayDataSource runways = new FakeRunwayDataSource(List.of());

        MsawDetector detector = new MsawDetector(msa, runways);
        Aircraft aircraft = createAircraft(35.5, 139.5, 2000.0);
        MsawAlert alert = detector.detectAlert(aircraft);

        assertThat(alert).isNotNull();
        assertThat(alert.type()).isEqualTo(MsawAlertType.MSA);
        assertThat(alert.msaFt()).isEqualTo(5000.0);
        assertThat(alert.trigger()).isEqualTo(MsawTrigger.CURRENT);
    }

    private static Aircraft createAircraft(double lat, double lon, double altitudeFt) {
        return new CommercialAircraft(
                new Callsign("FAKE01"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(altitudeFt)),
                new AircraftVector(new Heading(90.0), new GroundSpeed(250.0), new VerticalSpeed(0.0)),
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                "2024-12-13T15:00:00Z");
    }

    private static final class FakeMsaDataSource implements MsaDataSource {

        private final double predictionTimeSeconds;
        private final double suppressionDistanceNm;
        private final double approachCorridorWidthNm;
        private final double approachCorridorExtensionNm;
        private final double approachFloorGradientFtPerNm;
        private final List<MsaArea> areas;

        FakeMsaDataSource(
                double predictionTimeSeconds,
                double suppressionDistanceNm,
                double approachCorridorWidthNm,
                double approachCorridorExtensionNm,
                double approachFloorGradientFtPerNm,
                List<MsaArea> areas) {
            this.predictionTimeSeconds = predictionTimeSeconds;
            this.suppressionDistanceNm = suppressionDistanceNm;
            this.approachCorridorWidthNm = approachCorridorWidthNm;
            this.approachCorridorExtensionNm = approachCorridorExtensionNm;
            this.approachFloorGradientFtPerNm = approachFloorGradientFtPerNm;
            this.areas = List.copyOf(areas);
        }

        @Override
        public double getSuppressionDistanceNm() {
            return suppressionDistanceNm;
        }

        @Override
        public double getApproachCorridorWidthNm() {
            return approachCorridorWidthNm;
        }

        @Override
        public double getApproachCorridorExtensionNm() {
            return approachCorridorExtensionNm;
        }

        @Override
        public double getApproachFloorGradientFtPerNm() {
            return approachFloorGradientFtPerNm;
        }

        @Override
        public double getPredictionTimeSeconds() {
            return predictionTimeSeconds;
        }

        @Override
        public double getAirportElevationFt(AirportIcao icao) {
            return 0.0;
        }

        @Override
        public List<MsaArea> getAreas() {
            return areas;
        }
    }

    private static final class FakeRunwayDataSource implements RunwayDataSource {

        private final List<RunwayDefinition> runways;

        FakeRunwayDataSource(List<RunwayDefinition> runways) {
            this.runways = List.copyOf(runways);
        }

        @Override
        public List<RunwayDefinition> getAllRunways() {
            return runways;
        }
    }
}
