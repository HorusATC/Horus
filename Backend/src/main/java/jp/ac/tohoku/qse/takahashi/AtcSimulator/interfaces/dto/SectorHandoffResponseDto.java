package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import io.swagger.v3.oas.annotations.media.Schema;

public record SectorHandoffResponseDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean success,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean sectorHandoff) {}
