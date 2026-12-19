package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception;

/**
 * Flight-plan mutation cannot proceed (missing plan, passed fix, or fix not on route).
 */
public class FlightPlanConflictException extends AtcSimulatorException {

    private static final long serialVersionUID = 1L;
    private static final String ERROR_CODE = "FLIGHT_PLAN_CONFLICT";

    public FlightPlanConflictException(String detail) {
        super(ERROR_CODE, detail, detail);
    }

    @Override
    public ExceptionType getExceptionType() {
        return ExceptionType.CONFLICT;
    }
}
