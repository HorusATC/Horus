package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AirportCatalog;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AtsRouteFixPositionRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.RunwayCatalog;

@DisplayName("RouteSuggestionService (classpath fix data)")
class RouteSuggestionServiceClasspathDataTest {

    private static void assertAStarOk(String origin, String destination) {
        AtsRouteFixPositionRepository repository = new AtsRouteFixPositionRepository();
        AirportCatalog airportCatalog = new AirportCatalog(new RunwayCatalog());
        RouteSuggestionService service = new RouteSuggestionService(repository, airportCatalog);
        RouteSuggestionService.SuggestResult result = service.suggestRouteWithReason(
                AirportIcao.of(origin), AirportIcao.of(destination));
        assertThat(result.waypoints()).as("%s–%s waypoint count", origin, destination).hasSizeGreaterThan(2);
        assertThat(result.reason()).as("%s–%s reason", origin, destination).isEqualTo(RouteSuggestionService.REASON_OK_ASTAR);
    }

    @Test
    @DisplayName("RJSM–RJFK: Kyushu–Honshu template leg uses TESAB bridge")
    void rjsmToRjfk_isConnectedInGraph() {
        assertAStarOk("RJSM", "RJFK");
    }

    @Test
    @DisplayName("RJBB–RJAA: Kansai–Narita (PHLOX vic. bridge)")
    void rjbbToRjaa_isConnectedInGraph() {
        assertAStarOk("RJBB", "RJAA");
    }

    @Test
    @DisplayName("RJOO–RJTT: Itami–Haneda (KAMAT vic. bridge)")
    void rjooToRjtt_isConnectedInGraph() {
        assertAStarOk("RJOO", "RJTT");
    }

    @Test
    @DisplayName("GET /ats/airports includes the published name and IATA code")
    void airportsApiIncludesNameAndIata() {
        Map<String, Object> haneda = new AirportCatalog(new RunwayCatalog()).toApiMaps().stream()
                .filter(row -> "RJTT".equals(row.get("icaoCode")))
                .findFirst()
                .orElseThrow();
        assertThat(haneda).containsEntry("name", "Tokyo International Airport");
        assertThat(haneda).containsEntry("iataCode", "HND");
    }
}
