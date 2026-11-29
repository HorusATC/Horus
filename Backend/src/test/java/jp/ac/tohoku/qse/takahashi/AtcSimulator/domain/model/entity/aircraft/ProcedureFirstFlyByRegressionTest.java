package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * Procedure constraints are evaluated at the first geometric fly-by only: no loop-back to meet
 * a later altitude, and climb is capped so hard AT levels (LEWIS) are met without orbiting.
 */
class ProcedureFirstFlyByRegressionTest {

    @ParameterizedTest(name = "{0}+{1}@{2}")
    @CsvSource({
        "ROVER3A.RWY16R,ROVER4C.INUBO,LEWIS",
        "ROVER4B.RWY16R,ROVER4C.INUBO,LEWIS",
        "ROVER4C.RWY16R,ROVER4C.INUBO,LEWIS",
        "TIARA3B.RWY34R,,INTEL",
        "TIARA3C.RWY34R,,INTEL",
        "BEKLA4B.RWY34R,,INTEL",
        "BEKLA5C.RWY34R,,INTEL",
        "LAXAS4.RWY16L,,TAURA",
        "GODIN2A,,CHIPS"
    })
    @DisplayName("first fly-by pass without threshold re-entry / delayed loop")
    void firstFlyByWithoutLoop(String procedureId, String transitionId, String fix) {
        String transition = transitionId == null || transitionId.isBlank() ? null : transitionId;
        var harness = new AltitudeConstraintSweepHarness();
        var result = harness.fly(new AltitudeConstraintSweepHarness.CaseSpec(procedureId, transition));
        AltitudeConstraintSweepHarness.FixPass pass = result.passes().stream()
                .filter(p -> fix.equals(p.fix()))
                .findFirst()
                .orElseThrow(() -> new AssertionError(procedureId + " missing pass at " + fix));
        assertTrue(
                pass.thresholdEntriesBeforePass() <= 1,
                () -> String.format(
                        "%s@%s looped into threshold %d times before pass (caT=%d passT=%d alt=%.0f)",
                        procedureId,
                        fix,
                        pass.thresholdEntriesBeforePass(),
                        pass.closestApproachT(),
                        pass.t(),
                        pass.altFt()));
        assertTrue(
                pass.t() - pass.closestApproachT() <= 15,
                () -> String.format(
                        "%s@%s delayed pass caT=%d passT=%d alt=%.0f",
                        procedureId, fix, pass.closestApproachT(), pass.t(), pass.altFt()));
    }

    @Test
    @DisplayName("ROVER*+INUBO@LEWIS AT FL170 met in band at first fly-by")
    void lewisMetAtFirstFlyBy() {
        var harness = new AltitudeConstraintSweepHarness();
        for (String id : List.of("ROVER3A.RWY16R", "ROVER4B.RWY16R", "ROVER4C.RWY16R")) {
            var result = harness.fly(new AltitudeConstraintSweepHarness.CaseSpec(id, "ROVER4C.INUBO"));
            AltitudeConstraintSweepHarness.FixPass pass = result.passes().stream()
                    .filter(p -> "LEWIS".equals(p.fix()))
                    .findFirst()
                    .orElseThrow();
            double delta = AltitudeConstraintSweepHarness.strictDelta(
                    pass.constraint(), pass.publishedFt(), pass.altFt());
            if (!AltitudeConstraintSweepHarness.withinAcceptance(pass.constraint(), delta)) {
                fail(String.format(
                        "%s+INUBO@LEWIS out of band alt=%.1f pub=%.0f caT=%d passT=%d",
                        id, pass.altFt(), pass.publishedFt(), pass.closestApproachT(), pass.t()));
            }
            assertTrue(
                    pass.t() - pass.closestApproachT() <= 5,
                    id + "+INUBO LEWIS not first fly-by");
            assertTrue(
                    pass.thresholdEntriesBeforePass() <= 1,
                    id + "+INUBO LEWIS looped");
        }
    }

    @Test
    @DisplayName("flagged AOA/AOB keep UNABLE after first fly-by (INTEL/TAURA/CHIPS samples)")
    void flaggedConstraintsKeepUnableAfterFirstFlyBy() {
        var harness = new AltitudeConstraintSweepHarness();
        record Sample(String procedureId, String transitionId, String fix) {}
        List<Sample> samples = List.of(
                new Sample("TIARA3B.RWY34R", null, "INTEL"),
                new Sample("TIARA3C.RWY34R", null, "INTEL"),
                new Sample("BEKLA4B.RWY34R", null, "INTEL"),
                new Sample("BEKLA5C.RWY34R", null, "INTEL"),
                new Sample("LAXAS4.RWY16L", null, "TAURA"),
                new Sample("GODIN2A", null, "CHIPS")); // JAL505 sample uses GODIN2A@CHIPS
        for (Sample sample : samples) {
            var result = harness.fly(
                    new AltitudeConstraintSweepHarness.CaseSpec(sample.procedureId(), sample.transitionId()));
            Optional<AltitudeConstraintSweepHarness.FixPass> pass = result.passes().stream()
                    .filter(p -> sample.fix().equals(p.fix()))
                    .findFirst();
            if (pass.isEmpty() || pass.get().publishedFt() == null) {
                continue;
            }
            boolean inBand = AltitudeConstraintSweepHarness.withinAcceptance(
                    pass.get().constraint(),
                    AltitudeConstraintSweepHarness.strictDelta(
                            pass.get().constraint(),
                            pass.get().publishedFt(),
                            pass.get().altFt()));
            if (!inBand) {
                assertTrue(
                        result.unreachableConstraintFixes().contains(sample.fix()),
                        sample.procedureId()
                                + "@"
                                + sample.fix()
                                + " missed in band but cleared UNABLE: flags="
                                + result.unreachableConstraintFixes()
                                + " alt="
                                + pass.get().altFt());
            }
            assertTrue(
                    pass.get().thresholdEntriesBeforePass() <= 1,
                    sample + " looped before pass");
        }
    }
}
