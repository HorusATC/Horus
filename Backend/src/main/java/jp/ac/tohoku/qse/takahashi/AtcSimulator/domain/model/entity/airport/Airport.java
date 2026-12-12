package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.GeoPoint;

public record Airport(
        AirportIcao icao,
        Optional<AirportIata> iata,
        String name,
        GeoPoint arp,
        List<RunwayDefinition> runways) {

    /** Bounding box of Japan's extreme points (GSI), padded slightly for ARP validation. */
    static final double MIN_LATITUDE = 20.0;
    static final double MAX_LATITUDE = 46.0;
    static final double MIN_LONGITUDE = 122.0;
    static final double MAX_LONGITUDE = 154.5;

    public Airport {
        Objects.requireNonNull(icao, "icao");
        Objects.requireNonNull(iata, "iata");
        Objects.requireNonNull(name, "name");
        Objects.requireNonNull(arp, "arp");
        Objects.requireNonNull(runways, "runways");
        if (name.isBlank()) {
            throw new IllegalArgumentException("airport name must be non-blank: " + icao);
        }
        if (arp.latitude() < MIN_LATITUDE
                || arp.latitude() > MAX_LATITUDE
                || arp.longitude() < MIN_LONGITUDE
                || arp.longitude() > MAX_LONGITUDE) {
            throw new IllegalArgumentException(
                    "ARP outside Japan bounding box for " + icao + ": " + arp.latitude() + "," + arp.longitude());
        }
        List<RunwayDefinition> copy = List.copyOf(runways);
        for (RunwayDefinition runway : copy) {
            if (!icao.equals(runway.airportIcao())) {
                throw new IllegalArgumentException(
                        "runway ICAO " + runway.airportIcao() + " does not match airport " + icao);
            }
        }
        runways = copy;
    }
}
