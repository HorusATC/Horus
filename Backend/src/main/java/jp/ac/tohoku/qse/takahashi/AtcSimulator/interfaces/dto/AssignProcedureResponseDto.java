package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/** OpenAPI-only shape of the assign-procedure success body; transition and VA keys are added only when set. */
public record AssignProcedureResponseDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean success,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String procedureId,
        String transitionId,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<String> waypoints,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String navigationMode,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean procedureVaActive,
        Double procedureVaCourseTrueDeg,
        Double procedureVaAltitudeFt) {}
