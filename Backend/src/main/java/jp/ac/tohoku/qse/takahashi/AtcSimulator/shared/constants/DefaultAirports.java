package jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

public final class DefaultAirports {

    public static final AirportIcao DEPARTURE = AirportIcao.of("RJTT");
    public static final AirportIcao ARRIVAL = AirportIcao.of("RJAA");

    private DefaultAirports() {
    }
}
