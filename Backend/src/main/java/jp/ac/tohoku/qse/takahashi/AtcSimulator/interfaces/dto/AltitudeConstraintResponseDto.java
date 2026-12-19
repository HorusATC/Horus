package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraintUpdateResult;

import io.swagger.v3.oas.annotations.media.Schema;

public record AltitudeConstraintResponseDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean success,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fix,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int waypointIndex,
        @Schema(
                        requiredMode = Schema.RequiredMode.REQUIRED,
                        allowableValues = {"AT", "AT_OR_ABOVE", "AT_OR_BELOW", "NONE"})
                String constraint,
        @Schema(types = {"integer", "null"}) Integer altitudeFt,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String previousConstraint,
        @Schema(types = {"integer", "null"}) Integer previousAltitudeFt,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String navigationMode,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<String> unreachableAltitudeConstraints) {

    public static AltitudeConstraintResponseDto from(AltitudeConstraintUpdateResult result) {
        return new AltitudeConstraintResponseDto(
                true,
                result.callsign(),
                result.fix(),
                result.waypointIndex(),
                result.constraint().name(),
                result.altitudeFt(),
                result.previousConstraint().name(),
                result.previousAltitudeFt(),
                result.navigationMode().name(),
                result.unreachableAltitudeConstraints());
    }
}
