package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import java.time.Duration;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ScheduledFuture;

import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Component;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.aggregate.airspace.AirspaceManagement;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.ScenarioWeatherStore;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;

@Component
public class SimulationTickScheduler {

    private final AirspaceManagement airspaceManagement;
    private final SimulationTiming simulationTiming;
    private final SimulationState simulationState;
    private final ThreadPoolTaskScheduler taskScheduler;
    private final SessionRecorder sessionRecorder;
    private final ScenarioSpawnScheduler scenarioSpawnScheduler;
    private final AutoSpawnScheduler autoSpawnScheduler;
    private final AircraftRepository aircraftRepository;
    private final ScenarioWeatherStore scenarioWeatherStore;
    private volatile ScheduledFuture<?> currentFuture;

    public SimulationTickScheduler(
            AirspaceManagement airspaceManagement,
            SimulationTiming simulationTiming,
            SimulationState simulationState,
            ThreadPoolTaskScheduler simulationTaskScheduler,
            SessionRecorder sessionRecorder,
            ScenarioSpawnScheduler scenarioSpawnScheduler,
            AutoSpawnScheduler autoSpawnScheduler,
            AircraftRepository aircraftRepository,
            ScenarioWeatherStore scenarioWeatherStore) {
        this.airspaceManagement = airspaceManagement;
        this.simulationTiming = simulationTiming;
        this.simulationState = simulationState;
        this.taskScheduler = simulationTaskScheduler;
        this.sessionRecorder = sessionRecorder;
        this.scenarioSpawnScheduler = scenarioSpawnScheduler;
        this.autoSpawnScheduler = autoSpawnScheduler;
        this.aircraftRepository = aircraftRepository;
        this.scenarioWeatherStore = scenarioWeatherStore;
    }

    @PostConstruct
    public void start() {
        reschedule();
    }

    @PreDestroy
    public void shutdown() {
        synchronized (this) {
            cancelCurrent();
        }
    }

    public synchronized void reschedule() {
        cancelCurrent();
        long periodMs = simulationTiming.getTickIntervalWallMs();
        currentFuture = taskScheduler.scheduleAtFixedRate(this::tick, Duration.ofMillis(periodMs));
    }

    private void cancelCurrent() {
        ScheduledFuture<?> f = currentFuture;
        if (f != null) {
            f.cancel(false);
            currentFuture = null;
        }
    }

    public void tick() {
        if (!simulationState.isRunning()) {
            return;
        }
        // Read isRunning + sim clock inside the scheduler lock so a tick blocked during reload
        // cannot release the new queue with a stale pre-reset sim time.
        scenarioSpawnScheduler.releaseDueSpawns(
                simulationState::isRunning, sessionRecorder::currentSimTimeSeconds);
        autoSpawnScheduler.releaseDue(
                simulationState::isRunning,
                sessionRecorder::currentSimTimeSeconds,
                () -> aircraftRepository.findAll().size(),
                this::reservedCallsigns);
        double simDeltaSeconds = simulationTiming.getSimDeltaSeconds();
        airspaceManagement.nextStep(simDeltaSeconds);
        scenarioWeatherStore.advance(simDeltaSeconds);
        sessionRecorder.recordTick();
    }

    private Set<String> reservedCallsigns() {
        Set<String> reserved = new HashSet<>();
        for (Aircraft aircraft : aircraftRepository.findAll()) {
            reserved.add(aircraft.getCallsign().toString());
        }
        for (ScenarioSpawnScheduler.PendingSpawn pending : scenarioSpawnScheduler.snapshot()) {
            reserved.add(pending.callsign());
        }
        return reserved;
    }
}
