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
 * it. Climb is capped by the next AT / at-or-below ahead so a later hard level is not overrun.
 * Reachability uses the flown-path estimate (fix-to-fix with fly-by corner cuts at intermediate
 * fixes), the start→cruise speed profile, and the same acceptance bands as pass evaluation.
 */
public final class ProcedureVerticalGuidance {

    /**
     * Fly-by lead used only for just-in-time TOD timing so the aircraft is level by the
     * evaluation point. Reachability uses {@link #pathNmAlongFlown} (corner cuts), not this.
     */
    static final double TOD_FLYBY_LEAD_NM = 3.0;

    /**
     * Per intermediate fly-by fix, path shortening from turn anticipation (matches closest-
     * approach timing vs fix-to-fix polyline on STAR descents such as SUPOKG@REGZA).
     */
    public static final double FLYBY_CORNER_CUT_NM = 0.135;

    /** Matches published AT / window acceptance (±100 ft). */
    public static final double REACHABILITY_AT_BAND_FT = 100.0;

    /** Matches published at-or-above / at-or-below acceptance (50 ft one-sided). */
    public static final double REACHABILITY_AT_OR_BAND_FT = 50.0;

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
        // Climb floors from at-or-above / window mins only — AT levels cap climb separately.
        double climbFloorFt = cruiseAltitudeFt;
        Double climbCapFt = null;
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
                    if (climbCapFt == null) {
                        climbCapFt = atFt;
                    }
                    hardLevels.add(new HardLevel(wp.getFixName(), atFt, nmAlong, constraint));
                }
                case VerticalConstraint.AtOrBelow(double ceilingFt) -> {
                    if (climbCapFt == null) {
                        climbCapFt = ceilingFt;
                    }
                    hardLevels.add(new HardLevel(wp.getFixName(), ceilingFt, nmAlong, constraint));
                }
                case VerticalConstraint.Window(double minFt, double maxFt) -> {
                    climbFloorFt = Math.max(climbFloorFt, minFt);
                    if (climbCapFt == null) {
                        climbCapFt = maxFt;
                    }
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
                    climbCapFt,
                    hardLevels,
                    maxClimbRateFpm,
                    groundSpeedKt,
                    holdAltitudeFt);
            case VerticalConstraint.AtOrAbove(double floorFt) -> {
                double targetFt = Math.max(climbFloorFt, floorFt);
                if (climbCapFt != null) {
                    // Cap climb at the next AT / at-or-below (e.g. LEWIS after BRUCE).
                    targetFt = Math.min(targetFt, climbCapFt);
                    if (currentAlt > climbCapFt + 1.0) {
                        targetFt = climbCapFt;
                    }
                } else if (currentAlt >= floorFt) {
                    targetFt = Math.max(currentAlt, targetFt);
                }
                yield new Altitude(targetFt);
            }
            case VerticalConstraint.At(double altitudeFt) -> justInTimeLevel(
                    currentAlt,
                    altitudeFt,
                    hardLevels.isEmpty() ? 0.0 : hardLevels.get(0).pathNm(),
                    maxClimbRateFpm,
                    groundSpeedKt,
                    holdAltitudeFt);
            case VerticalConstraint.AtOrBelow(double altitudeFt) -> justInTimeLevel(
                    currentAlt,
                    altitudeFt,
                    hardLevels.isEmpty() ? 0.0 : hardLevels.get(0).pathNm(),
                    maxClimbRateFpm,
                    groundSpeedKt,
                    holdAltitudeFt);
            case VerticalConstraint.Window(double minFt, double maxFt) -> {
                if (currentAlt < minFt) {
                    yield new Altitude(minFt);
                }
                if (currentAlt > maxFt) {
                    yield justInTimeLevel(
                            currentAlt,
                            maxFt,
                            hardLevels.isEmpty() ? 0.0 : hardLevels.get(0).pathNm(),
                            maxClimbRateFpm,
                            groundSpeedKt,
                            holdAltitudeFt);
                }
                yield new Altitude(currentAlt);
            }
        };

        return new Resolution(target, Set.of());
    }

    private static Altitude resolveUnconstrainedNext(
            double currentAlt,
            double cruiseAltitudeFt,
            double climbFloorFt,
            Double climbCapFt,
            List<HardLevel> hardLevels,
            double maxClimbRateFpm,
            double groundSpeedKt,
            Double holdAltitudeFt) {
        if (climbFloorFt > cruiseAltitudeFt && currentAlt < climbFloorFt) {
            double climbTarget = climbFloorFt;
            if (climbCapFt != null) {
                climbTarget = Math.min(climbTarget, climbCapFt);
            }
            return new Altitude(climbTarget);
        }
        if (hardLevels.isEmpty()) {
            double cruiseTarget = cruiseAltitudeFt;
            if (climbCapFt != null) {
                cruiseTarget = Math.min(cruiseTarget, climbCapFt);
            }
            return new Altitude(cruiseTarget);
        }

        HardLevel nextHard = hardLevels.get(0);
        return justInTimeLevel(
                currentAlt,
                nextHard.levelFt(),
                nextHard.pathNm(),
                maxClimbRateFpm,
                groundSpeedKt,
                holdAltitudeFt);
    }

    /**
     * Climb immediately when below a hard level; when above, hold until just-in-time TOD.
     */
    private static Altitude justInTimeLevel(
            double currentAlt,
            double levelFt,
            double pathNm,
            double maxClimbRateFpm,
            double groundSpeedKt,
            Double holdAltitudeFt) {
        if (currentAlt < levelFt - 1.0) {
            return new Altitude(levelFt);
        }
        if (currentAlt > levelFt + 1.0) {
            double todPathNm = Math.max(0.0, pathNm - TOD_FLYBY_LEAD_NM);
            double minutes = minutesToCoverNm(todPathNm, groundSpeedKt);
            double need = currentAlt - levelFt;
            if (minutes <= 0 || need / minutes >= maxClimbRateFpm) {
                return new Altitude(levelFt);
            }
            if (holdAltitudeFt != null && currentAlt < holdAltitudeFt - 1.0) {
                return new Altitude(levelFt);
            }
            if (holdAltitudeFt != null && holdAltitudeFt > levelFt) {
                return new Altitude(holdAltitudeFt);
            }
            return new Altitude(currentAlt);
        }
        return new Altitude(levelFt);
    }

    /**
     * Seed unreachable flags from the start state along the full assigned path using the
     * speed schedule the aircraft will fly (start → cruise at {@code accelKtPerSec}).
     */
    public static Set<String> findUnreachableFixes(
            List<FlightPlanWaypoint> waypoints,
            AircraftPosition start,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec) {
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
            double pathNm = pathNmAlongFlown(from, waypoints, i);
            if (!isReachableFromStart(
                    startAlt,
                    pathNm,
                    startGroundSpeedKt,
                    cruiseGroundSpeedKt,
                    accelKtPerSec,
                    maxClimbRateFpm,
                    constraint)) {
                unreachable.add(wp.getFixName());
            }
        }
        return unreachable;
    }

    /** Constant-GS convenience (tests); still applies acceptance bands. */
    public static Set<String> findUnreachableFixes(
            List<FlightPlanWaypoint> waypoints,
            AircraftPosition start,
            double maxClimbRateFpm,
            double groundSpeedKt) {
        return findUnreachableFixes(
                waypoints, start, maxClimbRateFpm, groundSpeedKt, groundSpeedKt, 3.0);
    }

    private static double minutesToCoverNm(double nm, double groundSpeedKt) {
        if (nm <= 0) {
            return 0.0;
        }
        return (nm / Math.max(1.0, groundSpeedKt)) * 60.0;
    }

    /**
     * Minutes to cover {@code pathNm} while ground speed moves from {@code startGsKt} toward
     * {@code cruiseGsKt} at {@code accelKtPerSec}, then holds cruise.
     */
    public static double minutesAlongSpeedProfile(
            double pathNm, double startGsKt, double cruiseGsKt, double accelKtPerSec) {
        if (pathNm <= 0) {
            return 0.0;
        }
        double v0 = Math.max(1.0, startGsKt);
        double v1 = Math.max(1.0, cruiseGsKt);
        double a = Math.max(1e-9, Math.abs(accelKtPerSec));
        if (Math.abs(v1 - v0) < 1e-6) {
            return minutesToCoverNm(pathNm, v0);
        }
        double signedA = v1 >= v0 ? a : -a;
        double tAccSec = Math.abs(v1 - v0) / a;
        double distAccNm = (v0 * tAccSec + 0.5 * signedA * tAccSec * tAccSec) / 3600.0;
        if (distAccNm >= pathNm) {
            return secondsToCoverNmWhileAccelerating(pathNm, v0, signedA) / 60.0;
        }
        double tCruiseSec = ((pathNm - distAccNm) / v1) * 3600.0;
        return (tAccSec + tCruiseSec) / 60.0;
    }

    private static double secondsToCoverNmWhileAccelerating(double pathNm, double v0, double signedA) {
        // pathNm = (v0*t + 0.5*signedA*t^2) / 3600
        double target = pathNm * 3600.0;
        if (Math.abs(signedA) < 1e-12) {
            return target / Math.max(1.0, v0);
        }
        double disc = v0 * v0 + 2.0 * signedA * target;
        if (disc < 0) {
            return target / Math.max(1.0, v0);
        }
        double sqrt = Math.sqrt(disc);
        double t1 = (-v0 + sqrt) / signedA;
        double t2 = (-v0 - sqrt) / signedA;
        if (t1 > 0 && (v0 + signedA * t1) > 0) {
            return t1;
        }
        if (t2 > 0 && (v0 + signedA * t2) > 0) {
            return t2;
        }
        return Math.max(t1, t2);
    }

    /**
     * Reachability with constant ground speed and acceptance bands (AT ±100, at-or ±50).
     */
    public static boolean isReachableFromStart(
            double startAltFt,
            double pathNmToFix,
            double groundSpeedKt,
            double maxClimbRateFpm,
            VerticalConstraint constraint) {
        return isReachableFromStart(
                startAltFt,
                pathNmToFix,
                groundSpeedKt,
                groundSpeedKt,
                3.0,
                maxClimbRateFpm,
                constraint);
    }

    /**
     * Reachability along {@code pathNmToFix} with the start→cruise speed profile. A constraint
     * is reachable when some altitude inside its acceptance band lies between the min and max
     * altitudes achievable at max rate over that path time.
     */
    public static boolean isReachableFromStart(
            double startAltFt,
            double pathNmToFix,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec,
            double maxClimbRateFpm,
            VerticalConstraint constraint) {
        double minutes = minutesAlongSpeedProfile(
                pathNmToFix, startGroundSpeedKt, cruiseGroundSpeedKt, accelKtPerSec);
        double maxChange = maxClimbRateFpm * minutes;
        double minAlt = startAltFt - maxChange;
        double maxAlt = startAltFt + maxChange;
        return switch (constraint) {
            case VerticalConstraint.None n -> true;
            case VerticalConstraint.At(double altitudeFt) ->
                    minAlt <= altitudeFt + REACHABILITY_AT_BAND_FT + 1e-6
                            && maxAlt >= altitudeFt - REACHABILITY_AT_BAND_FT - 1e-6;
            case VerticalConstraint.AtOrAbove(double altitudeFt) ->
                    maxAlt + 1e-6 >= altitudeFt - REACHABILITY_AT_OR_BAND_FT;
            case VerticalConstraint.AtOrBelow(double altitudeFt) ->
                    minAlt - 1e-6 <= altitudeFt + REACHABILITY_AT_OR_BAND_FT;
            case VerticalConstraint.Window(double minFt, double maxFt) ->
                    minAlt <= maxFt + REACHABILITY_AT_BAND_FT + 1e-6
                            && maxAlt >= minFt - REACHABILITY_AT_BAND_FT - 1e-6;
        };
    }

    /** Lowest altitude achievable from {@code startAltFt} over the speed-profile path time. */
    public static double descentFloorFt(
            double startAltFt,
            double pathNmToFix,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec,
            double maxClimbRateFpm) {
        double minutes = minutesAlongSpeedProfile(
                pathNmToFix, startGroundSpeedKt, cruiseGroundSpeedKt, accelKtPerSec);
        return startAltFt - maxClimbRateFpm * minutes;
    }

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

    /**
     * Fix-to-fix path shortened by fly-by corner cuts at each intermediate waypoint before
     * {@code toIndex}. Matches closest-approach timing on the actually flown track better than
     * the raw polyline (e.g. AA657 before REGZA).
     */
    public static double pathNmAlongFlown(
            FixPosition from, List<FlightPlanWaypoint> waypoints, int toIndex) {
        double raw = pathNmAlong(from, waypoints, toIndex);
        if (toIndex <= 0) {
            return raw;
        }
        return Math.max(0.0, raw - toIndex * FLYBY_CORNER_CUT_NM);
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
