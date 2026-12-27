package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record WindProfileLevelDto(
        @NotNull
                @Min(0)
                @Max(60000)
                @Schema(minimum = "0", maximum = "60000", requiredMode = Schema.RequiredMode.REQUIRED)
                Integer altitudeFt,
        @NotNull
                @Min(1)
                @Max(360)
                @Schema(minimum = "1", maximum = "360", requiredMode = Schema.RequiredMode.REQUIRED)
                Integer directionDeg,
        @NotNull
                @Min(0)
                @Max(99)
                @Schema(minimum = "0", maximum = "99", requiredMode = Schema.RequiredMode.REQUIRED)
                Integer speedKt) {}
