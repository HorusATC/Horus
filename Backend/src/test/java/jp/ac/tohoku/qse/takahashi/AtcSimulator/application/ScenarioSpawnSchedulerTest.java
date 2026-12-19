package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler.PendingSpawn;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftConflictException;

class ScenarioSpawnSchedulerTest {

    private ScenarioSpawnScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new ScenarioSpawnScheduler();
    }

    @Test
    void clearAndScheduleReplacesPriorQueue() {
        scheduler.clearAndSchedule(List.of(pending("A", 10, 0, () -> {})));
        assertThat(scheduler.scheduledCount()).isEqualTo(1);

        scheduler.clearAndSchedule(List.of());
        assertThat(scheduler.scheduledCount()).isZero();
        assertThat(scheduler.snapshot()).isEmpty();
    }

    @Test
    void releaseDueSpawnsOnlyDueEntriesInSpawnTimeThenScenarioOrder() {
        List<String> order = new ArrayList<>();
        scheduler.clearAndSchedule(List.of(
                pending("LATE", 5, 0, () -> order.add("LATE")),
                pending("B", 3, 1, () -> order.add("B")),
                pending("A", 3, 0, () -> order.add("A")),
                pending("FUTURE", 10, 0, () -> order.add("FUTURE"))));

        scheduler.releaseDueSpawns(3);

        assertThat(order).containsExactly("A", "B");
        assertThat(scheduler.scheduledCount()).isEqualTo(2);
        assertThat(scheduler.snapshot())
                .extracting(PendingSpawn::callsign)
                .containsExactly("LATE", "FUTURE");
    }

    @Test
    void releaseDueSpawnsAtExactSpawnTime() {
        AtomicInteger spawned = new AtomicInteger();
        scheduler.clearAndSchedule(List.of(pending("T5", 5, 0, spawned::incrementAndGet)));

        scheduler.releaseDueSpawns(4);
        assertThat(spawned.get()).isZero();
        assertThat(scheduler.scheduledCount()).isEqualTo(1);

        scheduler.releaseDueSpawns(5);
        assertThat(spawned.get()).isEqualTo(1);
        assertThat(scheduler.scheduledCount()).isZero();
    }

    @Test
    void aircraftConflictIsSkippedWithoutAbortingLaterSpawns() {
        List<String> order = new ArrayList<>();
        scheduler.clearAndSchedule(List.of(
                pending("DUP", 1, 0, () -> {
                    order.add("DUP");
                    throw new AircraftConflictException("DUP");
                }),
                pending("OK", 1, 1, () -> order.add("OK"))));

        assertThatCode(() -> scheduler.releaseDueSpawns(1)).doesNotThrowAnyException();
        assertThat(order).containsExactly("DUP", "OK");
        assertThat(scheduler.scheduledCount()).isZero();
    }

    @Test
    void unexpectedRuntimeErrorIsSkippedWithoutAbortingLaterSpawns() {
        List<String> order = new ArrayList<>();
        scheduler.clearAndSchedule(List.of(
                pending("BAD", 2, 0, () -> {
                    order.add("BAD");
                    throw new IllegalStateException("boom");
                }),
                pending("OK", 2, 1, () -> order.add("OK"))));

        assertThatCode(() -> scheduler.releaseDueSpawns(2)).doesNotThrowAnyException();
        assertThat(order).containsExactly("BAD", "OK");
    }

    @Test
    void snapshotIsOrderedBySpawnTimeThenScenarioOrder() {
        scheduler.clearAndSchedule(List.of(
                pending("C", 20, 0, () -> {}),
                pending("B", 10, 1, () -> {}),
                pending("A", 10, 0, () -> {})));

        assertThat(scheduler.snapshot())
                .extracting(PendingSpawn::callsign)
                .containsExactly("A", "B", "C");
    }

    private static PendingSpawn pending(String callsign, int spawnTime, int order, Runnable action) {
        return new PendingSpawn(spawnTime, order, callsign, null, "B738", "RJTT", "RJAA", action::run);
    }
}
