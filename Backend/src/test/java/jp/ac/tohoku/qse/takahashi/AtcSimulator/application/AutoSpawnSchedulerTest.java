package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.LongSupplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AutoSpawnScheduler.TemplateSlot;

class AutoSpawnSchedulerTest {

    private AutoSpawnScheduler scheduler;

    @BeforeEach
    void setUp() {
        scheduler = new AutoSpawnScheduler();
    }

    @Test
    void callsignPrefixUsesLeadingLettersOrFallback() {
        assertThat(AutoSpawnScheduler.callsignPrefix("JAL901")).isEqualTo("JAL");
        assertThat(AutoSpawnScheduler.callsignPrefix("ual12")).isEqualTo("UAL");
        assertThat(AutoSpawnScheduler.callsignPrefix("9AIR")).isEqualTo("AUT");
        assertThat(AutoSpawnScheduler.callsignPrefix("")).isEqualTo("AUT");
        assertThat(AutoSpawnScheduler.callsignPrefix(null)).isEqualTo("AUT");
    }

    @Test
    void allocateCallsignSkipsReservedAndExhaustsRange() {
        Set<String> reserved = new HashSet<>();
        for (int n = 900; n <= 998; n++) {
            reserved.add("JAL" + n);
        }
        Optional<String> last = AutoSpawnScheduler.allocateCallsign("JAL", reserved);
        assertThat(last).contains("JAL999");

        reserved.add("JAL999");
        assertThat(AutoSpawnScheduler.allocateCallsign("JAL", reserved)).isEmpty();
    }

    @Test
    void shuffledCycleIsReproducibleForSameSeed() {
        List<TemplateSlot> templates = List.of(slot("A"), slot("B"), slot("C"), slot("D"), slot("E"));
        List<String> first = AutoSpawnScheduler.shuffledCycle(templates, 42).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        List<String> second = AutoSpawnScheduler.shuffledCycle(templates, 42).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        List<String> otherSeed = AutoSpawnScheduler.shuffledCycle(templates, 7).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        assertThat(first).isEqualTo(second);
        assertThat(first)
                .containsExactlyInAnyOrderElementsOf(
                        templates.stream().map(TemplateSlot::templateCallsign).toList());
        assertThat(otherSeed).isNotEqualTo(first);
    }

    @Test
    void omittedWeightsPinsLegacyShuffledSequenceForFixedSeed() {
        List<TemplateSlot> templates = List.of(slot("A"), slot("B"), slot("C"), slot("D"), slot("E"));
        List<String> omitted = AutoSpawnScheduler.shuffledCycle(templates, 42).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        List<String> nullWeights = AutoSpawnScheduler.shuffledCycle(templates, null, 42).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        assertThat(omitted).containsExactly("B", "C", "D", "E", "A");
        assertThat(nullWeights).isEqualTo(omitted);
    }

    @Test
    void weightedCycleRepeatsTemplatesThenShufflesWithSameSeededRng() {
        List<TemplateSlot> templates = List.of(slot("A"), slot("B"), slot("C"));
        List<Integer> weights = List.of(3, 1, 2);
        List<String> cycle = AutoSpawnScheduler.shuffledCycle(templates, weights, 11).stream()
                .map(TemplateSlot::templateCallsign)
                .toList();
        assertThat(cycle).hasSize(6);
        assertThat(cycle.stream().filter(cs -> cs.equals("A")).count()).isEqualTo(3);
        assertThat(cycle.stream().filter(cs -> cs.equals("B")).count()).isEqualTo(1);
        assertThat(cycle.stream().filter(cs -> cs.equals("C")).count()).isEqualTo(2);
        assertThat(cycle)
                .isEqualTo(AutoSpawnScheduler.shuffledCycle(templates, weights, 11).stream()
                        .map(TemplateSlot::templateCallsign)
                        .toList());
        assertThat(cycle)
                .isNotEqualTo(AutoSpawnScheduler.shuffledCycle(templates, 11).stream()
                        .map(TemplateSlot::templateCallsign)
                        .toList());
    }

    @Test
    void releaseCyclesTemplatesInShuffledOrder() {
        List<String> spawned = new ArrayList<>();
        List<TemplateSlot> templates = List.of(
                new TemplateSlot("AAA1", spawned::add),
                new TemplateSlot("BBB1", spawned::add),
                new TemplateSlot("CCC1", spawned::add));
        scheduler.start(5, 100, templates, 1, () -> 0L);

        for (int t = 0; t <= 15; t++) {
            final long sim = t;
            scheduler.releaseDue(() -> true, () -> sim, () -> 0, Set::of);
        }

        List<String> expectedOrder = AutoSpawnScheduler.shuffledCycle(templates, 1).stream()
                .map(s -> AutoSpawnScheduler.callsignPrefix(s.templateCallsign()) + "900")
                .toList();
        assertThat(spawned).hasSize(3);
        assertThat(spawned.get(0)).isEqualTo(expectedOrder.get(0));
        assertThat(spawned.get(1)).isEqualTo(expectedOrder.get(1));
        assertThat(spawned.get(2)).isEqualTo(expectedOrder.get(2));
    }

    @Test
    void templateCycleWrapsReproduciblyAcrossFullCycles() {
        List<String> spawned = new ArrayList<>();
        List<TemplateSlot> templates = List.of(
                new TemplateSlot("AAA1", spawned::add),
                new TemplateSlot("BBB1", spawned::add),
                new TemplateSlot("CCC1", spawned::add));
        scheduler.start(5, 100, templates, 11, () -> 0L);

        for (int t = 0; t <= 30; t++) {
            final long sim = t;
            scheduler.releaseDue(() -> true, () -> sim, () -> 0, Set::of);
        }

        List<String> expected = AutoSpawnScheduler.shuffledCycle(templates, 11).stream()
                .map(s -> AutoSpawnScheduler.callsignPrefix(s.templateCallsign()) + "900")
                .toList();
        assertThat(spawned).hasSize(6);
        assertThat(spawned.subList(0, 3)).isEqualTo(expected);
        assertThat(spawned.subList(3, 6)).isEqualTo(expected);
    }

    @Test
    void capSkipDoesNotCatchUp() {
        AtomicInteger spawnAttempts = new AtomicInteger();
        scheduler.start(
                5, 1, List.of(new TemplateSlot("JAL1", cs -> spawnAttempts.incrementAndGet())), 0, () -> 0L);

        scheduler.releaseDue(() -> true, () -> 5L, () -> 1, Set::of);
        scheduler.releaseDue(() -> true, () -> 10L, () -> 1, Set::of);
        scheduler.releaseDue(() -> true, () -> 15L, () -> 0, Set::of);

        assertThat(spawnAttempts.get()).isEqualTo(1);
        assertThat(scheduler.snapshot().skippedCount()).isEqualTo(2);
        assertThat(scheduler.snapshot().spawnedCount()).isEqualTo(1);
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(20L);
    }

    @Test
    void spawnExceptionCountsAsSkippedAndContinues() {
        AtomicInteger attempts = new AtomicInteger();
        scheduler.start(
                5,
                100,
                List.of(new TemplateSlot("JAL1", cs -> {
                    attempts.incrementAndGet();
                    throw new IllegalStateException("boom");
                })),
                0,
                () -> 0L);

        assertThatCode(() -> scheduler.releaseDue(() -> true, () -> 5L, () -> 0, Set::of))
                .doesNotThrowAnyException();
        assertThat(attempts.get()).isEqualTo(1);
        assertThat(scheduler.snapshot().skippedCount()).isEqualTo(1);
        assertThat(scheduler.snapshot().spawnedCount()).isZero();
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(10L);

        assertThatCode(() -> scheduler.releaseDue(() -> true, () -> 10L, () -> 0, Set::of))
                .doesNotThrowAnyException();
        assertThat(attempts.get()).isEqualTo(2);
        assertThat(scheduler.snapshot().skippedCount()).isEqualTo(2);
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(15L);
    }

    @Test
    void noLeadingLetterTemplateUsesAutPrefix() {
        List<String> spawned = new ArrayList<>();
        scheduler.start(5, 100, List.of(new TemplateSlot("9AIR", spawned::add)), 0, () -> 0L);
        scheduler.releaseDue(() -> true, () -> 5L, () -> 0, Set::of);
        assertThat(spawned).containsExactly("AUT900");
    }

    @Test
    void startReadsSimTimeInsideLockAgainstOverlappingTick() {
        AtomicLong sim = new AtomicLong(10L);
        AtomicInteger phase = new AtomicInteger();
        LongSupplier simUnderLock = () -> {
            if (phase.getAndIncrement() == 0) {
                sim.set(11L);
            }
            return sim.get();
        };
        scheduler.start(5, 100, List.of(slot("JAL1")), 0, simUnderLock);
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(16L);
    }

    @Test
    void startWhileEnabledReplacesConfigAndRestartsSchedule() {
        scheduler.start(5, 100, List.of(slot("OLD1")), 0, () -> 0L);
        scheduler.releaseDue(() -> true, () -> 5L, () -> 0, Set::of);
        assertThat(scheduler.snapshot().spawnedCount()).isEqualTo(1);

        scheduler.start(7, 40, List.of(slot("NEW1"), slot("NEW2")), 3, () -> 12L);
        assertThat(scheduler.snapshot().enabled()).isTrue();
        assertThat(scheduler.snapshot().intervalSeconds()).isEqualTo(7);
        assertThat(scheduler.snapshot().maxAircraft()).isEqualTo(40);
        assertThat(scheduler.snapshot().templateCount()).isEqualTo(2);
        assertThat(scheduler.snapshot().seed()).isEqualTo(3);
        assertThat(scheduler.snapshot().templateWeights()).isNull();
        assertThat(scheduler.snapshot().spawnedCount()).isZero();
        assertThat(scheduler.snapshot().skippedCount()).isZero();
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(19L);
    }

    @Test
    void weightedStartReportsWeightsAndSpawnsFullCycleDistribution() {
        List<String> spawned = new ArrayList<>();
        List<TemplateSlot> templates = List.of(
                new TemplateSlot("AAA1", spawned::add),
                new TemplateSlot("BBB1", spawned::add),
                new TemplateSlot("CCC1", spawned::add));
        List<Integer> weights = List.of(2, 1, 3);
        scheduler.start(5, 100, templates, 5, weights, () -> 0L);
        assertThat(scheduler.snapshot().templateCount()).isEqualTo(3);
        assertThat(scheduler.snapshot().templateWeights()).containsExactly(2, 1, 3);

        for (int t = 0; t <= 30; t++) {
            final long sim = t;
            scheduler.releaseDue(() -> true, () -> sim, () -> 0, Set::of);
        }

        assertThat(spawned).hasSize(6);
        long aaa = spawned.stream().filter(cs -> cs.startsWith("AAA")).count();
        long bbb = spawned.stream().filter(cs -> cs.startsWith("BBB")).count();
        long ccc = spawned.stream().filter(cs -> cs.startsWith("CCC")).count();
        assertThat(aaa).isEqualTo(2);
        assertThat(bbb).isEqualTo(1);
        assertThat(ccc).isEqualTo(3);
    }

    private static TemplateSlot slot(String callsign) {
        return new TemplateSlot(callsign, cs -> {});
    }
}
