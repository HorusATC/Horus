package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

public record SimTime(long seconds) {
    public SimTime {
        if (seconds < 0) {
            throw new IllegalArgumentException("simTime seconds must be >= 0");
        }
    }
}
