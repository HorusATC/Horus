package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.Set;
import java.util.function.BooleanSupplier;
import java.util.function.IntSupplier;
import java.util.function.LongSupplier;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

@Component
public class AutoSpawnScheduler {

    private static final Logger logger = LoggerFactory.getLogger(AutoSpawnScheduler.class);

    public static final int DEFAULT_SEED = 0;
    public static final int CALLSIGN_NUMBER_MIN = 900;
    public static final int CALLSIGN_NUMBER_MAX = 999;
    public static final String FALLBACK_CALLSIGN_PREFIX = "AUT";

    @FunctionalInterface
    public interface SpawnWithCallsign {
        void spawn(String callsign);
    }

    public record TemplateSlot(String templateCallsign, SpawnWithCallsign action) {}

    public record StatusSnapshot(
            boolean enabled,
            Integer intervalSeconds,
            Integer maxAircraft,
            int templateCount,
            int spawnedCount,
            int skippedCount,
            Long nextSpawnSimTimeSeconds,
            Integer seed,
            List<Integer> templateWeights) {}

    private final Object lock = new Object();

    private boolean enabled;
    private int intervalSeconds;
    private int maxAircraft;
    private int seed;
    private int configuredTemplateCount;
    private List<Integer> templateWeights;
    private List<TemplateSlot> cycle = List.of();
    private int cycleIndex;
    private long nextSpawnSimTimeSeconds;
    private int spawnedCount;
    private int skippedCount;

    public void start(
            int intervalSeconds,
            int maxAircraft,
            List<TemplateSlot> templates,
            Integer seedOrNull,
            LongSupplier currentSimTimeSeconds) {
        start(intervalSeconds, maxAircraft, templates, seedOrNull, null, currentSimTimeSeconds);
    }

    public void start(
            int intervalSeconds,
            int maxAircraft,
            List<TemplateSlot> templates,
            Integer seedOrNull,
            List<Integer> templateWeightsOrNull,
            LongSupplier currentSimTimeSeconds) {
        if (templates == null || templates.isEmpty()) {
            throw new IllegalArgumentException("templates must not be empty");
        }
        int effectiveSeed = seedOrNull != null ? seedOrNull : DEFAULT_SEED;
        List<TemplateSlot> shuffled = shuffledCycle(templates, templateWeightsOrNull, effectiveSeed);
        synchronized (lock) {
            long simTime = currentSimTimeSeconds.getAsLong();
            this.enabled = true;
            this.intervalSeconds = intervalSeconds;
            this.maxAircraft = maxAircraft;
            this.seed = effectiveSeed;
            this.configuredTemplateCount = templates.size();
            this.templateWeights =
                    templateWeightsOrNull == null ? null : List.copyOf(templateWeightsOrNull);
            this.cycle = List.copyOf(shuffled);
            this.cycleIndex = 0;
            this.nextSpawnSimTimeSeconds = simTime + intervalSeconds;
            this.spawnedCount = 0;
            this.skippedCount = 0;
        }
    }

    public void stop() {
        synchronized (lock) {
            enabled = false;
        }
    }

    public void disableAndReset() {
        synchronized (lock) {
            enabled = false;
            intervalSeconds = 0;
            maxAircraft = 0;
            seed = DEFAULT_SEED;
            configuredTemplateCount = 0;
            templateWeights = null;
            cycle = List.of();
            cycleIndex = 0;
            nextSpawnSimTimeSeconds = 0L;
            spawnedCount = 0;
            skippedCount = 0;
        }
    }

    public void releaseDue(
            BooleanSupplier isRunning,
            LongSupplier simTimeSecondsSupplier,
            IntSupplier liveAircraftCount,
            Supplier<Set<String>> reservedCallsigns) {
        // Snapshot before the auto-spawn lock to keep the scenario-then-auto-spawn lock order.
        Set<String> reserved = reservedCallsigns.get();
        int liveCount = liveAircraftCount.getAsInt();
        synchronized (lock) {
            if (!enabled || !isRunning.getAsBoolean()) {
                return;
            }
            long simTime = simTimeSecondsSupplier.getAsLong();
            if (simTime < nextSpawnSimTimeSeconds) {
                return;
            }
            attemptSpawnUnderLock(liveCount, reserved);
            nextSpawnSimTimeSeconds += intervalSeconds;
        }
    }

    public StatusSnapshot snapshot() {
        synchronized (lock) {
            if (!enabled) {
                if (cycle.isEmpty() && intervalSeconds == 0) {
                    return new StatusSnapshot(
                            false, null, null, 0, spawnedCount, skippedCount, null, null, null);
                }
                return new StatusSnapshot(
                        false,
                        intervalSeconds,
                        maxAircraft,
                        configuredTemplateCount,
                        spawnedCount,
                        skippedCount,
                        null,
                        seed,
                        templateWeights);
            }
            return new StatusSnapshot(
                    true,
                    intervalSeconds,
                    maxAircraft,
                    configuredTemplateCount,
                    spawnedCount,
                    skippedCount,
                    nextSpawnSimTimeSeconds,
                    seed,
                    templateWeights);
        }
    }

    static List<TemplateSlot> shuffledCycle(List<TemplateSlot> templates, int seed) {
        return shuffledCycle(templates, null, seed);
    }

    static List<TemplateSlot> shuffledCycle(
            List<TemplateSlot> templates, List<Integer> templateWeights, int seed) {
        List<TemplateSlot> expanded;
        if (templateWeights == null) {
            expanded = new ArrayList<>(templates);
        } else {
            expanded = new ArrayList<>();
            for (int i = 0; i < templates.size(); i++) {
                int weight = templateWeights.get(i);
                TemplateSlot slot = templates.get(i);
                for (int n = 0; n < weight; n++) {
                    expanded.add(slot);
                }
            }
        }
        Collections.shuffle(expanded, new Random(seed));
        return expanded;
    }

    static String callsignPrefix(String templateCallsign) {
        if (templateCallsign == null || templateCallsign.isEmpty()) {
            return FALLBACK_CALLSIGN_PREFIX;
        }
        int i = 0;
        while (i < templateCallsign.length() && Character.isLetter(templateCallsign.charAt(i))) {
            i++;
        }
        if (i == 0) {
            return FALLBACK_CALLSIGN_PREFIX;
        }
        return templateCallsign.substring(0, i).toUpperCase();
    }

    static Optional<String> allocateCallsign(String prefix, Set<String> reserved) {
        String normalizedPrefix = prefix == null || prefix.isEmpty() ? FALLBACK_CALLSIGN_PREFIX : prefix;
        Set<String> used = reserved != null ? reserved : Set.of();
        for (int n = CALLSIGN_NUMBER_MIN; n <= CALLSIGN_NUMBER_MAX; n++) {
            String candidate = normalizedPrefix + n;
            if (!used.contains(candidate)) {
                return Optional.of(candidate);
            }
        }
        return Optional.empty();
    }

    private void attemptSpawnUnderLock(int liveCount, Set<String> reserved) {
        if (liveCount >= maxAircraft) {
            skippedCount++;
            return;
        }
        if (cycle.isEmpty()) {
            skippedCount++;
            return;
        }
        TemplateSlot slot = cycle.get(cycleIndex % cycle.size());
        cycleIndex++;
        String prefix = callsignPrefix(slot.templateCallsign());
        Set<String> reservedCopy = reserved != null ? new HashSet<>(reserved) : new HashSet<>();
        Optional<String> callsign = allocateCallsign(prefix, reservedCopy);
        if (callsign.isEmpty()) {
            skippedCount++;
            return;
        }
        try {
            slot.action().spawn(callsign.get());
            spawnedCount++;
        } catch (RuntimeException ex) {
            logger.warn(
                    "Skipping auto-spawn for prefix {} at next t={}: {}",
                    prefix,
                    nextSpawnSimTimeSeconds,
                    ex.toString());
            skippedCount++;
        }
    }
}
