package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.InvalidParameterException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

public final class AirportCodeParsing {

    private AirportCodeParsing() {
    }

    /** Blank → empty; four ASCII letters → typed; anything else → 400. */
    public static Optional<AirportIcao> requireIcaoOrEmpty(String raw, String parameterName) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        return AirportIcao.parse(raw)
                .or(() -> {
                    throw new InvalidParameterException(parameterName, raw, "must be a 4-letter ICAO code");
                });
    }

    /** Blank → empty; three ASCII letters → typed; anything else → 400. */
    public static Optional<AirportIata> requireIataOrEmpty(String raw, String parameterName) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        return AirportIata.parse(raw)
                .or(() -> {
                    throw new InvalidParameterException(parameterName, raw, "must be a 3-letter IATA code");
                });
    }
}
