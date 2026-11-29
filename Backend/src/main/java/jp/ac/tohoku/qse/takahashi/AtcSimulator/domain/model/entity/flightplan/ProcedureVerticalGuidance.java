package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.ProcedureVaConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.departure.InitialClimbGeometry;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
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
 * Reachability uses the actually flown path (optional VA initial climb, joining turn, then
 * fix-to-fix with geometric fly-by cuts), the start→cruise speed profile, and the same
 * acceptance bands as pass evaluation.
 */
public final class ProcedureVerticalGuidance {

    /**
     * Fly-by lead used only for just-in-time TOD timing so the aircraft is level by the
     * evaluation point. Reachability uses {@link #pathNmAlongActuallyFlown}, not this.
     */
    static final double TOD_FLYBY_LEAD_NM = 3.0;

    /**
     * Per intermediate fly-by fix on descent paths, path shortening from turn anticipation
     * (matches closest-approach timing vs fix-to-fix on STAR descents such as SUPOKG@REGZA).
     * Climb reachability does not use this; it models the VA leg and joining turn instead.
     */
    public static final double FLYBY_CORNER_CUT_NM = 0.135;

    /**
     * Extra path credited to JIT TOD after an at-or-below hold when the next hard level is an
     * AT, so shared STAR pairs do not descend in lockstep with a sub-1000 ft vertical offset.
     * Guidance only; never used for reachability. Not applied when the next hard level is
     * itself an at-or-below (would delay the ceiling capture).
     */
    static final double AT_OR_BELOW_HOLD_TOD_BIAS_NM = 2.0;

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
        return resolve(
                remainingWaypoints,
                position,
                cruiseAltitudeFt,
                maxClimbRateFpm,
                groundSpeedKt,
                holdAltitudeFt,
                false);
    }

    public static Resolution resolve(
            List<FlightPlanWaypoint> remainingWaypoints,
            AircraftPosition position,
            double cruiseAltitudeFt,
            double maxClimbRateFpm,
            double groundSpeedKt,
            Double holdAltitudeFt,
            boolean holdFromAtOrBelow) {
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
                    holdAltitudeFt,
                    holdFromAtOrBelow);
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
                    holdAltitudeFt,
                    holdFromAtOrBelow,
                    true);
            case VerticalConstraint.AtOrBelow(double altitudeFt) -> justInTimeLevel(
                    currentAlt,
                    altitudeFt,
                    hardLevels.isEmpty() ? 0.0 : hardLevels.get(0).pathNm(),
                    maxClimbRateFpm,
                    groundSpeedKt,
                    holdAltitudeFt,
                    holdFromAtOrBelow,
                    false);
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
                            holdAltitudeFt,
                            holdFromAtOrBelow,
                            false);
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
            Double holdAltitudeFt,
            boolean holdFromAtOrBelow) {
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
        boolean delayTod = nextHard.constraint() instanceof VerticalConstraint.At;
        return justInTimeLevel(
                currentAlt,
                nextHard.levelFt(),
                nextHard.pathNm(),
                maxClimbRateFpm,
                groundSpeedKt,
                holdAltitudeFt,
                holdFromAtOrBelow,
                delayTod);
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
            Double holdAltitudeFt,
            boolean holdFromAtOrBelow,
            boolean delayTodAfterAtOrBelowHold) {
        if (currentAlt < levelFt - 1.0) {
            return new Altitude(levelFt);
        }
        if (currentAlt > levelFt + 1.0) {
            double pathForTod = pathNm;
            if (delayTodAfterAtOrBelowHold
                    && holdFromAtOrBelow
                    && holdAltitudeFt != null
                    && holdAltitudeFt > levelFt + 1.0) {
                pathForTod += AT_OR_BELOW_HOLD_TOD_BIAS_NM;
            }
            double todPathNm = Math.max(0.0, pathForTod - TOD_FLYBY_LEAD_NM);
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
     * Seed unreachable flags from the start state along the actually flown path using the
     * speed schedule the aircraft will fly (start → cruise at {@code accelKtPerSec}).
     */
    public static Set<String> findUnreachableFixes(
            List<FlightPlanWaypoint> waypoints,
            AircraftPosition start,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec) {
        return findUnreachableFixes(
                waypoints,
                start,
                maxClimbRateFpm,
                startGroundSpeedKt,
                cruiseGroundSpeedKt,
                accelKtPerSec,
                null);
    }

    public static Set<String> findUnreachableFixes(
            List<FlightPlanWaypoint> waypoints,
            AircraftPosition start,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec,
            ProcedureVaConstraint va) {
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
            double pathNm = pathNmAlongActuallyFlown(
                    from,
                    waypoints,
                    i,
                    va,
                    startAlt,
                    maxClimbRateFpm,
                    startGroundSpeedKt,
                    cruiseGroundSpeedKt,
                    accelKtPerSec,
                    constraint);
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
                waypoints, start, maxClimbRateFpm, groundSpeedKt, groundSpeedKt, 3.0, null);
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
            case VerticalConstraint.AtOrAbove(double altitudeFt) -> {
                double floor = altitudeFt - REACHABILITY_AT_OR_BAND_FT;
                // Long SID climbs: arc/dry-run can sit ~150–300 ft above a max-rate miss.
                // Require a small cushion when the estimated path is long (>30 NM).
                double required = floor;
                if (startAltFt < altitudeFt && pathNmToFix > 30.0) {
                    required += 200.0;
                }
                yield maxAlt + 1e-6 >= required;
            }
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
     * Path length along the track the aircraft actually flies.
     *
     * <p>Climbs: VA initial leg to the published altitude, joining-turn arc onto the first
     * fix, then the raw fix-to-fix polyline (no corner cut — SIDs fly longer than the
     * shortened descent estimate). Descents: fix-to-fix shortened by
     * {@link #FLYBY_CORNER_CUT_NM} per intermediate fix (STAR closest-approach timing).
     */
    public static double pathNmAlongActuallyFlown(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double groundSpeedKt,
            VerticalConstraint constraint) {
        return pathNmAlongActuallyFlown(
                from,
                waypoints,
                toIndex,
                va,
                startAltFt,
                maxClimbRateFpm,
                groundSpeedKt,
                groundSpeedKt,
                3.0,
                constraint);
    }

    public static double pathNmAlongActuallyFlown(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec,
            VerticalConstraint constraint) {
        if (waypoints == null || toIndex < 0 || toIndex >= waypoints.size()) {
            return 0.0;
        }
        if (isDescentConstraint(startAltFt, constraint)) {
            return pathNmAlongFlown(from, waypoints, toIndex);
        }
        // SID climbs: polyline + half the rate-limited heading-change arcs (VA onto first
        // fix, then each subsequent turn). Matches measured flown distance on short SID
        // climbs; for long routes the dry-run path (start GS) trims zig-zag over-count.
        double arcEstimate = pathNmSidClimbArcEstimate(
                from, waypoints, toIndex, va, startAltFt, maxClimbRateFpm, startGroundSpeedKt);
        double dryRun = pathNmSidClimbDryRun(
                from,
                waypoints,
                toIndex,
                va,
                startAltFt,
                maxClimbRateFpm,
                startGroundSpeedKt,
                startGroundSpeedKt,
                accelKtPerSec);
        return Math.min(arcEstimate, dryRun);
    }

    static double pathNmSidClimbArcEstimate(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double groundSpeedKt) {
        double rawFromStart = pathNmAlong(from, waypoints, toIndex);
        if (va == null) {
            return rawFromStart;
        }
        double radiusNm = HoldingPatternGeometry.turnRadiusNm(Math.max(1.0, groundSpeedKt));
        double headingDeg = va.courseTrueDeg();
        FixPosition prev = from;
        if (startAltFt < va.atOrAboveAltitudeFt() - 1e-6) {
            double climbFt = va.atOrAboveAltitudeFt() - startAltFt;
            double minutes = climbFt / Math.max(1.0, maxClimbRateFpm);
            double vaNm = Math.max(0.0, groundSpeedKt) * minutes / 60.0;
            double[] release = GeodeticUtils.offsetPointNm(
                    from.latitude.toDouble(),
                    from.longitude.toDouble(),
                    va.courseTrueDeg(),
                    vaNm);
            prev = new FixPosition(new Latitude(release[0]), new Longitude(release[1]));
        }
        double turnArcNm = 0.0;
        for (int i = 0; i <= toIndex; i++) {
            FixPosition next = waypoints.get(i).getPosition();
            double brg = InitialClimbGeometry.bearingDeg(
                    prev.latitude.toDouble(),
                    prev.longitude.toDouble(),
                    next.latitude.toDouble(),
                    next.longitude.toDouble());
            turnArcNm += radiusNm * Math.toRadians(smallestHeadingDelta(headingDeg, brg));
            headingDeg = brg;
            prev = next;
        }
        return rawFromStart + 0.5 * turnArcNm;
    }

    /**
     * Elapsed minutes to the first fly-by of {@code waypoints[toIndex]} along the SID climb
     * track (VA then rate-limited turns) with the start→cruise speed schedule.
     */
    public static double minutesSidClimbDryRun(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec) {
        return sidClimbDryRun(
                        from,
                        waypoints,
                        toIndex,
                        va,
                        startAltFt,
                        maxClimbRateFpm,
                        startGroundSpeedKt,
                        cruiseGroundSpeedKt,
                        accelKtPerSec)
                .minutes();
    }

    static double pathNmSidClimbDryRun(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec) {
        return sidClimbDryRun(
                        from,
                        waypoints,
                        toIndex,
                        va,
                        startAltFt,
                        maxClimbRateFpm,
                        startGroundSpeedKt,
                        cruiseGroundSpeedKt,
                        accelKtPerSec)
                .pathNm();
    }

    private record SidClimbDryRun(double pathNm, double minutes) {}

    private static SidClimbDryRun sidClimbDryRun(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double startGroundSpeedKt,
            double cruiseGroundSpeedKt,
            double accelKtPerSec) {
        double gs = Math.max(1.0, startGroundSpeedKt);
        double cruise = Math.max(1.0, cruiseGroundSpeedKt);
        double accel = Math.max(1e-9, Math.abs(accelKtPerSec));
        double lat = from.latitude.toDouble();
        double lon = from.longitude.toDouble();
        double heading = va != null
                ? va.courseTrueDeg()
                : InitialClimbGeometry.bearingDeg(
                        lat,
                        lon,
                        waypoints.get(0).getPosition().latitude.toDouble(),
                        waypoints.get(0).getPosition().longitude.toDouble());
        double alt = startAltFt;
        boolean vaDone = va == null || alt >= va.atOrAboveAltitudeFt() - 1e-6;
        double pathNm = 0.0;
        int wpIndex = 0;
        double prevDist = Double.MAX_VALUE;
        for (int step = 0; step < 3600 && wpIndex <= toIndex; step++) {
            double turnRateDegPerSec = HoldingPatternGeometry.holdTurnRateDegPerSec(gs);
            double stepNm = gs / 3600.0;
            if (!vaDone) {
                alt += maxClimbRateFpm / 60.0;
                if (alt >= va.atOrAboveAltitudeFt() - 1e-6) {
                    vaDone = true;
                }
                double[] next = GeodeticUtils.offsetPointNm(lat, lon, heading, stepNm);
                lat = next[0];
                lon = next[1];
                pathNm += stepNm;
                if (gs < cruise) {
                    gs = Math.min(cruise, gs + accel);
                }
                continue;
            }
            FixPosition target = waypoints.get(wpIndex).getPosition();
            double brg = InitialClimbGeometry.bearingDeg(
                    lat, lon, target.latitude.toDouble(), target.longitude.toDouble());
            double delta = brg - heading;
            while (delta > 180.0) {
                delta -= 360.0;
            }
            while (delta < -180.0) {
                delta += 360.0;
            }
            if (Math.abs(delta) <= turnRateDegPerSec) {
                heading = brg;
            } else {
                heading = InitialClimbGeometry.normalizeHeading(
                        heading + Math.copySign(turnRateDegPerSec, delta));
            }
            double[] next = GeodeticUtils.offsetPointNm(lat, lon, heading, stepNm);
            lat = next[0];
            lon = next[1];
            pathNm += stepNm;
            double dist = GeodeticUtils.distanceToFix(
                    new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(alt)),
                    target);
            if (dist < 1.5 && dist > prevDist + 1e-9) {
                if (wpIndex == toIndex) {
                    return new SidClimbDryRun(pathNm, (step + 1) / 60.0);
                }
                wpIndex++;
                prevDist = Double.MAX_VALUE;
            } else {
                prevDist = dist;
            }
            if (gs < cruise) {
                gs = Math.min(cruise, gs + accel);
            }
        }
        return new SidClimbDryRun(pathNm, 3600.0 / 60.0);
    }

    /** Convenience when the constraint is already known to be a descent (STAR). */
    public static double pathNmAlongActuallyFlown(
            FixPosition from,
            List<FlightPlanWaypoint> waypoints,
            int toIndex,
            ProcedureVaConstraint va,
            double startAltFt,
            double maxClimbRateFpm,
            double groundSpeedKt) {
        VerticalConstraint constraint = new VerticalConstraint.None();
        if (waypoints != null && toIndex >= 0 && toIndex < waypoints.size()) {
            constraint = VerticalConstraints.fromFlightPlanWaypoint(waypoints.get(toIndex));
        }
        return pathNmAlongActuallyFlown(
                from, waypoints, toIndex, va, startAltFt, maxClimbRateFpm, groundSpeedKt, constraint);
    }

    private static boolean isDescentConstraint(double startAltFt, VerticalConstraint constraint) {
        return switch (constraint) {
            case VerticalConstraint.None n -> false;
            case VerticalConstraint.At(double altitudeFt) -> startAltFt > altitudeFt + 1.0;
            case VerticalConstraint.AtOrAbove(double altitudeFt) -> startAltFt > altitudeFt + 1.0;
            case VerticalConstraint.AtOrBelow(double altitudeFt) -> startAltFt > altitudeFt + 1.0;
            case VerticalConstraint.Window(double minFt, double maxFt) -> startAltFt > maxFt + 1.0;
        };
    }

    /**
     * Fix-to-fix path shortened by fly-by corner cuts at each intermediate waypoint before
     * {@code toIndex}. Used for descent reachability (e.g. SUPOKG@REGZA).
     */
    public static double pathNmAlongFlown(
            FixPosition from, List<FlightPlanWaypoint> waypoints, int toIndex) {
        double raw = pathNmAlong(from, waypoints, toIndex);
        if (toIndex <= 0) {
            return raw;
        }
        return Math.max(0.0, raw - toIndex * FLYBY_CORNER_CUT_NM);
    }

    private static double smallestHeadingDelta(double leftDeg, double rightDeg) {
        double delta = Math.abs(
                InitialClimbGeometry.normalizeHeading(leftDeg)
                        - InitialClimbGeometry.normalizeHeading(rightDeg));
        return Math.min(delta, 360.0 - delta);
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
