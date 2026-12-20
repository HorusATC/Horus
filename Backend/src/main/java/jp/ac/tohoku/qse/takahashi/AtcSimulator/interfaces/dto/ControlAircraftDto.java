package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record ControlAircraftDto(
        @Min(0) @Max(360) int instructedHeading,
        @Min(0) int instructedAltitude,
        @Min(0) int instructedGroundSpeed,
        @Min(1) @Max(600) Integer instructedIndicatedAirspeed,
        @DecimalMin("0.40")
                @DecimalMax("0.99")
                @Schema(
                        types = {"number", "null"},
                        minimum = "0.40",
                        maximum = "0.99",
                        description =
                                "Optional Mach instruction; mutually exclusive with instructedIndicatedAirspeed. Null/omit keeps GS or IAS mode.")
                Double instructedMach) {
}
