package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport;

import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;

public record AirportIata(String value) {

    private static final Pattern NORMALIZED = Pattern.compile("^[A-Z]{3}$");
    private static final Pattern RAW_LETTERS = Pattern.compile("^[A-Za-z]{3}$");

    public AirportIata {
        Objects.requireNonNull(value, "value");
        if (!NORMALIZED.matcher(value).matches()) {
            throw new IllegalArgumentException("Airport IATA must be exactly 3 uppercase letters: " + value);
        }
    }

    public static AirportIata of(String value) {
        return new AirportIata(value);
    }

    /** HTTP boundary only: strip, require ASCII letters, then uppercase. */
    public static Optional<AirportIata> parse(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String stripped = raw.strip();
        if (!RAW_LETTERS.matcher(stripped).matches()) {
            return Optional.empty();
        }
        return Optional.of(new AirportIata(stripped.toUpperCase(Locale.ROOT)));
    }

    @Override
    public String toString() {
        return value;
    }
}
