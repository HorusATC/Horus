package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record AutoSpawnStatusDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean enabled,
        @Schema(types = {"integer", "null"}) Integer intervalSeconds,
        @Schema(types = {"integer", "null"}) Integer maxAircraft,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int templateCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int spawnedCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int skippedCount,
        @Schema(types = {"integer", "null"}) Long nextSpawnSimTimeSeconds,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long simTimeSeconds,
        @Schema(types = {"integer", "null"}) Integer seed) {}
