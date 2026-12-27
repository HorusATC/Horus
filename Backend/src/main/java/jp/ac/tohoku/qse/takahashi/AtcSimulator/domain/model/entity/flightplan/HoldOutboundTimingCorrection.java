package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

public final class HoldOutboundTimingCorrection {

    public static final double MIN_OUTBOUND_FACTOR = 0.25;
    public static final double MAX_OUTBOUND_FACTOR = 3.0;

    private final double instructedTargetSec;
    private double outboundLegSec;
    private double inboundLegElapsedSec;
    private boolean inboundMeasuring;
    private boolean racetrackOutboundCompleted;

    private HoldOutboundTimingCorrection(double instructedTargetSec) {
        this.instructedTargetSec = instructedTargetSec;
        this.outboundLegSec = instructedTargetSec;
    }

    public static HoldOutboundTimingCorrection forTimedMinutes(double minutes) {
        return new HoldOutboundTimingCorrection(minutes * 60.0);
    }

    public double instructedTargetSec() {
        return instructedTargetSec;
    }

    public double outboundLegSec() {
        return outboundLegSec;
    }

    public double outboundLegMinutes() {
        return outboundLegSec / 60.0;
    }

    public void onRacetrackOutboundCompleted() {
        racetrackOutboundCompleted = true;
    }

    public void onEnterInboundLeg() {
        if (!racetrackOutboundCompleted) {
            return;
        }
        inboundMeasuring = true;
        inboundLegElapsedSec = 0.0;
    }

    public void onInboundTick(double simDeltaSeconds) {
        if (!inboundMeasuring) {
            return;
        }
        inboundLegElapsedSec += simDeltaSeconds;
    }

    public void onInboundFixPassed(boolean applyWindCorrection) {
        if (!inboundMeasuring) {
            return;
        }
        inboundMeasuring = false;
        if (!applyWindCorrection) {
            return;
        }
        outboundLegSec = nextOutboundSec(outboundLegSec, instructedTargetSec, inboundLegElapsedSec);
    }

    public static double nextOutboundSec(
            double previousOutboundSec, double targetSec, double measuredInboundSec) {
        double adjusted = previousOutboundSec + (targetSec - measuredInboundSec);
        double minSec = MIN_OUTBOUND_FACTOR * targetSec;
        double maxSec = MAX_OUTBOUND_FACTOR * targetSec;
        return Math.clamp(adjusted, minSec, maxSec);
    }
}
