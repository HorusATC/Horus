package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.function.BooleanSupplier;
import java.util.function.LongSupplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftConflictException;

/**
 * Thread-safe queue of scenario aircraft scheduled for {@code spawnTime > 0}.
 * {@link #replacePendingDuringReset}, {@link #clearAndSchedule}, and {@link #releaseDueSpawns}
 * share one lock so a reload cannot race an in-flight tick and leak stale spawns into a
 * freshly cleared airspace.
 */
@Component
public class ScenarioSpawnScheduler {

    private static final Logger logger = LoggerFactory.getLogger(ScenarioSpawnScheduler.class);

    private static final Comparator<PendingSpawn> SPAWN_ORDER = Comparator
            .comparingInt(PendingSpawn::spawnTime)
            .thenComparingInt(PendingSpawn::scenarioOrder);

    @FunctionalInterface
    public interface SpawnAction {
        void run();
    }

    public record PendingSpawn(
            int spawnTime,
            int scenarioOrder,
            String callsign,
            String procedureId,
            String aircraftType,
            String from,
            String to,
            SpawnAction action) {}

    private final Object lock = new Object();
    private List<PendingSpawn> pending = List.of();

    public void clearAndSchedule(List<PendingSpawn> entries) {
        List<PendingSpawn> sorted = sortedCopy(entries);
        synchronized (lock) {
            pending = List.copyOf(sorted);
        }
    }

    /**
     * Drops the old queue, runs {@code airspaceReset} (e.g. repository clear + ATIS), then
     * installs {@code entries}. Holds the same lock as {@link #releaseDueSpawns} for the whole
     * sequence so a tick cannot spawn an old-scenario aircraft into a cleared airspace.
     */
    public void replacePendingDuringReset(List<PendingSpawn> entries, Runnable airspaceReset) {
        List<PendingSpawn> sorted = sortedCopy(entries);
        synchronized (lock) {
            pending = List.of();
            airspaceReset.run();
            pending = List.copyOf(sorted);
        }
    }

    public void releaseDueSpawns(long simTimeSeconds) {
        releaseDueSpawns(() -> true, () -> simTimeSeconds);
    }

    /**
     * Reads {@code isRunning} and sim time only after acquiring this scheduler's lock so a tick
     * that blocked during {@link #replacePendingDuringReset} cannot apply a stale clock or keep
     * releasing while the simulation is paused. Lock order: this lock then SessionRecorder.
     */
    public void releaseDueSpawns(BooleanSupplier isRunning, LongSupplier simTimeSecondsSupplier) {
        synchronized (lock) {
            if (!isRunning.getAsBoolean()) {
                return;
            }
            releaseDueSpawnsUnderLock(simTimeSecondsSupplier.getAsLong());
        }
    }

    public int scheduledCount() {
        synchronized (lock) {
            return pending.size();
        }
    }

    public List<PendingSpawn> snapshot() {
        synchronized (lock) {
            return pending;
        }
    }

    private void releaseDueSpawnsUnderLock(long simTimeSeconds) {
        if (pending.isEmpty()) {
            return;
        }
        List<PendingSpawn> due = new ArrayList<>();
        List<PendingSpawn> remaining = new ArrayList<>();
        for (PendingSpawn entry : pending) {
            if (entry.spawnTime() <= simTimeSeconds) {
                due.add(entry);
            } else {
                remaining.add(entry);
            }
        }
        if (due.isEmpty()) {
            return;
        }
        pending = List.copyOf(remaining);
        for (PendingSpawn entry : due) {
            try {
                entry.action().run();
            } catch (AircraftConflictException ex) {
                logger.warn(
                        "Skipping scheduled spawn for {} at t={}: callsign already present",
                        entry.callsign(),
                        entry.spawnTime());
            } catch (RuntimeException ex) {
                logger.warn(
                        "Skipping scheduled spawn for {} at t={}: {}",
                        entry.callsign(),
                        entry.spawnTime(),
                        ex.toString());
            }
        }
    }

    private static List<PendingSpawn> sortedCopy(List<PendingSpawn> entries) {
        List<PendingSpawn> sorted = new ArrayList<>(entries);
        sorted.sort(SPAWN_ORDER);
        return sorted;
    }
}
