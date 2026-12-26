package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler.TemplateSlot;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioSpawnScheduler.PendingSpawn;

class AutoSpawnLockOrderTest {

    private ScenarioSpawnScheduler scenario;
    private AutoSpawnScheduler auto;

    @BeforeEach
    void setUp() {
        scenario = new ScenarioSpawnScheduler();
        auto = new AutoSpawnScheduler();
    }

    @Test
    void loadResetHoldingScenarioLockAndReleaseDueDoNotDeadlock() throws Exception {
        auto.start(5, 100, List.of(new TemplateSlot("JAL1", cs -> {})), 0, () -> 0L);

        CountDownLatch inReset = new CountDownLatch(1);
        CountDownLatch holdReset = new CountDownLatch(1);
        CountDownLatch bothDone = new CountDownLatch(2);

        Thread resetter = new Thread(
                () -> {
                    try {
                        scenario.replacePendingDuringReset(List.of(), () -> {
                            inReset.countDown();
                            await(holdReset);
                            auto.disableAndReset();
                        });
                    } finally {
                        bothDone.countDown();
                    }
                },
                "resetter");
        Thread releaser = new Thread(
                () -> {
                    try {
                        await(inReset);
                        auto.releaseDue(() -> true, () -> 5L, () -> 0, this::reservedViaScenarioSnapshot);
                    } finally {
                        bothDone.countDown();
                    }
                },
                "releaser");

        resetter.start();
        assertThat(inReset.await(2, TimeUnit.SECONDS)).isTrue();
        releaser.start();
        assertThat(awaitBlocked(releaser))
                .as("releaser must wait on ScenarioSpawnScheduler lock held by reset")
                .isTrue();

        holdReset.countDown();
        assertThat(bothDone.await(3, TimeUnit.SECONDS))
                .as("AS-then-SS vs SS-then-AS lock inversion deadlocks here")
                .isTrue();
        resetter.join(TimeUnit.SECONDS.toMillis(1));
        releaser.join(TimeUnit.SECONDS.toMillis(1));
        assertThat(resetter.isAlive()).isFalse();
        assertThat(releaser.isAlive()).isFalse();
        assertThat(auto.snapshot().enabled()).isFalse();
    }

    @Test
    void loadWithBlockStartsAutoSpawnAfterResetWithoutDeadlockAgainstTick() throws Exception {
        AtomicLong sim = new AtomicLong();
        AtomicBoolean running = new AtomicBoolean(true);
        int rounds = 200;
        CountDownLatch done = new CountDownLatch(2);
        AtomicBoolean failed = new AtomicBoolean(false);

        Thread loader = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            scenario.replacePendingDuringReset(List.of(), auto::disableAndReset);
                            auto.start(
                                    5,
                                    50,
                                    List.of(new TemplateSlot("BLK" + (i % 2), cs -> {})),
                                    i,
                                    sim::get);
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "load-with-block");
        Thread ticker = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            running.set(true);
                            auto.releaseDue(
                                    running::get,
                                    () -> sim.getAndIncrement(),
                                    () -> 0,
                                    this::reservedViaScenarioSnapshot);
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "tick");

        loader.start();
        ticker.start();
        assertThat(done.await(10, TimeUnit.SECONDS))
                .as("load-with-block start-after-reset vs tick must finish; hang indicates deadlock")
                .isTrue();
        assertThat(failed.get()).isFalse();
        loader.join(TimeUnit.SECONDS.toMillis(1));
        ticker.join(TimeUnit.SECONDS.toMillis(1));
        assertThat(loader.isAlive() || ticker.isAlive()).isFalse();
    }

    @Test
    void concurrentTickLoadStartStopCompleteWithoutDeadlock() throws Exception {
        AtomicLong sim = new AtomicLong();
        AtomicBoolean running = new AtomicBoolean(true);
        AtomicInteger spawnErrors = new AtomicInteger();
        auto.start(
                5,
                100,
                List.of(new TemplateSlot("AAA1", cs -> {})),
                0,
                sim::get);

        int rounds = 200;
        CountDownLatch done = new CountDownLatch(4);
        AtomicBoolean failed = new AtomicBoolean(false);

        Thread ticker = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            running.set(true);
                            auto.releaseDue(
                                    running::get,
                                    () -> sim.getAndIncrement(),
                                    () -> 0,
                                    this::reservedViaScenarioSnapshot);
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                        spawnErrors.incrementAndGet();
                    } finally {
                        done.countDown();
                    }
                },
                "ticker");
        Thread loader = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            scenario.replacePendingDuringReset(
                                    List.of(pending("P" + (i % 3), 100 + i)),
                                    auto::disableAndReset);
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "loader");
        Thread starter = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            auto.start(
                                    5,
                                    50,
                                    List.of(new TemplateSlot("BBB" + (i % 2), cs -> {})),
                                    i,
                                    sim::get);
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "starter");
        Thread stopper = new Thread(
                () -> {
                    try {
                        for (int i = 0; i < rounds; i++) {
                            auto.stop();
                        }
                    } catch (RuntimeException ex) {
                        failed.set(true);
                    } finally {
                        done.countDown();
                    }
                },
                "stopper");

        ticker.start();
        loader.start();
        starter.start();
        stopper.start();

        assertThat(done.await(10, TimeUnit.SECONDS))
                .as("concurrent tick/load/start/stop must finish; hang indicates deadlock")
                .isTrue();
        assertThat(failed.get()).isFalse();
        assertThat(spawnErrors.get()).isZero();
        ticker.join(TimeUnit.SECONDS.toMillis(1));
        loader.join(TimeUnit.SECONDS.toMillis(1));
        starter.join(TimeUnit.SECONDS.toMillis(1));
        stopper.join(TimeUnit.SECONDS.toMillis(1));
        assertThat(ticker.isAlive() || loader.isAlive() || starter.isAlive() || stopper.isAlive()).isFalse();
    }

    private Set<String> reservedViaScenarioSnapshot() {
        Set<String> reserved = new HashSet<>();
        for (PendingSpawn pending : scenario.snapshot()) {
            reserved.add(pending.callsign());
        }
        return reserved;
    }

    private static PendingSpawn pending(String callsign, int spawnTime) {
        return new PendingSpawn(spawnTime, 0, callsign, null, "B738", "RJTT", "RJAA", () -> {});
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
