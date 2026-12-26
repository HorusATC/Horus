package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record WeatherCellDto(
        @NotNull
                @DecimalMin("-90.0")
                @DecimalMax("90.0")
                @Schema(
                        description = "Cell center latitude in degrees",
                        minimum = "-90",
                        maximum = "90",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                Double latitude,
        @NotNull
                @DecimalMin("-180.0")
                @DecimalMax("180.0")
                @Schema(
                        description = "Cell center longitude in degrees",
                        minimum = "-180",
                        maximum = "180",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                Double longitude,
        @NotNull
                @DecimalMin("0.5")
                @DecimalMax("200.0")
                @Schema(
                        description = "Circular cell radius in nautical miles",
                        minimum = "0.5",
                        maximum = "200",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                Double radiusNm,
        @NotNull
                @Schema(
                        description = "Synthetic weather intensity",
                        requiredMode = Schema.RequiredMode.REQUIRED)
                WeatherCellIntensity intensity,
        @Min(0)
                @Max(60000)
                @Schema(
                        description =
                                "Optional base altitude in feet. Omitted from GET when null.",
                        minimum = "0",
                        maximum = "60000",
                        types = {"integer", "null"})
                Integer baseAltitudeFt,
        @Min(0)
                @Max(60000)
                @Schema(
                        description =
                                "Optional top altitude in feet. Omitted from GET when null.",
                        minimum = "0",
                        maximum = "60000",
                        types = {"integer", "null"})
                Integer topAltitudeFt) {}
