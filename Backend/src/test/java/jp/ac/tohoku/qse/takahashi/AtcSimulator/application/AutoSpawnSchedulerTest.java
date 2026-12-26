package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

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
        List<TemplateSlot> templates = List.of(
                slot("A"), slot("B"), slot("C"), slot("D"), slot("E"));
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
        assertThat(first).containsExactlyInAnyOrderElementsOf(templates.stream()
                .map(TemplateSlot::templateCallsign)
                .toList());
        assertThat(otherSeed).isNotEqualTo(first);
    }

    @Test
    void releaseCyclesTemplatesInShuffledOrder() {
        List<String> spawned = new ArrayList<>();
        List<TemplateSlot> templates = List.of(
                new TemplateSlot("AAA1", spawned::add),
                new TemplateSlot("BBB1", spawned::add),
                new TemplateSlot("CCC1", spawned::add));
        scheduler.start(5, 100, templates, 1, 0L);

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
    void capSkipDoesNotCatchUp() {
        AtomicInteger spawnAttempts = new AtomicInteger();
        scheduler.start(
                5,
                1,
                List.of(new TemplateSlot("JAL1", cs -> spawnAttempts.incrementAndGet())),
                0,
                0L);

        scheduler.releaseDue(() -> true, () -> 5L, () -> 1, Set::of);
        scheduler.releaseDue(() -> true, () -> 10L, () -> 1, Set::of);
        scheduler.releaseDue(() -> true, () -> 15L, () -> 0, Set::of);

        assertThat(spawnAttempts.get()).isEqualTo(1);
        assertThat(scheduler.snapshot().skippedCount()).isEqualTo(2);
        assertThat(scheduler.snapshot().spawnedCount()).isEqualTo(1);
        assertThat(scheduler.snapshot().nextSpawnSimTimeSeconds()).isEqualTo(20L);
    }

    private static TemplateSlot slot(String callsign) {
        return new TemplateSlot(callsign, cs -> {});
    }
}
