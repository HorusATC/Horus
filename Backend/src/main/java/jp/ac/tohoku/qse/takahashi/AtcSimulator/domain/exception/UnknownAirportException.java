package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception;

/** Airport path/seed input is well-formed but not an ATIS-capable catalog entry. */
public class UnknownAirportException extends IllegalArgumentException {

    private static final long serialVersionUID = 1L;

    private final String rawInput;

    public UnknownAirportException(String rawInput) {
        super("Unknown airport: " + rawInput);
        this.rawInput = rawInput;
    }

    public String rawInput() {
        return rawInput;
    }
}
