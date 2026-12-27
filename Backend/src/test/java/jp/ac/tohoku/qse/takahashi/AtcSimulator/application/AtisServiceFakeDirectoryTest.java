package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.AirportDirectory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

@DisplayName("AtisService with fake AirportDirectory")
class AtisServiceFakeDirectoryTest {

    @Test
    @DisplayName("builds service with fake directory and returns default ATIS")
    void getAtis_withFakeDirectory_returnsDefaultRunwayAndIdent() {
        AirportIcao icao = AirportIcao.of("RJTT");
        RunwayDefinition runway16R = new RunwayDefinition(
                icao, "16R", 149.88, 35.55, 139.77, 3000);
        Airport airport = new Airport(
                icao,
                Optional.empty(),
                "Tokyo International",
                new GeoPoint(35.55, 139.78),
                List.of(runway16R));
        FakeAirportDirectory directory = new FakeAirportDirectory(Map.of(icao, airport));

        AtisService service = new AtisService(directory);
        Map<String, Object> atis = service.getAtis(icao);

        assertThat(atis)
                .containsEntry("airportIcao", "RJTT")
                .containsEntry("runwayInUse", "16R")
                .containsEntry("informationIdent", "A")
                .containsEntry("availableRunways", List.of("16R"));
    }

    private static final class FakeAirportDirectory implements AirportDirectory {

        private final Map<AirportIcao, Airport> byIcao;

        FakeAirportDirectory(Map<AirportIcao, Airport> byIcao) {
            this.byIcao = Map.copyOf(new HashMap<>(byIcao));
        }

        @Override
        public Optional<Airport> find(AirportIcao icao) {
            return Optional.ofNullable(byIcao.get(icao));
        }

        @Override
        public List<Airport> all() {
            return List.copyOf(byIcao.values());
        }
    }
}
