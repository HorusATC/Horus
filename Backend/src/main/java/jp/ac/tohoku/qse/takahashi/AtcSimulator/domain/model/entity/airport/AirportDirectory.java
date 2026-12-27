package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport;

import java.util.List;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

public interface AirportDirectory {

    Optional<Airport> find(AirportIcao icao);

    List<Airport> all();
}
