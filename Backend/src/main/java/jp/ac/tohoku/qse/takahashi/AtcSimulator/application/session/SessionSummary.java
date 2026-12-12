package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;

public record SessionSummary(
        String scenarioName,
        Instant startedAtUtc,
        long simTimeSeconds,
        long trackSampleCount,
        long eventCount,
        long droppedTrackSamples,
        long droppedEvents,
        SessionLimits limits) {}
