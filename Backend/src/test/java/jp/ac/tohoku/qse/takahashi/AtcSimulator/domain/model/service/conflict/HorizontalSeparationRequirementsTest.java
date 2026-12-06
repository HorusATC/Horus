package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftBase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.behavior.FixedWingFlightBehavior;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.characteristics.AircraftCharacteristics;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.WakeTurbulenceCategory;

class HorizontalSeparationRequirementsTest {

    @Test
    void wakeTableHeavyToLight() {
        assertEquals(6.0, HorizontalSeparationRequirements.wakeSeparationTableNm(
                WakeTurbulenceCategory.HEAVY, WakeTurbulenceCategory.LIGHT));
    }

    @Test
    void wakeTableSuperToHeavyMediumLight() {
        assertEquals(5.0, HorizontalSeparationRequirements.wakeSeparationTableNm(
                WakeTurbulenceCategory.SUPER, WakeTurbulenceCategory.HEAVY));
        assertEquals(7.0, HorizontalSeparationRequirements.wakeSeparationTableNm(
                WakeTurbulenceCategory.SUPER, WakeTurbulenceCategory.MEDIUM));
        assertEquals(8.0, HorizontalSeparationRequirements.wakeSeparationTableNm(
                WakeTurbulenceCategory.SUPER, WakeTurbulenceCategory.LIGHT));
    }

    @Test
    void terminalAreaPairUsesThreeNmWhenNoWake() {
        AircraftBase a1 = aircraftAt(35.55, 139.78, "B738", 90);
        AircraftBase a2 = aircraftAt(35.56, 139.79, "B738", 90);
        assertEquals(3.0, HorizontalSeparationRequirements.requiredHorizontalSeparationNm(a1, a2), 0.01);
        AppliedHorizontalSeparation applied = HorizontalSeparationRequirements.resolve(a1, a2);
        assertEquals(HorizontalMinimumKind.TERMINAL, applied.kind());
        assertNull(applied.wakeLeaderCategory());
    }

    @Test
    void enroutePairUsesFiveNmWhenNoWake() {
        AircraftBase a1 = aircraftAt(36.5, 141.0, "B738", 90);
        AircraftBase a2 = aircraftAt(36.51, 141.01, "B738", 90);
        assertEquals(5.0, HorizontalSeparationRequirements.requiredHorizontalSeparationNm(a1, a2), 0.01);
        assertEquals(HorizontalMinimumKind.ENROUTE, HorizontalSeparationRequirements.resolve(a1, a2).kind());
    }

    @Test
    void mediumFollowerLightLeaderUsesFiveNmWakeInTerminal() {
        assertEquals(5.0, HorizontalSeparationRequirements.wakeSeparationTableNm(
                WakeTurbulenceCategory.MEDIUM, WakeTurbulenceCategory.LIGHT));
    }

    @Test
    void b738AndE190InTerminalUseThreeNmWithoutWakeTrail() {
        AircraftBase b738 = aircraftAt(35.55, 139.78, "B738", 90);
        AircraftBase e190 = aircraftAt(35.56, 139.79, "E190", 90);
        assertEquals(3.0, HorizontalSeparationRequirements.requiredHorizontalSeparationNm(b738, e190), 0.01);
    }

    @Test
    void heavyThenMediumInTrailUsesWakeFiveNmAndKind() {
        // Leader eastbound; follower ~4 NM behind on same track (west of leader).
        AircraftBase leader = aircraftAt(35.55, 139.80, "B787", 90);
        AircraftBase follower = aircraftAt(35.55, 139.72, "B738", 90);
        AppliedHorizontalSeparation applied = HorizontalSeparationRequirements.resolve(leader, follower);
        assertEquals(5.0, applied.requiredNm(), 0.01);
        assertEquals(HorizontalMinimumKind.WAKE, applied.kind());
        assertEquals(WakeTurbulenceCategory.HEAVY, applied.wakeLeaderCategory());
        assertEquals(WakeTurbulenceCategory.MEDIUM, applied.wakeFollowerCategory());
    }

    @Test
    void a388ThenMediumInTrailUsesWakeSevenNm() {
        AircraftBase leader = aircraftAt(35.55, 139.80, "A388", 90);
        AircraftBase follower = aircraftAt(35.55, 139.72, "B738", 90);
        AppliedHorizontalSeparation applied = HorizontalSeparationRequirements.resolve(leader, follower);
        assertEquals(7.0, applied.requiredNm(), 0.01);
        assertEquals(HorizontalMinimumKind.WAKE, applied.kind());
        assertEquals(WakeTurbulenceCategory.SUPER, applied.wakeLeaderCategory());
        assertEquals(WakeTurbulenceCategory.MEDIUM, applied.wakeFollowerCategory());
    }

    // --- WAKE heading tolerance, including the 0/360 wrap -------------------------------------
    // Leader flies north from (35.55, 139.78); follower sits 4 NM due south of it (relative bearing 180).
    private static final double WAKE_LEADER_LAT = 35.55;
    private static final double WAKE_LEADER_LON = 139.78;
    private static final double WAKE_FOLLOWER_LAT = WAKE_LEADER_LAT - 4.0 / 60.0;

    private static AppliedHorizontalSeparation resolveNorthboundTrail(double leaderHeading, double followerHeading) {
        AircraftBase leader = aircraftAt(WAKE_LEADER_LAT, WAKE_LEADER_LON, "B787", leaderHeading);
        AircraftBase follower = aircraftAt(WAKE_FOLLOWER_LAT, WAKE_LEADER_LON, "B738", followerHeading);
        return HorizontalSeparationRequirements.resolve(leader, follower);
    }

    private static void assertWakeHeavyMedium(AppliedHorizontalSeparation applied) {
        assertEquals(HorizontalMinimumKind.WAKE, applied.kind());
        assertEquals(5.0, applied.requiredNm(), 0.01);
        assertEquals(WakeTurbulenceCategory.HEAVY, applied.wakeLeaderCategory());
        assertEquals(WakeTurbulenceCategory.MEDIUM, applied.wakeFollowerCategory());
    }

    private static void assertNoWake(AppliedHorizontalSeparation applied) {
        assertEquals(HorizontalMinimumKind.TERMINAL, applied.kind());
        assertEquals(3.0, applied.requiredNm(), 0.01);
        assertNull(applied.wakeLeaderCategory());
    }

    @Test
    void wakeTrailAcrossNorthLeaderOneFollowerThreeFiftyNineIsWake() {
        // |359 - 1| normalizes to 358, which is within 30 deg of the track only through the 360 wrap.
        assertWakeHeavyMedium(resolveNorthboundTrail(1.0, 359.0));
    }

    @Test
    void wakeTrailAcrossNorthLeaderThreeFiftyNineFollowerOneIsWake() {
        assertWakeHeavyMedium(resolveNorthboundTrail(359.0, 1.0));
    }

    @Test
    void wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides() {
        assertWakeHeavyMedium(resolveNorthboundTrail(0.0, 30.0));
        assertWakeHeavyMedium(resolveNorthboundTrail(0.0, 330.0));
        assertNoWake(resolveNorthboundTrail(0.0, 30.5));
        assertNoWake(resolveNorthboundTrail(0.0, 329.5));
    }

    private static AircraftBase aircraftAt(double lat, double lon, String type, double heading) {
        var characteristics = new AircraftCharacteristics(3.0, 3.0, 1640.0, 500.0, 140.0, 42000.0, 0.0,
                AircraftCharacteristics.AircraftCategory.COMMERCIAL_PASSENGER);
        return new AircraftBase(
                new Callsign("T1"),
                new AircraftType(type),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(10_000)),
                new AircraftVector(new Heading(heading), new GroundSpeed(250), new VerticalSpeed(0)),
                new FixedWingFlightBehavior(),
                characteristics) {
        };
    }
}
