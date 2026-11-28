package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

/**
 * Look-ahead vertical targeting for procedure-assigned aircraft.
 *
 * <p>Climb continues through unconstrained fixes toward clearance / later at-or-above floors.
 * When the next fix is unconstrained but a later AT / at-or-below / window lies ahead, the
 * aircraft holds level (or climbs toward that level) instead of falling back to cruise.
 * Descent uses just-in-time TOD: start down only when remaining path time at max rate requires
 * it (never from t=0 toward a distant AT while spare rate remains). Reachability flags use full
 * path distance to the fix (no fly-by distance subtraction) and are seeded from the start state.
 */
public final class ProcedureVerticalGuidance {

    /**
     * Fly-by lead used only for just-in-time TOD timing so the aircraft is level by the
     * evaluation point. Reachability flags always use full path distance (no subtraction).
     */
    static final double TOD_FLYBY_LEAD_NM = 3.0;

    private ProcedureVerticalGuidance() {}

    public record Resolution(Altitude targetAltitude, Set<String> newlyUnreachableFixes) {}

    public record HardLevel(String fixName, double levelFt, double pathNm, VerticalConstraint constraint) {}

    public static Resolution resolve(
            List<FlightPlanWaypoint> remainingWaypoints,
            AircraftPosition position,
            double cruiseAltitudeFt,
            double maxClimbRateFpm,
            double groundSpeedKt,
            Double holdAltitudeFt) {
        if (remainingWaypoints == null || remainingWaypoints.isEmpty()) {
            return new Resolution(new Altitude(cruiseAltitudeFt), Set.of());
        }

        double currentAlt = position.altitude.toDouble();
        double climbFloorFt = cruiseAltitudeFt;
        List<HardLevel> hardLevels = new ArrayList<>();
        double nmAlong = 0.0;
        FixPosition prev = new FixPosition(position.latitude, position.longitude);

        for (FlightPlanWaypoint wp : remainingWaypoints) {
            nmAlong += GeodeticUtils.distanceToFix(
                    new AircraftPosition(prev.latitude, prev.longitude, position.altitude),
                    wp.getPosition());
            prev = wp.getPosition();

            VerticalConstraint constraint = VerticalConstraints.fromFlightPlanWaypoint(wp);
            switch (constraint) {
                case VerticalConstraint.None n -> {
                }
                case VerticalConstraint.AtOrAbove(double floorFt) -> {
                    climbFloorFt = Math.max(climbFloorFt, floorFt);
                }
                case VerticalConstraint.At(double atFt) -> {
                    climbFloorFt = Math.max(climbFloorFt, atFt);
                    hardLevels.add(new HardLevel(wp.getFixName(), atFt, nmAlong, constraint));
                }
                case VerticalConstraint.AtOrBelow(double ceilingFt) -> {
                    hardLevels.add(new HardLevel(wp.getFixName(), ceilingFt, nmAlong, constraint));
                }
                case VerticalConstraint.Window(double minFt, double maxFt) -> {
                    climbFloorFt = Math.max(climbFloorFt, minFt);
                    double level = currentAlt > maxFt ? maxFt : minFt;
                    hardLevels.add(new HardLevel(wp.getFixName(), level, nmAlong, constraint));
                }
            }
        }

        FlightPlanWaypoint next = remainingWaypoints.get(0);
        VerticalConstraint nextConstraint = VerticalConstraints.fromFlightPlanWaypoint(next);
        Altitude target = switch (nextConstraint) {
            case VerticalConstraint.None n -> resolveUnconstrainedNext(
                    currentAlt,
                    cruiseAltitudeFt,
                    climbFloorFt,
                    hardLevels,
                    maxClimbRateFpm,
                    groundSpeedKt,
                    holdAltitudeFt);
            case VerticalConstraint.AtOrAbove(double floorFt) -> {
                double targetFt = Math.max(climbFloorFt, floorFt);
                if (currentAlt >= floorFt) {
                    // Keep climbing toward later floors / clearance; do not sink.
                    targetFt = Math.max(currentAlt, targetFt);
                }
                yield new Altitude(targetFt);
            }
            case VerticalConstraint.At(double altitudeFt) -> new Altitude(altitudeFt);
            case VerticalConstraint.AtOrBelow(double altitudeFt) -> new Altitude(altitudeFt);
            case VerticalConstraint.Window(double minFt, double maxFt) -> {
                if (currentAlt < minFt) {
                    yield new Altitude(minFt);
                }
                if (currentAlt > maxFt) {
                    yield new Altitude(maxFt);
                }
                yield new Altitude(currentAlt);
            }
        };

        // Mid-flight resolve does not re-flag: shrinking remaining distance after fly-by
        // shortcuts false-flags envelope-reachable ATs (e.g. AVEEY). Flags are seeded at
        // assign from the full start-state path and maintained at waypoint pass.
        return new Resolution(target, Set.of());
    }

    /**
     * Next fix has no constraint. Prefer climb continuation, else hold / JIT-descend toward
     * the next hard level — never climb away to a lower cruise between published levels.
     */
    private static Altitude resolveUnconstrainedNext(
            double currentAlt,
            double cruiseAltitudeFt,
            double climbFloorFt,
            List<HardLevel> hardLevels,
            double maxClimbRateFpm,
            double groundSpeedKt,
            Double holdAltitudeFt) {
        if (climbFloorFt > cruiseAltitudeFt && currentAlt < climbFloorFt) {
            return new Altitude(climbFloorFt);
        }
        if (hardLevels.isEmpty()) {
            return new Altitude(cruiseAltitudeFt);
        }

        HardLevel nextHard = hardLevels.get(0);
        double level = nextHard.levelFt();
        if (currentAlt < level - 1.0) {
            return new Altitude(level);
        }
        if (currentAlt > level + 1.0) {
            // TOD uses path to the fly-by evaluation point so AT / at-or-below meet at pass.
            double todPathNm = Math.max(0.0, nextHard.pathNm() - TOD_FLYBY_LEAD_NM);
            double minutes = minutesToCoverNm(todPathNm, groundSpeedKt);
            double need = currentAlt - level;
            // Just-in-time TOD: descend only when remaining path time at max rate requires it.
            if (minutes <= 0 || need / minutes >= maxClimbRateFpm) {
                return new Altitude(level);
            }
            // Spare rate — hold last published AT/ceiling (not a slight overshoot above it).
            if (holdAltitudeFt != null && holdAltitudeFt > level) {
                return new Altitude(holdAltitudeFt);
            }
            return new Altitude(currentAlt);
        }
        // Already on the published level — hold it through unconstrained fixes.
        return new Altitude(level);
    }

    /**
     * Seed unreachable flags from the start state along the full assigned path.
     * Uses full path distance (no fly-by subtraction). Prefer the faster of current /
     * cruise ground speed so climb envelopes stay conservative after SID acceleration.
     */
    public static Set<String> findUnreachableFixes(
            List<FlightPlanWaypoint> waypoints,
            AircraftPosition start,
            double maxClimbRateFpm,
            double groundSpeedKt) {
        Set<String> unreachable = new LinkedHashSet<>();
        if (waypoints == null || waypoints.isEmpty() || start == null) {
            return unreachable;
        }
        double startAlt = start.altitude.toDouble();
        FixPosition from = new FixPosition(start.latitude, start.longitude);
        for (int i = 0; i < waypoints.size(); i++) {
            FlightPlanWaypoint wp = waypoints.get(i);
            if (!wp.hasAltitudeConstraint()) {
                continue;
            }
            VerticalConstraint constraint = VerticalConstraints.fromFlightPlanWaypoint(wp);
            if (constraint instanceof VerticalConstraint.None) {
                continue;
            }
            double pathNm = pathNmAlong(from, waypoints, i);
            if (!isReachableFromStart(startAlt, pathNm, groundSpeedKt, maxClimbRateFpm, constraint)) {
                unreachable.add(wp.getFixName());
            }
        }
        return unreachable;
    }

    private static double minutesToCoverNm(double nm, double groundSpeedKt) {
        if (nm <= 0) {
            return 0.0;
        }
        return (nm / Math.max(1.0, groundSpeedKt)) * 60.0;
    }

    /**
     * Independent start-state reachability envelope: path distance along remaining fixes at
     * constant ground speed and {@code maxClimbRateFpm}. No fly-by distance subtraction.
     */
    public static boolean isReachableFromStart(
            double startAltFt,
            double pathNmToFix,
            double groundSpeedKt,
            double maxClimbRateFpm,
            VerticalConstraint constraint) {
        double minutes = minutesToCoverNm(pathNmToFix, groundSpeedKt);
        double maxChange = maxClimbRateFpm * minutes;
        return switch (constraint) {
            case VerticalConstraint.None n -> true;
            case VerticalConstraint.At(double altitudeFt) ->
                    Math.abs(altitudeFt - startAltFt) <= maxChange + 1e-6;
            case VerticalConstraint.AtOrAbove(double altitudeFt) ->
                    startAltFt >= altitudeFt || (altitudeFt - startAltFt) <= maxChange + 1e-6;
            case VerticalConstraint.AtOrBelow(double altitudeFt) ->
                    startAltFt <= altitudeFt || (startAltFt - altitudeFt) <= maxChange + 1e-6;
            case VerticalConstraint.Window(double minFt, double maxFt) -> {
                if (startAltFt < minFt) {
                    yield (minFt - startAltFt) <= maxChange + 1e-6;
                }
                if (startAltFt > maxFt) {
                    yield (startAltFt - maxFt) <= maxChange + 1e-6;
                }
                yield true;
            }
        };
    }

    /** Path NM from {@code from} along {@code waypoints} inclusive of {@code toIndex}. */
    public static double pathNmAlong(FixPosition from, List<FlightPlanWaypoint> waypoints, int toIndex) {
        if (waypoints == null || toIndex < 0 || toIndex >= waypoints.size()) {
            return 0.0;
        }
        double nm = 0.0;
        FixPosition prev = from;
        for (int i = 0; i <= toIndex; i++) {
            FixPosition next = waypoints.get(i).getPosition();
            nm += GeodeticUtils.distanceToFix(
                    new AircraftPosition(prev.latitude, prev.longitude, new Altitude(0)), next);
            prev = next;
        }
        return nm;
    }

    public static List<FlightPlanWaypoint> remainingFrom(FlightPlan plan, int currentIndex) {
        if (plan == null || plan.getWaypoints().isEmpty()) {
            return List.of();
        }
        List<FlightPlanWaypoint> all = plan.getWaypoints();
        int from = Math.max(0, Math.min(currentIndex, all.size()));
        if (from >= all.size()) {
            return List.of();
        }
        return new ArrayList<>(all.subList(from, all.size()));
    }
}
