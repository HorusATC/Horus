package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.holdwind;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldPhase;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.UniformWind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;

class HoldOutboundLegTimingWindTest {

    private static final double TARGET_INBOUND_SEC = 60.0;
    private static final double CONVERGENCE_TOLERANCE_SEC = 5.0;
    private static final int MAX_TICKS = 4000;

    @Test
    @DisplayName("headwind on inbound: timed hold inbound converges to target by 3rd circuit")
    void headwindInboundConvergesByThirdCircuit() {
        List<Double> inboundSec = measureInboundDurations(
                UniformWind.measured(360, 30),
                HoldTurnDirection.RIGHT,
                new HoldLeg.TimedMinutes(1.0),
                3);
        assertEquals(3, inboundSec.size());
        assertTrue(
                Math.abs(inboundSec.get(2) - TARGET_INBOUND_SEC) <= CONVERGENCE_TOLERANCE_SEC,
                "3rd inbound=" + inboundSec.get(2) + " all=" + inboundSec);
    }

    @Test
    @DisplayName("tailwind on inbound: timed hold inbound converges to target by 3rd circuit")
    void tailwindInboundConvergesByThirdCircuit() {
        List<Double> inboundSec = measureInboundDurations(
                UniformWind.measured(180, 30),
                HoldTurnDirection.RIGHT,
                new HoldLeg.TimedMinutes(1.0),
                3);
        assertEquals(3, inboundSec.size());
        assertTrue(
                Math.abs(inboundSec.get(2) - TARGET_INBOUND_SEC) <= CONVERGENCE_TOLERANCE_SEC,
                "3rd inbound=" + inboundSec.get(2) + " all=" + inboundSec);
    }

    @Test
    @DisplayName("no-wind timed hold keeps instructed outbound target")
    void noWindTimedHoldKeepsInstructedOutbound() {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("NWND", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(UniformWind.missing());
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.TimedMinutes(1.0)));
        assertEquals(60.0, a.getHoldOutboundLegTargetSec(), 0.0);
        int inboundCount = 0;
        HoldPhase last = null;
        for (int s = 0; s < MAX_TICKS && inboundCount < 3; s++) {
            HoldWindRegressionTest.tick(a);
            HoldPhase p = a.getHoldPhase();
            if (p == HoldPhase.INBOUND_LEG && last != HoldPhase.INBOUND_LEG) {
                inboundCount++;
            }
            last = p;
            assertEquals(60.0, a.getHoldOutboundLegTargetSec(), 0.0, "tick=" + s);
        }
        assertTrue(inboundCount >= 3);
    }

    @Test
    @DisplayName("DistanceNm under wind leaves outbound target unset and frozen length fixed")
    void distanceNmUnderWindUnchanged() {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("DNMW", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(UniformWind.measured(360, 30));
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.DistanceNm(5.0)));
        assertNull(a.getHoldOutboundLegTargetSec());
        double frozenAtAssign = a.getHoldFrozenOutboundLegNm();
        assertEquals(5.0, frozenAtAssign, 1e-9);
        HoldPhase last = null;
        int circuits = 0;
        for (int s = 0; s < 1800; s++) {
            HoldWindRegressionTest.tick(a);
            HoldPhase p = a.getHoldPhase();
            if (p == HoldPhase.OUTBOUND_TURN && last == HoldPhase.INBOUND_LEG) {
                assertEquals(5.0, a.getHoldFrozenOutboundLegNm(), 1e-9);
                circuits++;
            }
            last = p;
        }
        assertTrue(circuits >= 3, "circuits=" + circuits);
        assertNull(a.getHoldOutboundLegTargetSec());
    }

    @Test
    @DisplayName("new hold instruction resets outbound timing correction")
    void newInstructionResetsCorrection() {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("RSET", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(UniformWind.measured(180, 30));
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.TimedMinutes(1.0)));
        for (int s = 0; s < MAX_TICKS; s++) {
            HoldWindRegressionTest.tick(a);
            Double target = a.getHoldOutboundLegTargetSec();
            if (target != null && Math.abs(target - 60.0) > 1.0) {
                break;
            }
        }
        assertTrue(Math.abs(a.getHoldOutboundLegTargetSec() - 60.0) > 1.0);
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.TimedMinutes(1.0)));
        assertEquals(60.0, a.getHoldOutboundLegTargetSec(), 0.0);
    }

    @Test
    @DisplayName("resume clears outbound timing correction")
    void resumeClearsCorrection() {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("CLR", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(UniformWind.measured(360, 25));
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.TimedMinutes(1.5)));
        assertEquals(90.0, a.getHoldOutboundLegTargetSec(), 0.0);
        a.setResumeNavigation();
        assertNull(a.getHoldOutboundLegTargetSec());
    }

    @Test
    @DisplayName("CALM wind does not adjust timed outbound")
    void calmWindDoesNotAdjust() {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("CALM", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(UniformWind.calm());
        a.setHoldAtFix(
                holdFix,
                new HoldInstruction(
                        "ABENO", HoldTurnDirection.RIGHT, 360.0, new HoldLeg.TimedMinutes(1.0)));
        int inboundCount = 0;
        HoldPhase last = null;
        for (int s = 0; s < MAX_TICKS && inboundCount < 3; s++) {
            HoldWindRegressionTest.tick(a);
            HoldPhase p = a.getHoldPhase();
            if (p == HoldPhase.INBOUND_LEG && last != HoldPhase.INBOUND_LEG) {
                inboundCount++;
            }
            last = p;
            assertEquals(60.0, a.getHoldOutboundLegTargetSec(), 0.0);
        }
        assertTrue(inboundCount >= 3);
    }

    private static List<Double> measureInboundDurations(
            UniformWind wind, HoldTurnDirection dir, HoldLeg leg, int needed) {
        FixPosition holdFix = HoldWindRegressionTest.fix(35.0, 139.0);
        CommercialAircraft a = HoldWindRegressionTest.commercial("TIMW", 34.9, 139.0, 5000, 0, 180);
        a.setAmbientWind(wind);
        a.setHoldAtFix(holdFix, new HoldInstruction("ABENO", dir, 360.0, leg));

        List<Double> inboundSec = new ArrayList<>();
        HoldPhase last = null;
        int inboundStartTick = -1;
        for (int s = 0; s < MAX_TICKS && inboundSec.size() < needed; s++) {
            HoldWindRegressionTest.tick(a);
            HoldPhase p = a.getHoldPhase();
            if (p == HoldPhase.INBOUND_LEG && last != HoldPhase.INBOUND_LEG) {
                inboundStartTick = s;
            }
            if (last == HoldPhase.INBOUND_LEG && p == HoldPhase.OUTBOUND_TURN && inboundStartTick >= 0) {
                inboundSec.add((double) (s - inboundStartTick));
                inboundStartTick = -1;
            }
            last = p;
        }
        return inboundSec;
    }
}
