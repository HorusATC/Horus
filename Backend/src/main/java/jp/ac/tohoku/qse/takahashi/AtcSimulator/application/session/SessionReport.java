package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;
import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;

public record SessionReport(
        String scenarioName,
        Instant startedAtUtc,
        long simTimeSeconds,
        long distinctAircraftCount,
        long trackSampleCount,
        long eventCount,
        boolean truncated,
        long droppedTrackSamples,
        long droppedEvents,
        OperatorInputsReport operatorInputs,
        StcaReport stca,
        MsawReport msaw) {

    public SessionReport {
        if (operatorInputs == null || stca == null || msaw == null) {
            throw new IllegalArgumentException("operatorInputs, stca and msaw are required");
        }
    }

    public static SessionReport empty() {
        return new SessionReport(
                null,
                null,
                0,
                0,
                0,
                0,
                false,
                0,
                0,
                OperatorInputsReport.empty(),
                StcaReport.empty(),
                MsawReport.empty());
    }

    public record OperatorInputsReport(
            long total, long succeeded, long failed, List<PathPatternCount> byPathPattern) {
        public OperatorInputsReport {
            byPathPattern = List.copyOf(byPathPattern);
        }

        public static OperatorInputsReport empty() {
            return new OperatorInputsReport(0, 0, 0, List.of());
        }
    }

    public record PathPatternCount(String pathPattern, long count, long succeeded, long failed) {
        public PathPatternCount {
            if (pathPattern == null) {
                throw new IllegalArgumentException("pathPattern is required");
            }
        }
    }

    public record StcaReport(
            long episodeCount,
            long totalAlertSeconds,
            long whiteAlertSeconds,
            long redAlertSeconds,
            long separationViolationSeconds,
            List<StcaPairReport> pairs) {
        public StcaReport {
            pairs = List.copyOf(pairs);
        }

        public static StcaReport empty() {
            return new StcaReport(0, 0, 0, 0, 0, List.of());
        }
    }

    public record StcaPairReport(
            String callsignA,
            String callsignB,
            long episodeCount,
            long totalAlertSeconds,
            long whiteAlertSeconds,
            long redAlertSeconds,
            long separationViolationSeconds,
            AlertLevel maxAlertLevel,
            long firstSimTimeSeconds,
            long lastSimTimeSeconds,
            boolean activeAtEnd) {
        public StcaPairReport {
            if (callsignA == null || callsignB == null || maxAlertLevel == null) {
                throw new IllegalArgumentException("callsigns and maxAlertLevel are required");
            }
            if (maxAlertLevel == AlertLevel.SAFE) {
                throw new IllegalArgumentException("maxAlertLevel must be a conflict level");
            }
        }
    }

    public record MsawReport(
            long episodeCount,
            long totalAlertSeconds,
            long lowSeconds,
            long msaSeconds,
            List<MsawAircraftReport> aircraft) {
        public MsawReport {
            aircraft = List.copyOf(aircraft);
        }

        public static MsawReport empty() {
            return new MsawReport(0, 0, 0, 0, List.of());
        }
    }

    public record MsawAircraftReport(
            String callsign,
            long episodeCount,
            long totalAlertSeconds,
            long lowSeconds,
            long msaSeconds,
            long firstSimTimeSeconds,
            long lastSimTimeSeconds,
            boolean activeAtEnd) {
        public MsawAircraftReport {
            if (callsign == null) {
                throw new IllegalArgumentException("callsign is required");
            }
        }
    }
}
