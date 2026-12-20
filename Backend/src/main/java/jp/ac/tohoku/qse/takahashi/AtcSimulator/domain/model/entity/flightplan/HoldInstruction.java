package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

/**
 * Parameters for a hold-at-fix instruction after API validation.
 *
 * @param inboundCourseDeg null means use the historical fix-name hash inbound
 * @param efcTime normalized HHMM clock, or null when omitted
 * @param eatTime normalized HHMM clock, or null when omitted
 */
public record HoldInstruction(
        String fixName,
        HoldTurnDirection turnDirection,
        Double inboundCourseDeg,
        HoldLeg leg,
        String efcTime,
        String eatTime
) {
    public HoldInstruction(
            String fixName,
            HoldTurnDirection turnDirection,
            Double inboundCourseDeg,
            HoldLeg leg) {
        this(fixName, turnDirection, inboundCourseDeg, leg, null, null);
    }

    public HoldInstruction(
            String fixName,
            HoldTurnDirection turnDirection,
            Double inboundCourseDeg,
            HoldLeg leg,
            String efcTime) {
        this(fixName, turnDirection, inboundCourseDeg, leg, efcTime, null);
    }
}
