package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/** OpenAPI-only shape of the ATIS map built by AtisService; wind and QNH keys are absent when unavailable. */
public record AtisStateDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String airportIcao,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String airportName,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String runwayInUse,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String informationIdent,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String text,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<String> availableRunways,
        boolean windAvailable,
        Integer windDirectionDeg,
        Integer windSpeedKt,
        boolean qnhAvailable,
        Integer qnhHpa,
        int revision) {}
