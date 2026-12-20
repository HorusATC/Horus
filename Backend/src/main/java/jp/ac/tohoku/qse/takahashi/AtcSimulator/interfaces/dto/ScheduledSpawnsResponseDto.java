package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ScheduledSpawnsResponseDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long simTimeSeconds,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int scheduledCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<ScheduledSpawnItemDto> scheduled) {}
