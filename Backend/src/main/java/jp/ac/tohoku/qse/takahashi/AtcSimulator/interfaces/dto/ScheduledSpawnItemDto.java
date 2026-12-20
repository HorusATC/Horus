package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record ScheduledSpawnItemDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int spawnTime,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long remainingSeconds,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}) String procedureId,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}) String aircraftType,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}) String origin,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}) String destination) {}
