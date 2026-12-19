package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/** OpenAPI-only shape of the procedure summary map built by ProcedureController. */
public record ProcedureSummaryDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String id,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = {"SID", "STAR", "SID_TRANSITION"}) String type,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String name,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String family,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String variant,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String airportIcao,
        boolean rnav,
        boolean assignable,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<String> applicableRunways,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<String> enrouteTransitions,
        int legCount) {}
