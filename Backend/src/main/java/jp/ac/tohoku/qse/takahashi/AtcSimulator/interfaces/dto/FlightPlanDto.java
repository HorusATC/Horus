package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record FlightPlanDto(
        @NotBlank String callsign,
        String aircraftType,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String departureAirport,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String arrivalAirport,
        @NotNull Integer cruiseAltitude,
        @NotNull Integer cruiseSpeed,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<FlightPlanWaypointDto> route
) {
}
