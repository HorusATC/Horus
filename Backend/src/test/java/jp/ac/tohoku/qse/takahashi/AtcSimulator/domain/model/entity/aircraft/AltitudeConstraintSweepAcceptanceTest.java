package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;

import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ProcedureFlightPlanMapper;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.ProcedureVerticalGuidance;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.VerticalConstraints;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.InstrumentProcedure;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.AtsRouteFixPositionRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.fix.ProcedureCatalog;

/**
 * Inverted acceptance of {@code aip/altitude-constraint-sweep.json}.
 * Reachable constraints must meet acceptance tolerances. Flags must match an independent
 * start-state envelope: full path distance, start→cruise speed profile, 1640 fpm, same
 * acceptance bands as pass evaluation (AT ±100, at-or ±50).
 */
class AltitudeConstraintSweepAcceptanceTest {

    private static final double MAX_CLIMB_FPM = 1640.0;
    private static final double MAX_ACCEL_KT_S = 3.0;

    @Test
    @DisplayName("SID/STAR sweep: reachable within tolerance; flags match envelope")
    void sweepAcceptsReachableConstraintsAndFlagsUnreachable() {
        AltitudeConstraintSweepHarness harness = new AltitudeConstraintSweepHarness();
        ProcedureCatalog catalog = new ProcedureCatalog();
        ProcedureFlightPlanMapper mapper =
                new ProcedureFlightPlanMapper(new AtsRouteFixPositionRepository());
        List<AltitudeConstraintSweepHarness.CaseSpec> cases = harness.enumerateCases();
        assertEquals(195, cases.size(), "baseline enumerated 195 procedure/transition cases");

        List<String> failures = new ArrayList<>();
        Map<AltitudeConstraint, Integer> missesByType = new EnumMap<>(AltitudeConstraint.class);
        TreeSet<String> flaggedUnreachable = new TreeSet<>();
        TreeSet<String> envelopeUnreachable = new TreeSet<>();
        int completed = 0;

        for (AltitudeConstraintSweepHarness.CaseSpec spec : cases) {
            AltitudeConstraintSweepHarness.FlightResult result = harness.fly(spec);
            if (result.completed()) {
                completed++;
            }

            InstrumentProcedure primary = catalog.findById(spec.procedureId()).orElseThrow();
            Optional<InstrumentProcedure> transition = Optional.empty();
            if (spec.transitionId() != null) {
                transition = Optional.of(catalog.findById(spec.transitionId()).orElseThrow());
            }
            var mapped = mapper.map(new Callsign("SWP"), primary, transition, null, null);
            List<FlightPlanWaypoint> waypoints = mapped.flightPlan().getWaypoints();
            AltitudeConstraintSweepHarness.StartState start = harness.startState(primary, mapped);
            double cruiseGs = mapped.flightPlan().getCruiseSpeed().toDouble();

            TreeSet<String> envelopeForFlight = new TreeSet<>();
            for (int i = 0; i < waypoints.size(); i++) {
                FlightPlanWaypoint wp = waypoints.get(i);
                if (!wp.hasAltitudeConstraint() || wp.getTargetAltitude() == null) {
                    continue;
                }
                double pathNm =
                        ProcedureVerticalGuidance.pathNmAlong(start.position(), waypoints, i);
                var constraint = VerticalConstraints.fromFlightPlanWaypoint(wp);
                boolean reachable = ProcedureVerticalGuidance.isReachableFromStart(
                        start.altitudeFt(),
                        pathNm,
                        start.groundSpeedKt(),
                        cruiseGs,
                        MAX_ACCEL_KT_S,
                        MAX_CLIMB_FPM,
                        constraint);
                String key = key(spec, wp.getFixName());
                if (!reachable) {
                    envelopeForFlight.add(wp.getFixName());
                    envelopeUnreachable.add(key);
                }
            }

            for (String fix : result.unreachableConstraintFixes()) {
                flaggedUnreachable.add(key(spec, fix));
                if (!envelopeForFlight.contains(fix)) {
                    failures.add("false-flag " + key(spec, fix) + " (envelope reachable at 1640 fpm)");
                }
            }
            for (String fix : envelopeForFlight) {
                if (result.unreachableConstraintFixes().contains(fix)) {
                    continue;
                }
                // Envelope-unreachable fixes must stay flagged when the flight missed them
                // outside acceptance (or they are the start IF with path ≈ 0). Meeting the
                // published band in flight may clear a seed flag (e.g. later SID floors).
                boolean startIf = waypoints.get(0).getFixName().equals(fix);
                Optional<AltitudeConstraintSweepHarness.FixPass> pass = result.passes().stream()
                        .filter(p -> p.fix().equals(fix))
                        .findFirst();
                boolean missed = pass.isPresent()
                        && pass.get().publishedFt() != null
                        && !AltitudeConstraintSweepHarness.withinAcceptance(
                                pass.get().constraint(),
                                AltitudeConstraintSweepHarness.strictDelta(
                                        pass.get().constraint(),
                                        pass.get().publishedFt(),
                                        pass.get().altFt()));
                if (startIf || missed) {
                    failures.add("missing-flag " + key(spec, fix) + " (envelope unreachable)");
                }
            }

            for (AltitudeConstraintSweepHarness.FixPass pass : result.passes()) {
                if (pass.publishedFt() == null
                        || pass.constraint() == null
                        || pass.constraint() == AltitudeConstraint.NONE) {
                    continue;
                }
                boolean envelopeReachable = !envelopeForFlight.contains(pass.fix());
                double delta = AltitudeConstraintSweepHarness.strictDelta(
                        pass.constraint(), pass.publishedFt(), pass.altFt());
                boolean within =
                        AltitudeConstraintSweepHarness.withinAcceptance(pass.constraint(), delta);
                if (envelopeReachable && !within) {
                    missesByType.merge(pass.constraint(), 1, Integer::sum);
                    failures.add(String.format(
                            "miss %s %s pub=%.0f act=%.1f Δ=%.1f",
                            key(spec, pass.fix()),
                            pass.constraint(),
                            pass.publishedFt(),
                            pass.altFt(),
                            Math.abs(delta)));
                }
            }
        }

        if (!failures.isEmpty()) {
            StringBuilder sb = new StringBuilder();
            sb.append("failures=")
                    .append(failures.size())
                    .append(" byType=")
                    .append(missesByType)
                    .append(" flagged=")
                    .append(flaggedUnreachable.size())
                    .append(" envelopeUnreachable=")
                    .append(envelopeUnreachable.size())
                    .append('\n');
            int limit = Math.min(40, failures.size());
            for (int i = 0; i < limit; i++) {
                sb.append("  ").append(failures.get(i)).append('\n');
            }
            fail(sb.toString());
        }

        assertTrue(completed >= 193, "completed flights=" + completed);
        assertTrue(
                flaggedUnreachable.stream().anyMatch(s -> s.contains("@POLIX")),
                "expected POLIX unreachable flags, got " + flaggedUnreachable);
        assertTrue(
                flaggedUnreachable.stream().anyMatch(s -> s.contains("@KAMAT")),
                "expected KAMAT unreachable flags, got " + flaggedUnreachable);
        assertTrue(
                flaggedUnreachable.stream().anyMatch(s -> s.contains("LUBLAG@REGZA")),
                "expected LUBLAG@REGZA unreachable flag, got " + flaggedUnreachable);
        assertTrue(
                flaggedUnreachable.stream().noneMatch(s -> s.contains("SUPOKG@REGZA")),
                "SUPOKG@REGZA must not be flagged, got " + flaggedUnreachable);
    }

    private static String key(AltitudeConstraintSweepHarness.CaseSpec spec, String fix) {
        return spec.procedureId()
                + (spec.transitionId() != null ? "+" + spec.transitionId() : "")
                + "@"
                + fix;
    }
}
