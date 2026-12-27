package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AircraftMaxRisk;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

public class SessionRecorder {

    private final AircraftRepository aircraftRepository;
    private final ConflictAlertService conflictAlertService;
    private final MsawDetector msawDetector;
    private final WeatherAlertDetector weatherAlertDetector;
    private final Clock clock;
    private final SessionLimits limits;

    private final ArrayDeque<TrackSample> trackSamples = new ArrayDeque<>();
    private final ArrayDeque<SessionEvent> events = new ArrayDeque<>();
    private final Map<ConflictPair, AlertLevel> previousConflictLevels = new HashMap<>();
    private final Map<String, Optional<MsawAlertType>> previousMsaw = new HashMap<>();
    private final Map<String, Optional<WeatherAlert>> previousWeather = new HashMap<>();

    private String scenarioName;
    private Instant startedAtUtc;
    private long simTimeSeconds;
    private long droppedTrackSamples;
    private long droppedEvents;
    private boolean sessionActive;

    public SessionRecorder(
            AircraftRepository aircraftRepository,
            ConflictAlertService conflictAlertService,
            MsawDetector msawDetector,
            WeatherAlertDetector weatherAlertDetector,
            Clock clock,
            SessionLimits limits) {
        this.aircraftRepository = aircraftRepository;
        this.conflictAlertService = conflictAlertService;
        this.msawDetector = msawDetector;
        this.weatherAlertDetector = weatherAlertDetector;
        this.clock = clock;
        this.limits = limits;
    }

    public synchronized void startSession(String scenarioName) {
        this.scenarioName = scenarioName;
        this.startedAtUtc = clock.instant();
        this.simTimeSeconds = 0;
        this.droppedTrackSamples = 0;
        this.droppedEvents = 0;
        this.sessionActive = true;
        trackSamples.clear();
        events.clear();
        previousConflictLevels.clear();
        previousMsaw.clear();
        previousWeather.clear();
    }

    /** Elapsed simulation seconds for the current session (same clock used by track/event recording). */
    public synchronized long currentSimTimeSeconds() {
        return simTimeSeconds;
    }

    /**
     * Current simulation UTC instant: {@code startedAtUtc + simTimeSeconds} while a session is active;
     * otherwise wall clock (tests / no session).
     */
    public synchronized Instant currentSimulationInstant() {
        if (sessionActive && startedAtUtc != null) {
            return startedAtUtc.plusMillis(Math.round(simTimeSeconds * 1000.0));
        }
        return Instant.now(clock);
    }

    public synchronized void recordTick() {
        if (!sessionActive) {
            return;
        }
        SimTime simTime = new SimTime(simTimeSeconds);
        Instant wallTime = clock.instant();
        List<Aircraft> allAircraft = aircraftRepository.findAll();
        Map<ConflictPair, RiskAssessment> conflicts = conflictAlertService.getAllConflictAlerts();

        // One detectAlert per aircraft per tick; shared by tracks.csv and MSAW events.
        Map<String, MsawAlert> msawByCallsign = new HashMap<>();
        Map<String, WeatherAlert> weatherByCallsign = new HashMap<>();
        for (Aircraft aircraft : allAircraft) {
            String callsign = aircraft.getCallsign().toString();
            msawByCallsign.put(callsign, msawDetector.detectAlert(aircraft));
            weatherByCallsign.put(callsign, weatherAlertDetector.detectAlert(aircraft));
        }

        for (Aircraft aircraft : allAircraft) {
            appendTrack(toSample(simTime, aircraft, conflicts, allAircraft, msawByCallsign));
        }
        recordConflictDiffs(simTime, wallTime, conflicts);
        recordMsawDiffs(simTime, wallTime, msawByCallsign);
        recordWeatherDiffs(simTime, wallTime, weatherByCallsign);
        simTimeSeconds++;
    }

    public synchronized void recordOperatorInput(
            HttpVerb method,
            String pathPattern,
            String path,
            Optional<String> callsign,
            int status,
            String body) {
        if (!sessionActive) {
            return;
        }
        String safeBody = body == null ? "" : body;
        boolean truncated = false;
        byte[] bytes = safeBody.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > limits.maxBodyBytes()) {
            safeBody = new String(bytes, 0, limits.maxBodyBytes(), StandardCharsets.UTF_8);
            truncated = true;
        }
        appendEvent(new OperatorInput(
                new SimTime(simTimeSeconds),
                clock.instant(),
                method,
                pathPattern == null ? "" : pathPattern,
                path == null ? "" : path,
                callsign == null ? Optional.empty() : callsign,
                status,
                safeBody,
                truncated));
    }

    public synchronized List<TrackSample> trackSamplesSnapshot() {
        return List.copyOf(trackSamples);
    }

    public synchronized List<SessionEvent> eventsSnapshot() {
        return List.copyOf(events);
    }

    public synchronized SessionSummary summary() {
        return new SessionSummary(
                sessionActive ? scenarioName : null,
                sessionActive ? startedAtUtc : null,
                simTimeSeconds,
                trackSamples.size(),
                events.size(),
                droppedTrackSamples,
                droppedEvents,
                limits);
    }

    public synchronized SessionReportSnapshot reportSnapshot() {
        if (!sessionActive) {
            return SessionReportSnapshot.empty();
        }
        return new SessionReportSnapshot(
                scenarioName,
                startedAtUtc,
                simTimeSeconds,
                List.copyOf(trackSamples),
                List.copyOf(events),
                droppedTrackSamples,
                droppedEvents);
    }

    private TrackSample toSample(
            SimTime simTime,
            Aircraft aircraft,
            Map<ConflictPair, RiskAssessment> conflicts,
            List<Aircraft> allAircraft,
            Map<String, MsawAlert> msawByCallsign) {
        String callsign = aircraft.getCallsign().toString();
        double risk = AircraftMaxRisk.forAircraft(callsign, conflicts, allAircraft);
        MsawAlert alert = msawByCallsign.get(callsign);
        Optional<MsawAlertType> msaw = alert == null ? Optional.empty() : Optional.of(alert.type());
        String squawk = null;
        if (aircraft instanceof AircraftBase base) {
            squawk = base.getSquawk();
        }
        return new TrackSample(
                simTime,
                callsign,
                aircraft.getAircraftPosition().latitude.toDouble(),
                aircraft.getAircraftPosition().longitude.toDouble(),
                aircraft.getAircraftPosition().altitude.toDouble(),
                aircraft.getAircraftVector().groundSpeed.toDouble(),
                aircraft.getAircraftVector().heading.toDouble(),
                aircraft.getAircraftVector().trackDeg,
                aircraft.getAircraftVector().verticalSpeed.toDouble(),
                squawk,
                risk,
                msaw);
    }

    private void recordConflictDiffs(SimTime simTime, Instant wallTime, Map<ConflictPair, RiskAssessment> conflicts) {
        Map<ConflictPair, AlertLevel> currentLevels = new HashMap<>();
        Map<ConflictPair, Boolean> currentViolations = new HashMap<>();
        for (Map.Entry<ConflictPair, RiskAssessment> entry : conflicts.entrySet()) {
            currentLevels.put(entry.getKey(), entry.getValue().getAlertLevel());
            currentViolations.put(entry.getKey(), entry.getValue().isCurrentSeparationViolation());
        }

        Set<ConflictPair> keys = new HashSet<>();
        keys.addAll(previousConflictLevels.keySet());
        keys.addAll(currentLevels.keySet());
        List<ConflictPair> ordered = new ArrayList<>(keys);
        ordered.sort((a, b) -> {
            int c = a.callsignA().compareTo(b.callsignA());
            return c != 0 ? c : a.callsignB().compareTo(b.callsignB());
        });

        for (ConflictPair pair : ordered) {
            AlertLevel from = previousConflictLevels.getOrDefault(pair, AlertLevel.SAFE);
            AlertLevel to = currentLevels.getOrDefault(pair, AlertLevel.SAFE);
            if (from == to) {
                continue;
            }
            boolean violation = currentViolations.getOrDefault(pair, Boolean.FALSE);
            appendEvent(new ConflictAlertChange(
                    simTime, wallTime, pair.callsignA(), pair.callsignB(), from, to, violation));
        }
        previousConflictLevels.clear();
        previousConflictLevels.putAll(currentLevels);
    }

    private void recordMsawDiffs(SimTime simTime, Instant wallTime, Map<String, MsawAlert> msawByCallsign) {
        Map<String, Optional<MsawAlertType>> current = new HashMap<>();
        for (Map.Entry<String, MsawAlert> entry : msawByCallsign.entrySet()) {
            MsawAlert alert = entry.getValue();
            current.put(entry.getKey(), alert == null ? Optional.empty() : Optional.of(alert.type()));
        }

        Set<String> keys = new HashSet<>();
        keys.addAll(previousMsaw.keySet());
        keys.addAll(current.keySet());
        List<String> ordered = new ArrayList<>(keys);
        ordered.sort(String::compareTo);

        for (String callsign : ordered) {
            Optional<MsawAlertType> from = previousMsaw.getOrDefault(callsign, Optional.empty());
            Optional<MsawAlertType> to = current.getOrDefault(callsign, Optional.empty());
            if (from.equals(to)) {
                continue;
            }
            appendEvent(new MsawAlertChange(simTime, wallTime, callsign, from, to));
        }
        previousMsaw.clear();
        previousMsaw.putAll(current);
    }

    private void recordWeatherDiffs(SimTime simTime, Instant wallTime, Map<String, WeatherAlert> weatherByCallsign) {
        Map<String, Optional<WeatherAlert>> current = new HashMap<>();
        for (Map.Entry<String, WeatherAlert> entry : weatherByCallsign.entrySet()) {
            WeatherAlert alert = entry.getValue();
            current.put(entry.getKey(), alert == null ? Optional.empty() : Optional.of(alert));
        }

        Set<String> keys = new HashSet<>();
        keys.addAll(previousWeather.keySet());
        keys.addAll(current.keySet());
        List<String> ordered = new ArrayList<>(keys);
        ordered.sort(String::compareTo);

        for (String callsign : ordered) {
            Optional<WeatherAlert> from = previousWeather.getOrDefault(callsign, Optional.empty());
            Optional<WeatherAlert> to = current.getOrDefault(callsign, Optional.empty());
            if (from.equals(to)) {
                continue;
            }
            appendEvent(new WeatherAlertChange(simTime, wallTime, callsign, from, to));
        }
        previousWeather.clear();
        previousWeather.putAll(current);
    }

    private void appendTrack(TrackSample sample) {
        while (trackSamples.size() >= limits.maxTrackSamples()) {
            trackSamples.removeFirst();
            droppedTrackSamples++;
        }
        trackSamples.addLast(sample);
    }

    private void appendEvent(SessionEvent event) {
        while (events.size() >= limits.maxEvents()) {
            events.removeFirst();
            droppedEvents++;
        }
        events.addLast(event);
    }
}
