package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport;

import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.regex.Pattern;

public record AirportIcao(String value) implements Comparable<AirportIcao> {

    private static final Pattern NORMALIZED = Pattern.compile("^[A-Z]{4}$");
    private static final Pattern RAW_LETTERS = Pattern.compile("^[A-Za-z]{4}$");

    public AirportIcao {
        Objects.requireNonNull(value, "value");
        if (!NORMALIZED.matcher(value).matches()) {
            throw new IllegalArgumentException("Airport ICAO must be exactly 4 uppercase letters: " + value);
        }
    }

    public static AirportIcao of(String value) {
        return new AirportIcao(value);
    }

    /** HTTP boundary only: strip, require ASCII letters, then uppercase. */
    public static Optional<AirportIcao> parse(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String stripped = raw.strip();
        if (!RAW_LETTERS.matcher(stripped).matches()) {
            return Optional.empty();
        }
        return Optional.of(new AirportIcao(stripped.toUpperCase(Locale.ROOT)));
    }

    @Override
    public int compareTo(AirportIcao other) {
        return value.compareTo(other.value);
    }

    @Override
    public String toString() {
        return value;
    }
}
