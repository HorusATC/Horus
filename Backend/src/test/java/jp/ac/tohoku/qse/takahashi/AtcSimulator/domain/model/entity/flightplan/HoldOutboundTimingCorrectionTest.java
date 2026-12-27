package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class HoldOutboundTimingCorrectionTest {

    @Test
    @DisplayName("initial outbound equals instructed minutes")
    void initialOutboundEqualsInstructed() {
        HoldOutboundTimingCorrection correction = HoldOutboundTimingCorrection.forTimedMinutes(1.0);
        assertEquals(60.0, correction.outboundLegSec(), 0.0);
        assertEquals(60.0, correction.instructedTargetSec(), 0.0);
    }

    @Test
    @DisplayName("next outbound lengthens when inbound is short")
    void lengthensWhenInboundShort() {
        double next = HoldOutboundTimingCorrection.nextOutboundSec(60.0, 60.0, 40.0);
        assertEquals(80.0, next, 0.0);
    }

    @Test
    @DisplayName("next outbound shortens when inbound is long")
    void shortensWhenInboundLong() {
        double next = HoldOutboundTimingCorrection.nextOutboundSec(60.0, 60.0, 85.0);
        assertEquals(35.0, next, 0.0);
    }

    @Test
    @DisplayName("clamp lower bound is 0.25 of target")
    void clampsToQuarterTarget() {
        double next = HoldOutboundTimingCorrection.nextOutboundSec(60.0, 60.0, 200.0);
        assertEquals(15.0, next, 0.0);
        assertEquals(
                HoldOutboundTimingCorrection.MIN_OUTBOUND_FACTOR * 60.0,
                next,
                0.0);
    }

    @Test
    @DisplayName("clamp upper bound is 3 of target")
    void clampsToTripleTarget() {
        double next = HoldOutboundTimingCorrection.nextOutboundSec(150.0, 60.0, 0.0);
        assertEquals(180.0, next, 0.0);
        assertEquals(
                HoldOutboundTimingCorrection.MAX_OUTBOUND_FACTOR * 60.0,
                next,
                0.0);
    }

    @Test
    @DisplayName("entry inbound before first racetrack outbound does not adjust")
    void entryInboundDoesNotAdjustBeforeFirstOutbound() {
        HoldOutboundTimingCorrection correction = HoldOutboundTimingCorrection.forTimedMinutes(1.0);
        correction.onEnterInboundLeg();
        correction.onInboundTick(90.0);
        correction.onInboundFixPassed(true);
        assertEquals(60.0, correction.outboundLegSec(), 0.0);
    }

    @Test
    @DisplayName("after racetrack outbound, inbound measurement adjusts next outbound")
    void adjustsAfterRacetrackOutbound() {
        HoldOutboundTimingCorrection correction = HoldOutboundTimingCorrection.forTimedMinutes(1.0);
        correction.onRacetrackOutboundCompleted();
        correction.onEnterInboundLeg();
        correction.onInboundTick(45.0);
        correction.onInboundFixPassed(true);
        assertEquals(75.0, correction.outboundLegSec(), 0.0);
    }

    @Test
    @DisplayName("calm wind at fix passage leaves outbound unchanged")
    void calmAtFixLeavesOutboundUnchanged() {
        HoldOutboundTimingCorrection correction = HoldOutboundTimingCorrection.forTimedMinutes(1.0);
        correction.onRacetrackOutboundCompleted();
        correction.onEnterInboundLeg();
        correction.onInboundTick(45.0);
        correction.onInboundFixPassed(false);
        assertEquals(60.0, correction.outboundLegSec(), 0.0);
    }

    @Test
    @DisplayName("repeated short inbound raises outbound up to clamp")
    void repeatedShortInboundHitsUpperClamp() {
        HoldOutboundTimingCorrection correction = HoldOutboundTimingCorrection.forTimedMinutes(1.0);
        for (int i = 0; i < 8; i++) {
            correction.onRacetrackOutboundCompleted();
            correction.onEnterInboundLeg();
            correction.onInboundTick(20.0);
            correction.onInboundFixPassed(true);
        }
        assertEquals(180.0, correction.outboundLegSec(), 0.0);
    }
}
