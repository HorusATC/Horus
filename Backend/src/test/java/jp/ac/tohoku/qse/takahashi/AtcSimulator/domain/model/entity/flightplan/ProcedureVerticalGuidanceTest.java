package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;

class ProcedureVerticalGuidanceTest {

    private static FlightPlanWaypoint wp(
            String name, double lat, double lon, AltitudeConstraint c, Integer alt) {
        return new FlightPlanWaypoint(
                name,
                new FixPosition(new Latitude(lat), new Longitude(lon)),
                alt != null ? new Altitude(alt) : null,
                null,
                c,
                WaypointAction.CONTINUE);
    }

    @Test
    void unconstrainedNextHoldsPublishedLevelInsteadOfClimbingToCruise() {
        // After CIVIC AT 7000: TT462/463/464 unconstrained, EPSON AT 7000 — hold 7000, not cruise.
        List<FlightPlanWaypoint> remaining = List.of(
                wp("TT462", 35.10, 139.70, AltitudeConstraint.NONE, null),
                wp("TT463", 35.12, 139.72, AltitudeConstraint.NONE, null),
                wp("TT464", 35.14, 139.74, AltitudeConstraint.NONE, null),
                wp("EPSON", 35.16, 139.76, AltitudeConstraint.AT, 7000));
        AircraftPosition here =
                new AircraftPosition(new Latitude(35.10), new Longitude(139.70), new Altitude(7000));
        var resolution = ProcedureVerticalGuidance.resolve(remaining, here, 16000, 1640, 260, 7000.0);
        assertEquals(7000, resolution.targetAltitude().toDouble(), 0.01);
    }

    @Test
    void justInTimeTodHoldsHighWhenSpareRateRemains() {
        // Far AT 7000 with long path — hold present altitude until TOD.
        List<FlightPlanWaypoint> remaining = List.of(
                wp("A", 35.00, 139.00, AltitudeConstraint.NONE, null),
                wp("B", 35.50, 139.50, AltitudeConstraint.NONE, null),
                wp("C", 36.00, 140.00, AltitudeConstraint.AT, 7000));
        AircraftPosition here =
                new AircraftPosition(new Latitude(35.00), new Longitude(139.00), new Altitude(16000));
        var resolution = ProcedureVerticalGuidance.resolve(remaining, here, 16000, 1640, 280, null);
        assertEquals(16000, resolution.targetAltitude().toDouble(), 0.01);
    }

    @Test
    void holdPrefersLastPublishedAtOverSlightOvershoot() {
        List<FlightPlanWaypoint> remaining = List.of(
                wp("TT460", 35.10, 139.70, AltitudeConstraint.NONE, null),
                wp("CIVIC", 35.40, 139.90, AltitudeConstraint.AT, 7000));
        AircraftPosition here =
                new AircraftPosition(new Latitude(35.10), new Longitude(139.70), new Altitude(11151));
        var resolution = ProcedureVerticalGuidance.resolve(remaining, here, 17000, 1640, 260, 11000.0);
        assertEquals(11000, resolution.targetAltitude().toDouble(), 0.01);
    }

    @Test
    void findUnreachableUsesFlownPathWithoutTodLeadSubtraction() {
        List<FlightPlanWaypoint> wps = List.of(
                wp("NEAR", 35.01, 139.01, AltitudeConstraint.AT, 9900));
        AircraftPosition start =
                new AircraftPosition(new Latitude(35.00), new Longitude(139.00), new Altitude(10000));
        // ~1.2 NM path — reachable at 280 kt / 1640 fpm; TOD lead −3 NM would wrongly flag.
        assertTrue(ProcedureVerticalGuidance.findUnreachableFixes(wps, start, 1640, 280).isEmpty());
    }

    @Test
    void flownPathAppliesCornerCutAtIntermediateFixes() {
        List<FlightPlanWaypoint> wps = List.of(
                wp("A", 35.10, 139.10, AltitudeConstraint.NONE, null),
                wp("B", 35.20, 139.20, AltitudeConstraint.NONE, null),
                wp("C", 35.30, 139.30, AltitudeConstraint.AT, 8000));
        FixPosition from = new FixPosition(new Latitude(35.00), new Longitude(139.00));
        double raw = ProcedureVerticalGuidance.pathNmAlong(from, wps, 2);
        double flown = ProcedureVerticalGuidance.pathNmAlongFlown(from, wps, 2);
        assertEquals(raw - 2 * ProcedureVerticalGuidance.FLYBY_CORNER_CUT_NM, flown, 1e-9);
    }

    @Test
    void atOrBelowHoldDelaysNextHardAtTod() {
        List<FlightPlanWaypoint> remaining = List.of(
                wp("TT460", 35.10, 139.70, AltitudeConstraint.NONE, null),
                wp("COACH", 35.40, 139.90, AltitudeConstraint.AT, 7000));
        AircraftPosition here =
                new AircraftPosition(new Latitude(35.10), new Longitude(139.70), new Altitude(11000));
        var withoutBias =
                ProcedureVerticalGuidance.resolve(remaining, here, 17000, 1640, 270, 11000.0, false);
        var withBias =
                ProcedureVerticalGuidance.resolve(remaining, here, 17000, 1640, 270, 11000.0, true);
        // Without bias the long hold may already be at TOD; with bias must keep the hold.
        assertEquals(11000, withBias.targetAltitude().toDouble(), 0.01);
        assertTrue(
                withBias.targetAltitude().toDouble() >= withoutBias.targetAltitude().toDouble() - 1e-6);
    }

    @Test
    void climbCapsAtNextAtAheadOfAtOrAbove() {
        // BRUCE at-or-above 15000 with LEWIS AT 17000 and later at-or-above 25000 ahead.
        List<FlightPlanWaypoint> remaining = List.of(
                wp("BRUCE", 35.20, 139.20, AltitudeConstraint.AT_OR_ABOVE, 15000),
                wp("LEWIS", 35.40, 139.40, AltitudeConstraint.AT, 17000),
                wp("INUBO", 35.80, 139.80, AltitudeConstraint.AT_OR_ABOVE, 25000));
        AircraftPosition here =
                new AircraftPosition(new Latitude(35.10), new Longitude(139.10), new Altitude(12000));
        var resolution = ProcedureVerticalGuidance.resolve(remaining, here, 25000, 1640, 280, null);
        assertEquals(17000, resolution.targetAltitude().toDouble(), 0.01);
    }

    @Test
    void envelopeUsesFlownPathDistance() {
        assertTrue(ProcedureVerticalGuidance.isReachableFromStart(
                10000,
                1.2,
                280,
                1640,
                new VerticalConstraint.At(9900)));
        assertFalse(ProcedureVerticalGuidance.isReachableFromStart(
                16000,
                0.5,
                280,
                1640,
                new VerticalConstraint.At(15000)));
    }

    @Test
    void reachabilityUsesAcceptanceBandAndSpeedProfile() {
        // Fix-to-fix ~20.2 NM is inside ±100; flown-path (~19.97) is outside — flag SUPOKG.
        assertTrue(ProcedureVerticalGuidance.isReachableFromStart(
                16000,
                20.24,
                280,
                250,
                3.0,
                1640,
                new VerticalConstraint.At(8000)));
        assertFalse(ProcedureVerticalGuidance.isReachableFromStart(
                16000,
                19.97,
                280,
                250,
                3.0,
                1640,
                new VerticalConstraint.At(8000)));
        // LUBLAG-like: ~15.9 NM — floor ~9740 outside ±100.
        assertFalse(ProcedureVerticalGuidance.isReachableFromStart(
                16000,
                15.96,
                280,
                250,
                3.0,
                1640,
                new VerticalConstraint.At(8000)));
    }
}
