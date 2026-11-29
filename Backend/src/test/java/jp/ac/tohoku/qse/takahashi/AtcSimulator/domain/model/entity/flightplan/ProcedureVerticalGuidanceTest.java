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
    void findUnreachableUsesFullPathWithoutFlyBySubtraction() {
        List<FlightPlanWaypoint> wps = List.of(
                wp("NEAR", 35.01, 139.01, AltitudeConstraint.AT, 9900));
        AircraftPosition start =
                new AircraftPosition(new Latitude(35.00), new Longitude(139.00), new Altitude(10000));
        // ~1.2 NM path — reachable at 280 kt / 1640 fpm; would look unreachable with −1.5 NM.
        assertTrue(ProcedureVerticalGuidance.findUnreachableFixes(wps, start, 1640, 280).isEmpty());
    }

    @Test
    void envelopeUsesFullPathDistanceWithoutFlyBySubtraction() {
        // Short path that would look unreachable if 1.5 NM were subtracted.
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
        // SUPOKG-like: ~20.2 NM, 280→250 at 3 kt/s, AT 8000 from 16000 — floor ~8050 inside ±100.
        assertTrue(ProcedureVerticalGuidance.isReachableFromStart(
                16000,
                20.24,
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
