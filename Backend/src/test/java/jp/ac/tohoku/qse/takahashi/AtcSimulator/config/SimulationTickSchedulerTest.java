package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.function.IntSupplier;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.aggregate.airspace.AirspaceManagement;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;

class SimulationTickSchedulerTest {

    private AirspaceManagement airspaceManagement;
    private SimulationTiming simulationTiming;
    private SessionRecorder sessionRecorder;
    private ScenarioSpawnScheduler scenarioSpawnScheduler;
    private AutoSpawnScheduler autoSpawnScheduler;
    private AircraftRepository aircraftRepository;
    private SimulationTickScheduler scheduler;

    @BeforeEach
    void setUp() {
        airspaceManagement = mock(AirspaceManagement.class);
        simulationTiming = mock(SimulationTiming.class);
        when(simulationTiming.getSimDeltaSeconds()).thenReturn(1.0);
        when(simulationTiming.getTickIntervalWallMs()).thenReturn(1000);
        sessionRecorder = mock(SessionRecorder.class);
        when(sessionRecorder.currentSimTimeSeconds()).thenReturn(7L);
        scenarioSpawnScheduler = mock(ScenarioSpawnScheduler.class);
        autoSpawnScheduler = mock(AutoSpawnScheduler.class);
        aircraftRepository = mock(AircraftRepository.class);
        when(aircraftRepository.findAll()).thenReturn(List.of());
        when(scenarioSpawnScheduler.snapshot()).thenReturn(List.of());
        ThreadPoolTaskScheduler taskScheduler = new ThreadPoolTaskScheduler();
        taskScheduler.initialize();
        scheduler = new SimulationTickScheduler(
                airspaceManagement,
                simulationTiming,
                taskScheduler,
                sessionRecorder,
                scenarioSpawnScheduler,
                autoSpawnScheduler,
                aircraftRepository);
        GlobalVariables.isSimulationRunning = false;
    }

    @AfterEach
    void tearDown() {
        GlobalVariables.isSimulationRunning = false;
        scheduler.shutdown();
    }

    @Test
    void stoppedTickDoesNotAdvanceOrRecord() {
        GlobalVariables.isSimulationRunning = false;
        scheduler.tick();
        verify(scenarioSpawnScheduler, never()).releaseDueSpawns(any(BooleanSupplier.class), any(LongSupplier.class));
        verify(autoSpawnScheduler, never())
                .releaseDue(any(BooleanSupplier.class), any(LongSupplier.class), any(IntSupplier.class), any(Supplier.class));
        verify(airspaceManagement, never()).nextStep(org.mockito.ArgumentMatchers.anyDouble());
        verify(sessionRecorder, never()).recordTick();
    }

    @Test
    void runningTickReleasesScheduledThenAutoSpawnThenAdvancesThenRecords() {
        GlobalVariables.isSimulationRunning = true;
        scheduler.tick();
        var inOrder = org.mockito.Mockito.inOrder(
                scenarioSpawnScheduler, autoSpawnScheduler, airspaceManagement, sessionRecorder);
        ArgumentCaptor<BooleanSupplier> running = ArgumentCaptor.forClass(BooleanSupplier.class);
        ArgumentCaptor<LongSupplier> simTime = ArgumentCaptor.forClass(LongSupplier.class);
        inOrder.verify(scenarioSpawnScheduler).releaseDueSpawns(running.capture(), simTime.capture());
        inOrder.verify(autoSpawnScheduler)
                .releaseDue(any(BooleanSupplier.class), any(LongSupplier.class), any(IntSupplier.class), any(Supplier.class));
        inOrder.verify(airspaceManagement).nextStep(1.0);
        inOrder.verify(sessionRecorder).recordTick();
        verify(scenarioSpawnScheduler, times(1))
                .releaseDueSpawns(any(BooleanSupplier.class), any(LongSupplier.class));
        verify(autoSpawnScheduler, times(1))
                .releaseDue(any(BooleanSupplier.class), any(LongSupplier.class), any(IntSupplier.class), any(Supplier.class));
        verify(airspaceManagement, times(1)).nextStep(1.0);
        verify(sessionRecorder, times(1)).recordTick();
        verifyNoMoreInteractions(airspaceManagement, scenarioSpawnScheduler, autoSpawnScheduler);
        org.assertj.core.api.Assertions.assertThat(running.getValue().getAsBoolean()).isTrue();
        org.assertj.core.api.Assertions.assertThat(simTime.getValue().getAsLong()).isEqualTo(7L);
    }
}
