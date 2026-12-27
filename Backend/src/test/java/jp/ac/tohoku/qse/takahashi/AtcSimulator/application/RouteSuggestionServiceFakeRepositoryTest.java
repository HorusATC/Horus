package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.airport;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.route;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.rp;
import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.wp;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.RouteDataRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.RadioNavigationAid;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Route;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Waypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

@DisplayName("RouteSuggestionService with fake RouteDataRepository")
class RouteSuggestionServiceFakeRepositoryTest {

    @Test
    @DisplayName("builds service with fake repository and returns linear path")
    void suggestRoute_withFakeRepository_returnsLinearPath() {
        FakeRouteDataRepository fake = new FakeRouteDataRepository(
                List.of(wp("A", 35.0, 139.0), wp("B", 35.5, 139.5), wp("C", 36.0, 139.0)),
                List.of(),
                List.of(route("R1", rp("A", 35.0, 139.0), rp("B", 35.5, 139.5), rp("C", 36.0, 139.0))),
                List.of(),
                Map.of(
                        AirportIcao.of("ORIG"), airport("ORIG", 35.0, 139.0),
                        AirportIcao.of("DEST"), airport("DEST", 36.0, 139.0)));

        RouteSuggestionService service = new RouteSuggestionService(fake);
        List<String> result = service.suggestRoute(AirportIcao.of("ORIG"), AirportIcao.of("DEST"));

        assertThat(result).containsExactly("A", "B", "C");
    }

    private static final class FakeRouteDataRepository implements RouteDataRepository {

        private final List<Waypoint> waypoints;
        private final List<RadioNavigationAid> radioNavigationAids;
        private final List<Route> atsLowerRoutes;
        private final List<Route> rnavRoutes;
        private final Map<AirportIcao, Airport> airports;

        FakeRouteDataRepository(
                List<Waypoint> waypoints,
                List<RadioNavigationAid> radioNavigationAids,
                List<Route> atsLowerRoutes,
                List<Route> rnavRoutes,
                Map<AirportIcao, Airport> airports) {
            this.waypoints = List.copyOf(waypoints);
            this.radioNavigationAids = List.copyOf(radioNavigationAids);
            this.atsLowerRoutes = List.copyOf(atsLowerRoutes);
            this.rnavRoutes = List.copyOf(rnavRoutes);
            this.airports = Map.copyOf(new HashMap<>(airports));
        }

        @Override
        public List<Waypoint> getWaypoints() {
            return waypoints;
        }

        @Override
        public List<RadioNavigationAid> getRadioNavigationAids() {
            return radioNavigationAids;
        }

        @Override
        public List<Route> getAtsLowerRoutes() {
            return atsLowerRoutes;
        }

        @Override
        public List<Route> getRnavRoutes() {
            return rnavRoutes;
        }

        @Override
        public Optional<Airport> findAirportByIcao(AirportIcao icao) {
            return Optional.ofNullable(airports.get(icao));
        }
    }
}
