package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.RunwayDefinition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

class AirportCatalogTest {

    @Test
    void combinesFixtureRowsWithRunways() {
        AirportCatalog catalog = new AirportCatalog(
                List.of(row("RJTT", 35.5533, 139.7811), row("RJAA", 35.7653, 140.3856)),
                List.of(new RunwayDefinition(AirportIcao.of("RJTT"), "16R", 160, 35.5, 139.7, 3000)));
        assertThat(catalog.find(AirportIcao.of("RJTT"))).isPresent();
        assertThat(catalog.find(AirportIcao.of("RJTT")).orElseThrow().runways()).hasSize(1);
        assertThat(catalog.find(AirportIcao.of("RJAA")).orElseThrow().runways()).isEmpty();
    }

    @Test
    void failsWhenRunwayReferencesUnknownIcao() {
        assertThatThrownBy(() -> new AirportCatalog(
                        List.of(row("RJTT", 35.5533, 139.7811)),
                        List.of(new RunwayDefinition(AirportIcao.of("RJAA"), "16R", 160, 35.5, 140.0, 3000))))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("RJAA");
    }

    @Test
    void failsOnDuplicateIcao() {
        assertThatThrownBy(() -> new AirportCatalog(
                        List.of(
                                row("RJTT", 35.5533, 139.7811),
                                row("RJAA", 35.7653, 140.3856),
                                row("RJTT", 35.6, 139.8),
                                row("RJAA", 35.7, 140.4)),
                        List.of()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("RJAA")
                .hasMessageContaining("RJTT");
    }

    @Test
    void failsOnDuplicateArp() {
        assertThatThrownBy(() -> new AirportCatalog(
                        List.of(row("RJCA", 43.6708, 142.4475), row("RJEC", 43.6708, 142.4475)),
                        List.of()))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void realClasspathCatalogLoadsWithoutIataAirports() {
        AirportCatalog catalog = new AirportCatalog(new RunwayCatalog());
        assertThat(catalog.all()).hasSize(104);
        assertThat(catalog.find(AirportIcao.of("RJAK")).orElseThrow().iata()).isEmpty();
        List<Map<String, Object>> api = catalog.toApiMaps();
        assertThat(api.get(0).keySet().stream().toList().subList(0, 4))
                .containsExactly("icaoCode", "latitude", "longitude", "name");
        Map<String, Object> haneda = api.stream()
                .filter(row -> "RJTT".equals(row.get("icaoCode")))
                .findFirst()
                .orElseThrow();
        assertThat(haneda.keySet().stream().toList())
                .containsExactly("icaoCode", "latitude", "longitude", "name", "iataCode");
    }

    @Test
    void apiMapsAreIcaoAscending() {
        List<Map<String, Object>> api = new AirportCatalog(new RunwayCatalog()).toApiMaps();
        List<String> icaos = api.stream().map(row -> (String) row.get("icaoCode")).toList();
        assertThat(icaos).isSorted();
        assertThat(icaos).hasSize(104);
    }

    @Test
    void fullIataLessSetMatchesCatalog() {
        AirportCatalog catalog = new AirportCatalog(new RunwayCatalog());
        List<String> withoutIata = catalog.all().stream()
                .filter(airport -> airport.iata().isEmpty())
                .map(airport -> airport.icao().value())
                .sorted()
                .toList();
        assertThat(withoutIata).containsExactly(
                "RJAK", "RJAN", "RJAZ", "RJCA", "RJCJ", "RJDA",
                "RJDK", "RJDM", "RJDO", "RJNG", "RJOE", "RJTF");
    }

    private static AirportCatalog.AirportRow row(String icao, double lat, double lon) {
        return new AirportCatalog.AirportRow(
                AirportIcao.of(icao), Optional.empty(), icao, new GeoPoint(lat, lon));
    }
}
