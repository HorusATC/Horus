package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTickScheduler;

final class BackgroundSimulationTickIsolation {

    private BackgroundSimulationTickIsolation() {}

    static void stopAndDrainInFlightTick(
            SimulationTickScheduler simulationTickScheduler, ThreadPoolTaskScheduler simulationTaskScheduler) {
        simulationTickScheduler.shutdown();
        try {
            simulationTaskScheduler.submit(() -> {}).get(5, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(e);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException(e);
        }
    }
}
