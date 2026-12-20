package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

/**
 * Aircraft spawn request with flight plan and initial position.
 *
 * @param flightPlan      Flight plan definition
 * @param initialPosition Initial position (required for immediate spawn)
 * @param spawnTime       Simulation seconds from session start. null or 0 = immediate; 1..86400 = scheduled
 *                        (honoured by {@code POST /api/scenario/load}; ignored by spawn-with-flightplan)
 * @param procedureId     Optional catalog procedure id; when set, route is mapped like assign-procedure
 * @param transitionId    Optional SID enroute transition id (only with procedureId)
 * @param depart          Optional DEPART seed; when set, scenario load places the aircraft via catalog DEPART
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SpawnWithFlightPlanDto(
        @Valid @NotNull FlightPlanDto flightPlan,
        @Valid @Schema(requiredMode = Schema.RequiredMode.REQUIRED) InitialPositionDto initialPosition,
        @Min(0)
                @Max(86400)
                @Schema(
                        description =
                                "Simulation seconds from session start. null or 0 = immediate; 1..86400 = scheduled (scenario load only; ignored by spawn-with-flightplan)",
                        minimum = "0",
                        maximum = "86400",
                        types = {"integer", "null"})
                Integer spawnTime,
        String procedureId,
        String transitionId,
        @Valid ScenarioDepartDto depart
) {
}
