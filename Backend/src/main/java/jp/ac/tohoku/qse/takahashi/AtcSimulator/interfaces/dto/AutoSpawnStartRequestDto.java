package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.SpawnWithFlightPlanDto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AutoSpawnStartRequestDto(
        @NotNull
                @Min(5)
                @Max(3600)
                @Schema(
                        description = "Simulation-second interval between auto-spawn attempts",
                        minimum = "5",
                        maximum = "3600",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                Integer intervalSeconds,
        @NotNull
                @Min(1)
                @Max(100)
                @Schema(
                        description = "Maximum live aircraft count (all aircraft in the repository)",
                        minimum = "1",
                        maximum = "100",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                Integer maxAircraft,
        @NotNull
                @Size(min = 1, max = 20)
                @Schema(
                        description =
                                "Spawn templates (SpawnWithFlightPlanDto shape; spawnTime ignored). "
                                        + "Each entry requires non-null initialPosition.",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                List<@Valid SpawnWithFlightPlanDto> templates,
        @Schema(
                        description =
                                "Optional RNG seed for the shuffled template cycle. "
                                        + "When omitted, a fixed default seed is used (deterministic).",
                        types = {"integer", "null"})
                Integer seed,
        @Schema(types = {"array", "null"})
                List<@NotNull @Min(1) @Max(10) Integer> templateWeights) {}
