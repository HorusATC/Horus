package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

public record ScenarioWindProfileUpdateRequestDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<WindProfileLevelDto> levels) {}
