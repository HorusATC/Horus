package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;
import java.util.List;

public record SessionReportSnapshot(
        String scenarioName,
        Instant startedAtUtc,
        long simTimeSeconds,
        List<TrackSample> trackSamples,
        List<SessionEvent> events,
        long droppedTrackSamples,
        long droppedEvents) {

    public SessionReportSnapshot {
        trackSamples = List.copyOf(trackSamples);
        events = List.copyOf(events);
        if (simTimeSeconds < 0 || droppedTrackSamples < 0 || droppedEvents < 0) {
            throw new IllegalArgumentException("counts must be non-negative");
        }
    }

    public static SessionReportSnapshot empty() {
        return new SessionReportSnapshot(null, null, 0, List.of(), List.of(), 0, 0);
    }

    public boolean hasSession() {
        return startedAtUtc != null;
    }
}
