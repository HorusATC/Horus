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
                @Schema(minimum = "-90", maximum = "90", requiredMode = Schema.RequiredMode.REQUIRED)
                Double latitude,
        @NotNull
                @DecimalMin("-180.0")
                @DecimalMax("180.0")
                @Schema(minimum = "-180", maximum = "180", requiredMode = Schema.RequiredMode.REQUIRED)
                Double longitude,
        @NotNull
                @DecimalMin("0.5")
                @DecimalMax("200.0")
                @Schema(minimum = "0.5", maximum = "200", requiredMode = Schema.RequiredMode.REQUIRED)
                Double radiusNm,
        @NotNull @Schema(requiredMode = Schema.RequiredMode.REQUIRED) WeatherCellIntensity intensity,
        @Min(0)
                @Max(60000)
                @Schema(minimum = "0", maximum = "60000", types = {"integer", "null"})
                Integer baseAltitudeFt,
        @Min(0)
                @Max(60000)
                @Schema(minimum = "0", maximum = "60000", types = {"integer", "null"})
                Integer topAltitudeFt,
        @DecimalMin("0.0")
                @DecimalMax("150.0")
                @Schema(minimum = "0", maximum = "150", types = {"number", "null"})
                Double driftSpeedKt,
        @DecimalMin("0.0")
                @DecimalMax("360.0")
                @Schema(minimum = "0", maximum = "360", types = {"number", "null"})
                Double driftHeadingDeg) {}
