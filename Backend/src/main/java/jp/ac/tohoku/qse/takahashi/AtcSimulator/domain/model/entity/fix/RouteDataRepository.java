package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix;

import java.util.List;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport.Airport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.RadioNavigationAid;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Route;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.fix.util.Waypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

public interface RouteDataRepository {

    List<Waypoint> getWaypoints();

    List<RadioNavigationAid> getRadioNavigationAids();

    List<Route> getAtsLowerRoutes();

    List<Route> getRnavRoutes();

    Optional<Airport> findAirportByIcao(AirportIcao icao);
}
