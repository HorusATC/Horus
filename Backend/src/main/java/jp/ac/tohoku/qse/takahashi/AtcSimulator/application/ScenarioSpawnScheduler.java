package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftConflictException;

/**
 * Thread-safe queue of scenario aircraft scheduled for {@code spawnTime > 0}.
 * {@link #clearAndSchedule} and {@link #releaseDueSpawns} share one lock so a reload
 * cannot race an in-flight tick and leave stale pending entries.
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
        List<PendingSpawn> sorted = new ArrayList<>(entries);
        sorted.sort(SPAWN_ORDER);
        synchronized (lock) {
            pending = List.copyOf(sorted);
        }
    }

    public void releaseDueSpawns(long simTimeSeconds) {
        synchronized (lock) {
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
}
