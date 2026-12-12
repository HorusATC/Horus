package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;
import java.util.Optional;

public record OperatorInput(
        SimTime simTime,
        Instant wallTime,
        HttpVerb method,
        String pathPattern,
        String path,
        Optional<String> callsign,
        int status,
        String body,
        boolean bodyTruncated) implements SessionEvent {
    public OperatorInput {
        if (simTime == null || wallTime == null || method == null) {
            throw new IllegalArgumentException("simTime, wallTime and method are required");
        }
        if (pathPattern == null || path == null || body == null || callsign == null) {
            throw new IllegalArgumentException("pathPattern, path, body and callsign optional are required");
        }
    }
}
