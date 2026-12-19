package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import io.swagger.v3.oas.annotations.media.Schema;

/** OpenAPI-only shape of the GET flightplan body; without a flight plan only callsign, navigationMode and hasFlightPlan exist. */
public record FlightPlanStatusDto(
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String navigationMode,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean hasFlightPlan,
        Integer currentWaypointIndex,
        @Schema(types = {"string", "null"}) String currentWaypoint,
        List<String> remainingWaypoints,
        List<RoutePointDto> route,
        String departureAirport,
        String arrivalAirport,
        Boolean procedureVaActive) {

    /** Remaining waypoint; altitude and constraint are added only when the waypoint has them. */
    public record RoutePointDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fix,
            double latitude,
            double longitude,
            Integer altitude,
            @Schema(allowableValues = {"AT", "AT_OR_ABOVE", "AT_OR_BELOW", "BETWEEN", "NONE"}) String constraint) {}
}
