package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AltitudeConstraintRequestDto(
        @NotBlank @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fix,
        @NotBlank
                @Schema(
                        requiredMode = Schema.RequiredMode.REQUIRED,
                        allowableValues = {"AT", "AT_OR_ABOVE", "AT_OR_BELOW", "NONE"})
                String constraint,
        @Min(1) @Max(45000) @Schema(types = {"integer", "null"}, minimum = "1", maximum = "45000")
                Integer altitudeFt) {}
