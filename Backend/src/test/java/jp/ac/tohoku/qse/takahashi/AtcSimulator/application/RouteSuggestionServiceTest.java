package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.airport;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.route;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.rp;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.wp;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.RouteDataRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.RadioNavigationAid;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Route;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Waypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

@DisplayName("RouteSuggestionService")
class RouteSuggestionServiceTest {

    private RouteDataRepository repository;

    private static void stubAirports(RouteDataRepository repository, Airport... airports) {
        Map<AirportIcao, Airport> lookup = java.util.Arrays.stream(airports)
                .collect(java.util.stream.Collectors.toMap(Airport::icao, a -> a));
        when(repository.findAirportByIcao(any())).thenAnswer(invocation -> {
            AirportIcao icao = invocation.getArgument(0);
            if (icao == null) {
                return Optional.empty();
            }
            return Optional.ofNullable(lookup.get(icao));
        });
    }

    @BeforeEach
    void setUp() {
        repository = mock(RouteDataRepository.class);
    }

    @Nested
    @DisplayName("suggestRoute")
    class SuggestRouteTest {

        @Test
        @DisplayName("returns linear path A→B→C for simple chain graph")
        void returnsPathForLinearGraph() {
            Waypoint a = wp("A", 35.0, 139.0);
            Waypoint b = wp("B", 35.5, 139.5);
            Waypoint c = wp("C", 36.0, 139.0);

            when(repository.getWaypoints()).thenReturn(List.of(a, b, c));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of(
                    route("R1", rp("A", 35.0, 139.0), rp("B", 35.5, 139.5), rp("C", 36.0, 139.0))));
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST"));

            assertThat(result).containsExactly("A", "B", "C");
        }

        @Test
        @DisplayName("returns shortest path when multiple routes exist (diamond graph)")
        void returnsShortestPathForDiamondGraph() {
            Waypoint a = wp("A", 35.0, 139.0);
            Waypoint b = wp("B", 35.5, 139.2);
            Waypoint c = wp("C", 35.5, 138.8);
            Waypoint d = wp("D", 36.0, 139.0);

            when(repository.getWaypoints()).thenReturn(List.of(a, b, c, d));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of(
                    route("R1", rp("A", 35.0, 139.0), rp("B", 35.5, 139.2), rp("D", 36.0, 139.0)),
                    route("R2", rp("A", 35.0, 139.0), rp("C", 35.5, 138.8), rp("D", 36.0, 139.0))));
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST"));

            assertThat(result).startsWith("A").endsWith("D");
            assertThat(result).hasSize(3);
        }

        @Test
        @DisplayName("returns empty when origin and destination are same fix")
        void returnsSingleFixWhenSameAirport() {
            Waypoint a = wp("A", 35.0, 139.0);
            when(repository.getWaypoints()).thenReturn(List.of(a));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of());
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("SAME", 35.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("SAME"), AirportIcao.of("SAME"));

            assertThat(result).containsExactly("A");
        }

        @Test
        @DisplayName("returns empty when origin airport unknown")
        void returnsEmptyWhenOriginUnknown() {
            when(repository.getWaypoints()).thenReturn(List.of());
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of());
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("ZZZZ"), AirportIcao.of("DEST"));

            assertThat(result).isEmpty();
        }

        @Test
        @DisplayName("returns empty when params are null")
        void returnsEmptyWhenParamsInvalid() {
            when(repository.getWaypoints()).thenReturn(List.of());
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of());
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);

            assertThat(service.suggestRoute(null, AirportIcao.of("DEST"))).isEmpty();
            assertThat(service.suggestRoute(AirportIcao.of("ORIG"), null)).isEmpty();
        }

        @Test
        @DisplayName("builds graph from both atsLowerRoutes and rnavRoutes")
        void mergesAtsAndRnavRoutesIntoGraph() {
            Waypoint a = wp("A", 35.0, 139.0);
            Waypoint b = wp("B", 35.5, 139.0);
            Waypoint c = wp("C", 36.0, 139.0);

            when(repository.getWaypoints()).thenReturn(List.of(a, b, c));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of(
                    route("ATS1", rp("A", 35.0, 139.0), rp("B", 35.5, 139.0))));
            when(repository.getRnavRoutes()).thenReturn(List.of(
                    route("RNAV1", rp("B", 35.5, 139.0), rp("C", 36.0, 139.0))));
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST"));

            assertThat(result).containsExactly("A", "B", "C");
        }

        @Test
        @DisplayName("returns empty when nearest fix exceeds 500km threshold")
        void returnsEmptyWhenNearestFixTooFar() {
            Waypoint a = wp("A", 35.0, 139.0);
            when(repository.getWaypoints()).thenReturn(List.of(a));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of());
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("FARA", 20.0, 139.0), airport("NEAR", 35.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            assertThat(service.suggestRoute(AirportIcao.of("FARA"), AirportIcao.of("NEAR"))).isEmpty();
        }

        @Test
        @DisplayName("returns start and goal fixes as fallback when graph is disconnected")
        void returnsFallbackForDisconnectedGraph() {
            Waypoint a = wp("A", 35.0, 139.0);
            Waypoint b = wp("B", 35.5, 139.0);
            Waypoint c = wp("C", 36.0, 140.0);
            Waypoint d = wp("D", 36.5, 140.0);

            when(repository.getWaypoints()).thenReturn(List.of(a, b, c, d));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of(
                    route("R1", rp("A", 35.0, 139.0), rp("B", 35.5, 139.0)),
                    route("R2", rp("C", 36.0, 140.0), rp("D", 36.5, 140.0))));
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.5, 140.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            assertThat(service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST")))
                    .containsExactly("A", "D");
        }

        @Test
        @DisplayName("skips route points not in waypoints/radioNavAids, returns fallback when no path")
        void skipsOrphanRoutePoints() {
            Waypoint a = wp("A", 35.0, 139.0);
            Waypoint c = wp("C", 36.0, 139.0);

            when(repository.getWaypoints()).thenReturn(List.of(a, c));
            when(repository.getRadioNavigationAids()).thenReturn(List.<RadioNavigationAid>of());
            when(repository.getAtsLowerRoutes()).thenReturn(List.of(
                    route("R1", rp("A", 35.0, 139.0), rp("ORPHAN", 35.5, 139.0), rp("C", 36.0, 139.0))));
            when(repository.getRnavRoutes()).thenReturn(List.<Route>of());
            stubAirports(repository, airport("ORIG", 35.0, 139.0), airport("DEST", 36.0, 139.0));

            RouteSuggestionService service = new RouteSuggestionService(repository);
            List<String> result = service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST"));

            assertThat(result).containsExactly("A", "C");
        }
    }
}
