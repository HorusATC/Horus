package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.MsawAircraftReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.MsawReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.OperatorInputsReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.PathPatternCount;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.StcaPairReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.StcaReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.WeatherAircraftReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.WeatherReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

public final class SessionReportCalculator {

    private SessionReportCalculator() {}

    public static SessionReport calculate(SessionReportSnapshot snapshot) {
        if (snapshot == null || !snapshot.hasSession()) {
            return SessionReport.empty();
        }
        boolean truncated = snapshot.droppedTrackSamples() > 0 || snapshot.droppedEvents() > 0;
        long distinctAircraft = snapshot.trackSamples().stream()
                .map(TrackSample::callsign)
                .distinct()
                .count();
        OperatorInputsReport operatorInputs = operatorInputs(snapshot.events());
        StcaAccumulation stcaAcc = stca(snapshot.events(), snapshot.simTimeSeconds());
        MsawAccumulation msawAcc = msaw(snapshot.events(), snapshot.simTimeSeconds());
        WeatherReport weatherReport = weather(snapshot.events(), snapshot.simTimeSeconds());
        SessionReport.ScoringReport scoring = SessionScoringCalculator.score(
                new SessionScoringCalculator.EpisodeAttribution(
                        stcaAcc.whiteEpisodeCount(),
                        stcaAcc.redEpisodeCount(),
                        stcaAcc.report().separationViolationSeconds(),
                        msawAcc.msaEpisodeCount(),
                        msawAcc.lowEpisodeCount()),
                truncated);
        return new SessionReport(
                snapshot.scenarioName(),
                snapshot.startedAtUtc(),
                snapshot.simTimeSeconds(),
                distinctAircraft,
                snapshot.trackSamples().size(),
                snapshot.events().size(),
                truncated,
                snapshot.droppedTrackSamples(),
                snapshot.droppedEvents(),
                operatorInputs,
                stcaAcc.report(),
                msawAcc.report(),
                weatherReport,
                scoring);
    }

    private static OperatorInputsReport operatorInputs(List<SessionEvent> events) {
        long total = 0;
        long succeeded = 0;
        long failed = 0;
        Map<String, long[]> byPattern = new TreeMap<>();
        for (SessionEvent event : events) {
            if (!(event instanceof OperatorInput input)) {
                continue;
            }
            total++;
            boolean ok = input.status() >= 200 && input.status() < 300;
            if (ok) {
                succeeded++;
            } else {
                failed++;
            }
            long[] counts = byPattern.computeIfAbsent(input.pathPattern(), k -> new long[3]);
            counts[0]++;
            if (ok) {
                counts[1]++;
            } else {
                counts[2]++;
            }
        }
        List<PathPatternCount> rows = new ArrayList<>(byPattern.size());
        for (Map.Entry<String, long[]> entry : byPattern.entrySet()) {
            long[] c = entry.getValue();
            rows.add(new PathPatternCount(entry.getKey(), c[0], c[1], c[2]));
        }
        return new OperatorInputsReport(total, succeeded, failed, rows);
    }

    private static StcaAccumulation stca(List<SessionEvent> events, long simTimeSeconds) {
        Map<PairKey, List<ConflictAlertChange>> byPair = new HashMap<>();
        for (SessionEvent event : events) {
            if (event instanceof ConflictAlertChange change) {
                byPair.computeIfAbsent(new PairKey(change.callsignA(), change.callsignB()), k -> new ArrayList<>())
                        .add(change);
            }
        }
        List<StcaPairReport> pairs = new ArrayList<>();
        long episodeCount = 0;
        long totalAlertSeconds = 0;
        long whiteAlertSeconds = 0;
        long redAlertSeconds = 0;
        long separationViolationSeconds = 0;
        long whiteEpisodeCount = 0;
        long redEpisodeCount = 0;
        List<PairKey> keys = new ArrayList<>(byPair.keySet());
        keys.sort(Comparator.comparing(PairKey::a).thenComparing(PairKey::b));
        for (PairKey key : keys) {
            StcaPairAccumulator acc = accumulateStca(byPair.get(key), simTimeSeconds);
            if (acc.episodeCount == 0) {
                continue;
            }
            pairs.add(new StcaPairReport(
                    key.a(),
                    key.b(),
                    acc.episodeCount,
                    acc.totalAlertSeconds,
                    acc.whiteAlertSeconds,
                    acc.redAlertSeconds,
                    acc.separationViolationSeconds,
                    acc.maxAlertLevel,
                    acc.firstSimTimeSeconds,
                    acc.lastSimTimeSeconds,
                    acc.activeAtEnd));
            episodeCount += acc.episodeCount;
            totalAlertSeconds += acc.totalAlertSeconds;
            whiteAlertSeconds += acc.whiteAlertSeconds;
            redAlertSeconds += acc.redAlertSeconds;
            separationViolationSeconds += acc.separationViolationSeconds;
            whiteEpisodeCount += acc.whiteEpisodeCount;
            redEpisodeCount += acc.redEpisodeCount;
        }
        return new StcaAccumulation(
                new StcaReport(
                        episodeCount,
                        totalAlertSeconds,
                        whiteAlertSeconds,
                        redAlertSeconds,
                        separationViolationSeconds,
                        pairs),
                whiteEpisodeCount,
                redEpisodeCount);
    }

    private static StcaPairAccumulator accumulateStca(List<ConflictAlertChange> changes, long simTimeSeconds) {
        changes.sort(Comparator.comparingLong(c -> c.simTime().seconds()));
        StcaPairAccumulator acc = new StcaPairAccumulator();
        AlertLevel openLevel = AlertLevel.SAFE;
        long openStart = -1;
        boolean openViolation = false;
        boolean episodeOpen = false;

        for (ConflictAlertChange change : changes) {
            long t = change.simTime().seconds();
            if (!episodeOpen) {
                if (change.from() != AlertLevel.SAFE) {
                    // Dropped-start lower bound: incomplete ring buffer left a non-SAFE from.
                    if (change.to() == AlertLevel.SAFE) {
                        continue;
                    }
                    openLevel = change.to();
                    openStart = t;
                    openViolation = change.currentSeparationViolation();
                    episodeOpen = true;
                    acc.noteStart(t, openLevel);
                    continue;
                }
                if (change.to() == AlertLevel.SAFE) {
                    continue;
                }
                openLevel = change.to();
                openStart = t;
                openViolation = change.currentSeparationViolation();
                episodeOpen = true;
                acc.noteStart(t, openLevel);
                continue;
            }

            acc.addInterval(openLevel, openStart, t, openViolation);
            if (change.to() == AlertLevel.SAFE) {
                acc.closeEpisode(t);
                openLevel = AlertLevel.SAFE;
                openStart = -1;
                openViolation = false;
                episodeOpen = false;
            } else {
                openLevel = change.to();
                openStart = t;
                openViolation = change.currentSeparationViolation();
                acc.noteLevel(openLevel);
            }
        }

        if (episodeOpen) {
            long end = simTimeSeconds;
            long duration = Math.max(0, end - openStart);
            acc.addInterval(openLevel, openStart, openStart + duration, openViolation);
            long last = end <= openStart ? openStart : end - 1;
            acc.closeOpenAtEnd(last);
        }
        return acc;
    }

    private static MsawAccumulation msaw(List<SessionEvent> events, long simTimeSeconds) {
        Map<String, List<MsawAlertChange>> byCallsign = new HashMap<>();
        for (SessionEvent event : events) {
            if (event instanceof MsawAlertChange change) {
                byCallsign.computeIfAbsent(change.callsign(), k -> new ArrayList<>()).add(change);
            }
        }
        List<MsawAircraftReport> aircraft = new ArrayList<>();
        long episodeCount = 0;
        long totalAlertSeconds = 0;
        long lowSeconds = 0;
        long msaSeconds = 0;
        long msaEpisodeCount = 0;
        long lowEpisodeCount = 0;
        List<String> keys = new ArrayList<>(byCallsign.keySet());
        keys.sort(String::compareTo);
        for (String callsign : keys) {
            MsawAircraftAccumulator acc = accumulateMsaw(byCallsign.get(callsign), simTimeSeconds);
            if (acc.episodeCount == 0) {
                continue;
            }
            aircraft.add(new MsawAircraftReport(
                    callsign,
                    acc.episodeCount,
                    acc.totalAlertSeconds,
                    acc.lowSeconds,
                    acc.msaSeconds,
                    acc.firstSimTimeSeconds,
                    acc.lastSimTimeSeconds,
                    acc.activeAtEnd));
            episodeCount += acc.episodeCount;
            totalAlertSeconds += acc.totalAlertSeconds;
            lowSeconds += acc.lowSeconds;
            msaSeconds += acc.msaSeconds;
            msaEpisodeCount += acc.msaEpisodeCount;
            lowEpisodeCount += acc.lowEpisodeCount;
        }
        return new MsawAccumulation(
                new MsawReport(episodeCount, totalAlertSeconds, lowSeconds, msaSeconds, aircraft),
                msaEpisodeCount,
                lowEpisodeCount);
    }

    private static MsawAircraftAccumulator accumulateMsaw(List<MsawAlertChange> changes, long simTimeSeconds) {
        changes.sort(Comparator.comparingLong(c -> c.simTime().seconds()));
        MsawAircraftAccumulator acc = new MsawAircraftAccumulator();
        Optional<MsawAlertType> openType = Optional.empty();
        long openStart = -1;
        boolean episodeOpen = false;

        for (MsawAlertChange change : changes) {
            long t = change.simTime().seconds();
            if (!episodeOpen) {
                if (change.from().isPresent()) {
                    if (change.to().isEmpty()) {
                        continue;
                    }
                    openType = change.to();
                    openStart = t;
                    episodeOpen = true;
                    acc.noteStart(t, openType.orElseThrow());
                    continue;
                }
                if (change.to().isEmpty()) {
                    continue;
                }
                openType = change.to();
                openStart = t;
                episodeOpen = true;
                acc.noteStart(t, openType.orElseThrow());
                continue;
            }

            acc.addInterval(openType.orElseThrow(), openStart, t);
            if (change.to().isEmpty()) {
                acc.closeEpisode(t);
                openType = Optional.empty();
                openStart = -1;
                episodeOpen = false;
            } else {
                openType = change.to();
                openStart = t;
                acc.noteType(openType.orElseThrow());
            }
        }

        if (episodeOpen) {
            long end = simTimeSeconds;
            long duration = Math.max(0, end - openStart);
            acc.addInterval(openType.orElseThrow(), openStart, openStart + duration);
            long last = end <= openStart ? openStart : end - 1;
            acc.closeOpenAtEnd(last);
        }
        return acc;
    }

    private static WeatherReport weather(List<SessionEvent> events, long simTimeSeconds) {
        Map<String, List<WeatherAlertChange>> byCallsign = new HashMap<>();
        for (SessionEvent event : events) {
            if (event instanceof WeatherAlertChange change) {
                byCallsign.computeIfAbsent(change.callsign(), k -> new ArrayList<>()).add(change);
            }
        }
        List<WeatherAircraftReport> aircraft = new ArrayList<>();
        long episodeCount = 0;
        long insideEpisodeCount = 0;
        long predictedOnlyEpisodeCount = 0;
        long totalAlertSeconds = 0;
        long insideSeconds = 0;
        long predictedSeconds = 0;
        WeatherCellIntensity peakIntensity = null;
        List<String> keys = new ArrayList<>(byCallsign.keySet());
        keys.sort(String::compareTo);
        for (String callsign : keys) {
            WeatherAircraftAccumulator acc = accumulateWeather(byCallsign.get(callsign), simTimeSeconds);
            if (acc.episodeCount == 0) {
                continue;
            }
            aircraft.add(new WeatherAircraftReport(
                    callsign,
                    acc.episodeCount,
                    acc.insideEpisodeCount,
                    acc.predictedOnlyEpisodeCount,
                    acc.totalAlertSeconds,
                    acc.insideSeconds,
                    acc.predictedSeconds,
                    acc.peakIntensity,
                    acc.firstSimTimeSeconds,
                    acc.lastSimTimeSeconds,
                    acc.activeAtEnd));
            episodeCount += acc.episodeCount;
            insideEpisodeCount += acc.insideEpisodeCount;
            predictedOnlyEpisodeCount += acc.predictedOnlyEpisodeCount;
            totalAlertSeconds += acc.totalAlertSeconds;
            insideSeconds += acc.insideSeconds;
            predictedSeconds += acc.predictedSeconds;
            if (peakIntensity == null || isHigherWeatherIntensity(acc.peakIntensity, peakIntensity)) {
                peakIntensity = acc.peakIntensity;
            }
        }
        return new WeatherReport(
                episodeCount,
                insideEpisodeCount,
                predictedOnlyEpisodeCount,
                totalAlertSeconds,
                insideSeconds,
                predictedSeconds,
                peakIntensity,
                aircraft);
    }

    private static WeatherAircraftAccumulator accumulateWeather(
            List<WeatherAlertChange> changes, long simTimeSeconds) {
        changes.sort(Comparator.comparingLong(c -> c.simTime().seconds()));
        WeatherAircraftAccumulator acc = new WeatherAircraftAccumulator();
        Optional<WeatherAlert> openAlert = Optional.empty();
        long openStart = -1;
        boolean episodeOpen = false;

        for (WeatherAlertChange change : changes) {
            long t = change.simTime().seconds();
            if (!episodeOpen) {
                if (change.from().isPresent()) {
                    if (change.to().isEmpty()) {
                        continue;
                    }
                    openAlert = change.to();
                    openStart = t;
                    episodeOpen = true;
                    acc.noteStart(t, openAlert.orElseThrow());
                    continue;
                }
                if (change.to().isEmpty()) {
                    continue;
                }
                openAlert = change.to();
                openStart = t;
                episodeOpen = true;
                acc.noteStart(t, openAlert.orElseThrow());
                continue;
            }

            acc.addInterval(openAlert.orElseThrow(), openStart, t);
            if (change.to().isEmpty()) {
                acc.closeEpisode(t);
                openAlert = Optional.empty();
                openStart = -1;
                episodeOpen = false;
            } else {
                openAlert = change.to();
                openStart = t;
                acc.noteAlert(openAlert.orElseThrow());
            }
        }

        if (episodeOpen) {
            long end = simTimeSeconds;
            long duration = Math.max(0, end - openStart);
            acc.addInterval(openAlert.orElseThrow(), openStart, openStart + duration);
            long last = end <= openStart ? openStart : end - 1;
            acc.closeOpenAtEnd(last);
        }
        return acc;
    }

    private static boolean isHigherWeatherIntensity(
            WeatherCellIntensity candidate, WeatherCellIntensity current) {
        return weatherIntensityRank(candidate) > weatherIntensityRank(current);
    }

    private static int weatherIntensityRank(WeatherCellIntensity intensity) {
        return switch (intensity) {
            case LIGHT -> 0;
            case MODERATE -> 1;
            case HEAVY -> 2;
            case EXTREME -> 3;
        };
    }

    private record PairKey(String a, String b) {}

    private record StcaAccumulation(StcaReport report, long whiteEpisodeCount, long redEpisodeCount) {}

    private record MsawAccumulation(MsawReport report, long msaEpisodeCount, long lowEpisodeCount) {}

    private static final class StcaPairAccumulator {
        long episodeCount;
        long whiteEpisodeCount;
        long redEpisodeCount;
        long totalAlertSeconds;
        long whiteAlertSeconds;
        long redAlertSeconds;
        long separationViolationSeconds;
        AlertLevel maxAlertLevel;
        AlertLevel episodePeak;
        long firstSimTimeSeconds = -1;
        long lastSimTimeSeconds = -1;
        boolean activeAtEnd;

        void noteStart(long t, AlertLevel level) {
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = t;
            }
            noteLevel(level);
        }

        void noteLevel(AlertLevel level) {
            if (level == AlertLevel.SAFE) {
                return;
            }
            if (maxAlertLevel == null || level.isHigherThan(maxAlertLevel)) {
                maxAlertLevel = level;
            }
            if (episodePeak == null || level.isHigherThan(episodePeak)) {
                episodePeak = level;
            }
        }

        void addInterval(AlertLevel level, long start, long end, boolean violation) {
            long seconds = Math.max(0, end - start);
            if (seconds == 0) {
                return;
            }
            totalAlertSeconds += seconds;
            if (level == AlertLevel.WHITE_CONFLICT) {
                whiteAlertSeconds += seconds;
            } else if (level == AlertLevel.RED_CONFLICT) {
                redAlertSeconds += seconds;
            }
            if (violation) {
                separationViolationSeconds += seconds;
            }
        }

        void closeEpisode(long clearSimTime) {
            attributeEpisodePeak();
            episodeCount++;
            lastSimTimeSeconds = Math.max(firstSimTimeSeconds, clearSimTime - 1);
            activeAtEnd = false;
        }

        void closeOpenAtEnd(long last) {
            attributeEpisodePeak();
            episodeCount++;
            lastSimTimeSeconds = last;
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = last;
            }
            activeAtEnd = true;
        }

        private void attributeEpisodePeak() {
            if (episodePeak == AlertLevel.RED_CONFLICT) {
                redEpisodeCount++;
            } else if (episodePeak == AlertLevel.WHITE_CONFLICT) {
                whiteEpisodeCount++;
            }
            episodePeak = null;
        }
    }

    private static final class MsawAircraftAccumulator {
        long episodeCount;
        long msaEpisodeCount;
        long lowEpisodeCount;
        long totalAlertSeconds;
        long lowSeconds;
        long msaSeconds;
        MsawAlertType episodePeak;
        long firstSimTimeSeconds = -1;
        long lastSimTimeSeconds = -1;
        boolean activeAtEnd;

        void noteStart(long t, MsawAlertType type) {
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = t;
            }
            noteType(type);
        }

        void noteType(MsawAlertType type) {
            if (type == null) {
                return;
            }
            if (episodePeak == null || isHigherMsaw(type, episodePeak)) {
                episodePeak = type;
            }
        }

        void addInterval(MsawAlertType type, long start, long end) {
            long seconds = Math.max(0, end - start);
            if (seconds == 0) {
                return;
            }
            totalAlertSeconds += seconds;
            if (type == MsawAlertType.LOW) {
                lowSeconds += seconds;
            } else if (type == MsawAlertType.MSA) {
                msaSeconds += seconds;
            }
        }

        void closeEpisode(long clearSimTime) {
            attributeEpisodePeak();
            episodeCount++;
            lastSimTimeSeconds = Math.max(firstSimTimeSeconds, clearSimTime - 1);
            activeAtEnd = false;
        }

        void closeOpenAtEnd(long last) {
            attributeEpisodePeak();
            episodeCount++;
            lastSimTimeSeconds = last;
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = last;
            }
            activeAtEnd = true;
        }

        private void attributeEpisodePeak() {
            if (episodePeak == MsawAlertType.LOW) {
                lowEpisodeCount++;
            } else if (episodePeak == MsawAlertType.MSA) {
                msaEpisodeCount++;
            }
            episodePeak = null;
        }

        private static boolean isHigherMsaw(MsawAlertType candidate, MsawAlertType current) {
            return candidate == MsawAlertType.LOW && current == MsawAlertType.MSA;
        }
    }

    private static final class WeatherAircraftAccumulator {
        long episodeCount;
        long insideEpisodeCount;
        long predictedOnlyEpisodeCount;
        long totalAlertSeconds;
        long insideSeconds;
        long predictedSeconds;
        WeatherCellIntensity peakIntensity;
        boolean episodeHadInside;
        long firstSimTimeSeconds = -1;
        long lastSimTimeSeconds = -1;
        boolean activeAtEnd;

        void noteStart(long t, WeatherAlert alert) {
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = t;
            }
            noteAlert(alert);
        }

        void noteAlert(WeatherAlert alert) {
            if (alert == null) {
                return;
            }
            if (alert.trigger() == WeatherAlertTrigger.INSIDE) {
                episodeHadInside = true;
            }
            WeatherCellIntensity intensity = alert.intensity();
            if (peakIntensity == null || isHigherWeatherIntensity(intensity, peakIntensity)) {
                peakIntensity = intensity;
            }
        }

        void addInterval(WeatherAlert alert, long start, long end) {
            long seconds = Math.max(0, end - start);
            if (seconds == 0) {
                return;
            }
            totalAlertSeconds += seconds;
            if (alert.trigger() == WeatherAlertTrigger.INSIDE) {
                insideSeconds += seconds;
            } else if (alert.trigger() == WeatherAlertTrigger.PREDICTED) {
                predictedSeconds += seconds;
            }
        }

        void closeEpisode(long clearSimTime) {
            attributeEpisode();
            episodeCount++;
            lastSimTimeSeconds = Math.max(firstSimTimeSeconds, clearSimTime - 1);
            activeAtEnd = false;
        }

        void closeOpenAtEnd(long last) {
            attributeEpisode();
            episodeCount++;
            lastSimTimeSeconds = last;
            if (firstSimTimeSeconds < 0) {
                firstSimTimeSeconds = last;
            }
            activeAtEnd = true;
        }

        private void attributeEpisode() {
            if (episodeHadInside) {
                insideEpisodeCount++;
            } else {
                predictedOnlyEpisodeCount++;
            }
            episodeHadInside = false;
        }
    }
}
