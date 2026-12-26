package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScenarioWeatherResponseDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) int cellCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<WeatherCellDto> cells,
        @Schema(types = {"array", "null"}) List<WindProfileLevelDto> windProfile) {

    public ScenarioWeatherResponseDto(int cellCount, List<WeatherCellDto> cells) {
        this(cellCount, cells, null);
    }
}
