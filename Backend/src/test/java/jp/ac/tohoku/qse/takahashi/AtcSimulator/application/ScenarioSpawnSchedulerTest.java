package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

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
    void replacePendingDuringResetPreventsReleaseFromLeakingOldSpawn() throws Exception {
        AtomicInteger oldSpawned = new AtomicInteger();
        AtomicBoolean airspaceCleared = new AtomicBoolean(false);
        AtomicReference<String> leakedAfterClear = new AtomicReference<>();

        scheduler.clearAndSchedule(List.of(pending("OLD", 0, 0, () -> {
            oldSpawned.incrementAndGet();
            if (airspaceCleared.get()) {
                leakedAfterClear.set("OLD");
            }
        })));

        CountDownLatch inReset = new CountDownLatch(1);
        CountDownLatch holdReset = new CountDownLatch(1);
        CountDownLatch releaseFinished = new CountDownLatch(1);

        Thread resetter = new Thread(() -> {
            scheduler.replacePendingDuringReset(List.of(pending("NEW", 10, 0, () -> {})), () -> {
                inReset.countDown();
                await(holdReset);
                airspaceCleared.set(true);
            });
        }, "resetter");
        Thread releaser = new Thread(() -> {
            await(inReset);
            scheduler.releaseDueSpawns(0);
            releaseFinished.countDown();
        }, "releaser");

        resetter.start();
        assertThat(inReset.await(2, TimeUnit.SECONDS)).isTrue();
        releaser.start();
        assertThat(awaitBlocked(releaser)).isTrue();
        assertThat(oldSpawned.get()).isZero();

        holdReset.countDown();
        resetter.join(TimeUnit.SECONDS.toMillis(2));
        assertThat(releaseFinished.await(2, TimeUnit.SECONDS)).isTrue();
        releaser.join(TimeUnit.SECONDS.toMillis(2));
        assertThat(resetter.isAlive()).isFalse();
        assertThat(releaser.isAlive()).isFalse();

        assertThat(oldSpawned.get()).isZero();
        assertThat(leakedAfterClear.get()).isNull();
        assertThat(scheduler.snapshot())
                .extracting(PendingSpawn::callsign)
                .containsExactly("NEW");
    }

    @Test
    void releaseDueSpawnsReadsRunningAndSimTimeInsideLockAfterReset() throws Exception {
        AtomicInteger newSpawned = new AtomicInteger();
        AtomicBoolean isRunning = new AtomicBoolean(true);
        AtomicLong simTimeSeconds = new AtomicLong(50L);

        CountDownLatch inReset = new CountDownLatch(1);
        CountDownLatch holdReset = new CountDownLatch(1);
        CountDownLatch releaseFinished = new CountDownLatch(1);

        Thread resetter = new Thread(
                () -> scheduler.replacePendingDuringReset(
                        List.of(pending("NEW", 5, 0, newSpawned::incrementAndGet)),
                        () -> {
                            inReset.countDown();
                            await(holdReset);
                            isRunning.set(false);
                            simTimeSeconds.set(0L);
                        }),
                "resetter");
        Thread releaser = new Thread(
                () -> {
                    await(inReset);
                    // Stale outside-lock values (running=true, t=50) would release NEW@5 early.
                    scheduler.releaseDueSpawns(isRunning::get, simTimeSeconds::get);
                    releaseFinished.countDown();
                },
                "releaser");

        resetter.start();
        assertThat(inReset.await(2, TimeUnit.SECONDS)).isTrue();
        releaser.start();
        assertThat(awaitBlocked(releaser)).isTrue();

        holdReset.countDown();
        resetter.join(TimeUnit.SECONDS.toMillis(2));
        assertThat(releaseFinished.await(2, TimeUnit.SECONDS)).isTrue();
        releaser.join(TimeUnit.SECONDS.toMillis(2));
        assertThat(resetter.isAlive()).isFalse();
        assertThat(releaser.isAlive()).isFalse();

        assertThat(newSpawned.get()).isZero();
        assertThat(scheduler.snapshot())
                .extracting(PendingSpawn::callsign)
                .containsExactly("NEW");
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

    private static void await(CountDownLatch latch) {
        try {
            if (!latch.await(2, TimeUnit.SECONDS)) {
                throw new IllegalStateException("latch timed out");
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(ex);
        }
    }

    private static boolean awaitBlocked(Thread thread) throws InterruptedException {
        long deadlineNanos = System.nanoTime() + TimeUnit.SECONDS.toNanos(2);
        while (System.nanoTime() < deadlineNanos) {
            if (thread.getState() == Thread.State.BLOCKED) {
                return true;
            }
            Thread.yield();
        }
        return thread.getState() == Thread.State.BLOCKED;
    }
}
