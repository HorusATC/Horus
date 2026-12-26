package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.regex.Pattern;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;

import jakarta.validation.constraints.NotBlank;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record HoldRequestDto(
        @NotBlank String fixName,
        String turnDirection,
        Double inboundCourseDeg,
        Double legMinutes,
        Double legNm,
        String efcTime,
        String eatTime,
        Boolean asPublished
) {
    public static final double INBOUND_COURSE_MIN_INCLUSIVE = 0.0;
    public static final double INBOUND_COURSE_MAX_EXCLUSIVE = 360.0;

    private static final Pattern CLOCK_HHMM =
            Pattern.compile("^([01][0-9]|2[0-3])[0-5][0-9]$");

    public HoldRequestDto(
            String fixName,
            String turnDirection,
            Double inboundCourseDeg,
            Double legMinutes,
            Double legNm) {
        this(fixName, turnDirection, inboundCourseDeg, legMinutes, legNm, null, null, null);
    }

    public HoldRequestDto(
            String fixName,
            String turnDirection,
            Double inboundCourseDeg,
            Double legMinutes,
            Double legNm,
            String efcTime) {
        this(fixName, turnDirection, inboundCourseDeg, legMinutes, legNm, efcTime, null, null);
    }

    public HoldRequestDto(
            String fixName,
            String turnDirection,
            Double inboundCourseDeg,
            Double legMinutes,
            Double legNm,
            String efcTime,
            String eatTime) {
        this(fixName, turnDirection, inboundCourseDeg, legMinutes, legNm, efcTime, eatTime, null);
    }

    public boolean requestsAsPublished() {
        return Boolean.TRUE.equals(asPublished);
    }

    public boolean hasExplicitTurnDirection() {
        return turnDirection != null && !turnDirection.isBlank();
    }

    public boolean hasExplicitLeg() {
        return legMinutes != null || legNm != null;
    }

    public HoldTurnDirection resolvedTurnDirection() {
        if (turnDirection == null || turnDirection.isBlank()) {
            return HoldTurnDirection.RIGHT;
        }
        return HoldTurnDirection.valueOf(turnDirection.trim().toUpperCase());
    }

    /**
     * Normalized HHMM, or null when omitted / blank.
     */
    public String resolvedEfcTime() {
        if (efcTime == null || efcTime.isBlank()) {
            return null;
        }
        return efcTime.trim();
    }

    /**
     * Normalized HHMM, or null when omitted / blank.
     */
    public String resolvedEatTime() {
        if (eatTime == null || eatTime.isBlank()) {
            return null;
        }
        return eatTime.trim();
    }

    /**
     * @return a clear 400 message, or empty when the request is valid for hold acceptance
     */
    public java.util.Optional<String> validationMessage() {
        if (inboundCourseDeg != null
                && (inboundCourseDeg < INBOUND_COURSE_MIN_INCLUSIVE
                        || inboundCourseDeg >= INBOUND_COURSE_MAX_EXCLUSIVE)) {
            return java.util.Optional.of(
                    "inboundCourseDeg must be ≥ 0 and < 360");
        }
        try {
            HoldLeg.fromRequest(legMinutes, legNm);
        } catch (IllegalArgumentException ex) {
            return java.util.Optional.of(ex.getMessage());
        }
        String resolvedEfc = resolvedEfcTime();
        if (resolvedEfc != null && !CLOCK_HHMM.matcher(resolvedEfc).matches()) {
            return java.util.Optional.of("efcTime must be HHMM (0000–2359)");
        }
        String resolvedEat = resolvedEatTime();
        if (resolvedEat != null && !CLOCK_HHMM.matcher(resolvedEat).matches()) {
            return java.util.Optional.of("eatTime must be HHMM (0000–2359)");
        }
        return java.util.Optional.empty();
    }

    public HoldLeg resolvedLeg() {
        return HoldLeg.fromRequest(legMinutes, legNm);
    }
}
