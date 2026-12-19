package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.aggregate.airspace.AirspaceManagement;

class SimulationTickSchedulerTest {

    private AirspaceManagement airspaceManagement;
    private SimulationTiming simulationTiming;
    private SessionRecorder sessionRecorder;
    private ScenarioSpawnScheduler scenarioSpawnScheduler;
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
        ThreadPoolTaskScheduler taskScheduler = new ThreadPoolTaskScheduler();
        taskScheduler.initialize();
        scheduler = new SimulationTickScheduler(
                airspaceManagement,
                simulationTiming,
                taskScheduler,
                sessionRecorder,
                scenarioSpawnScheduler);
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
        verify(scenarioSpawnScheduler, never()).releaseDueSpawns(org.mockito.ArgumentMatchers.anyLong());
        verify(airspaceManagement, never()).nextStep(org.mockito.ArgumentMatchers.anyDouble());
        verify(sessionRecorder, never()).recordTick();
    }

    @Test
    void runningTickReleasesScheduledThenAdvancesThenRecords() {
        GlobalVariables.isSimulationRunning = true;
        scheduler.tick();
        var inOrder = org.mockito.Mockito.inOrder(scenarioSpawnScheduler, airspaceManagement, sessionRecorder);
        inOrder.verify(scenarioSpawnScheduler).releaseDueSpawns(7L);
        inOrder.verify(airspaceManagement).nextStep(1.0);
        inOrder.verify(sessionRecorder).recordTick();
        verify(scenarioSpawnScheduler, times(1)).releaseDueSpawns(7L);
        verify(airspaceManagement, times(1)).nextStep(1.0);
        verify(sessionRecorder, times(1)).recordTick();
        verifyNoMoreInteractions(airspaceManagement, scenarioSpawnScheduler);
    }
}
