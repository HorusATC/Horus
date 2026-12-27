package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * JSON response DTO for aircraft location API.
 * Matches the structure expected by the frontend radar display.
 */
@JsonInclude(JsonInclude.Include.NON_EMPTY)
public record AircraftLocationDto(
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) PositionDto position,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) VectorDto vector,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) InstructedVectorDto instructedVector,
    InstructedVectorDto atcClearance,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String type,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String model,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String originIata,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String originIcao,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String destinationIata,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String destinationIcao,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String eta,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = { "string", "null" }) String squawk,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = {"NONE", "MAYDAY", "PAN_PAN"}) String emergency,
    @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String navigationMode,
    @JsonInclude(JsonInclude.Include.ALWAYS) boolean goAround,
    @JsonInclude(JsonInclude.Include.ALWAYS) boolean initialClimb,
    @JsonInclude(JsonInclude.Include.ALWAYS) boolean towerHandoff,
    @JsonInclude(JsonInclude.Include.ALWAYS) boolean sectorHandoff,
    double riskLevel,
    @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = { "object", "null" }) MsawAlertDto msawAlert,
    /** Present only while {@code navigationMode} is HOLDING; omitted otherwise. */
    HoldingDto holding,
    /**
     * Procedure altitude constraints that cannot be met at the aircraft max climb/descent rate.
     * Additive; omitted when empty. Does not change existing field meanings.
     */
    List<String> unreachableAltitudeConstraints,
    /**
     * Remaining flight-plan fixes with coordinates for radar polylines (SID/STAR assign).
     * Omitted when the aircraft has no flight plan.
     */
    List<FlightPlanRoutePointDto> flightPlanRoute,
    WeatherAlertDto weatherAlert
) {
    public record PositionDto(double latitude, double longitude, double altitude) {}
    public record VectorDto(double heading, double groundSpeed, double verticalSpeed, double track) {}
    public record InstructedVectorDto(
            double heading,
            double groundSpeed,
            double altitude,
            @Schema(types = { "integer", "null" }) Integer indicatedAirspeed,
            @Schema(types = { "number", "null" }) Double mach) {}
    public record MsawAlertDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = { "MSA", "LOW" }) String type,
            double msaFt,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = { "CURRENT", "PREDICTED" }) String trigger) {}

    public record WeatherAlertDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = { "MODERATE", "HEAVY", "EXTREME" }) String intensity,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = { "INSIDE", "PREDICTED" }) String trigger) {}

    /**
     * Instructed holding racetrack from the single backend geometry definition.
     * {@code legMinutes} and {@code legNm} mirror the instruction (one may be null).
     * {@code entryProcedure} is predicted before the fix and frozen at first passage.
     * {@code efcTime} is Expect Further Clearance as HHMM when instructed; omitted when null.
     * {@code eatTime} is Expected Approach Time as HHMM when instructed; omitted when null.
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record HoldingDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fixName,
            double fixLatitude,
            double fixLongitude,
            double inboundCourseDeg,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED, allowableValues = { "LEFT", "RIGHT" }) String turnDirection,
            Double legMinutes,
            Double legNm,
            double outboundLegNm,
            double turnRateDegPerSec,
            double turnRadiusNm,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<PatternPointDto> pattern,
            @Schema(allowableValues = { "DIRECT", "TEARDROP", "PARALLEL" }) String entryProcedure,
            @Schema(pattern = "^([01][0-9]|2[0-3])[0-5][0-9]$", example = "1430") String efcTime,
            @Schema(pattern = "^([01][0-9]|2[0-3])[0-5][0-9]$", example = "1445") String eatTime
    ) {}

    public record PatternPointDto(double latitude, double longitude) {}

    public record FlightPlanRoutePointDto(@Schema(requiredMode = Schema.RequiredMode.REQUIRED) String fix, double latitude, double longitude) {}
}
