package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure;

import java.util.List;
import java.util.OptionalDouble;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;

public record PublishedHold(
        String fixName,
        double inboundCourseTrueDeg,
        HoldTurnDirection turnDirection,
        List<OutboundTimeBand> outboundTimeBands) {

    public PublishedHold {
        if (fixName == null || fixName.isBlank()) {
            throw new IllegalArgumentException("fixName required");
        }
        if (turnDirection == null) {
            throw new IllegalArgumentException("turnDirection required");
        }
        if (outboundTimeBands == null || outboundTimeBands.isEmpty()) {
            throw new IllegalArgumentException("outboundTimeBands required");
        }
        outboundTimeBands = List.copyOf(outboundTimeBands);
    }

    public OptionalDouble legMinutesAtAltitudeFt(double altitudeFt) {
        OutboundTimeBand atOrBelow = null;
        OutboundTimeBand atOrAbove = null;
        for (OutboundTimeBand band : outboundTimeBands) {
            if (band.matches(altitudeFt)) {
                return OptionalDouble.of(band.timeMin());
            }
            if (band.constraint() == AltitudeConstraint.AT_OR_BELOW) {
                atOrBelow = band;
            } else if (band.constraint() == AltitudeConstraint.AT_OR_ABOVE) {
                atOrAbove = band;
            }
        }
        if (atOrBelow != null && atOrAbove != null && altitudeFt > atOrBelow.altitudeFt()) {
            return OptionalDouble.of(atOrAbove.timeMin());
        }
        return OptionalDouble.empty();
    }

    public record OutboundTimeBand(double timeMin, AltitudeConstraint constraint, int altitudeFt) {
        public OutboundTimeBand {
            if (!(timeMin > 0.0)) {
                throw new IllegalArgumentException("timeMin must be > 0");
            }
            if (constraint == null || constraint == AltitudeConstraint.NONE) {
                throw new IllegalArgumentException("constraint required");
            }
        }

        public boolean matches(double altitudeFt) {
            return switch (constraint) {
                case AT_OR_BELOW -> altitudeFt <= this.altitudeFt;
                case AT_OR_ABOVE -> altitudeFt >= this.altitudeFt;
                case AT -> Math.abs(altitudeFt - this.altitudeFt) < 0.5;
                case BETWEEN, NONE -> false;
            };
        }
    }
}
