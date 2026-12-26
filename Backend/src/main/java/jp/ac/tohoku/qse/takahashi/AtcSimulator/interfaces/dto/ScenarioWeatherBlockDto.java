package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ScenarioWeatherBlockDto(
        @NotNull
                @Schema(
                        description =
                                "Circular weather cells in scenario order (at most 20). "
                                        + "Empty array clears weather. Future weather.wind may be added beside cells.",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                List<WeatherCellDto> cells) {}
