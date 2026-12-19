package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * Aircraft spawn request with flight plan and initial position.
 *
 * @param flightPlan      Flight plan definition
 * @param initialPosition Initial position (required for immediate spawn)
 * @param spawnTime       Seconds from simulation start to spawn. null or 0 = immediate. Reserved for future delayed spawn.
 * @param procedureId     Optional catalog procedure id; when set, route is mapped like assign-procedure
 * @param transitionId    Optional SID enroute transition id (only with procedureId)
 * @param depart          Optional DEPART seed; when set, scenario load places the aircraft via catalog DEPART
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SpawnWithFlightPlanDto(
        @Valid @NotNull FlightPlanDto flightPlan,
        @Valid @Schema(requiredMode = Schema.RequiredMode.REQUIRED) InitialPositionDto initialPosition,
        Integer spawnTime,
        String procedureId,
        String transitionId,
        @Valid ScenarioDepartDto depart
) {
}
