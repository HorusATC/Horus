package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.InstrumentProcedure;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.ProcedureDirectory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.procedure.ProcedureType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.FlightPlanDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.InitialPositionDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.SpawnWithFlightPlanDto;

@DisplayName("ProcedureSpawnSupport with fake ProcedureDirectory")
class ProcedureSpawnSupportFakeDirectoryTest {

    @Test
    @DisplayName("resolve returns NONE when procedureId is blank")
    void resolve_blankProcedureId_returnsNone() {
        ProcedureSpawnSupport support =
                new ProcedureSpawnSupport(new FakeProcedureDirectory(Map.of()), unusedMapper());

        ProcedureSpawnSupport.ResolveResult result = support.resolve(spawn("   "));

        assertThat(result.kind()).isEqualTo(ProcedureSpawnSupport.ResolveKind.NONE);
    }

    @Test
    @DisplayName("resolve returns NOT_FOUND when directory has no procedure")
    void resolve_unknownProcedure_returnsNotFound() {
        ProcedureSpawnSupport support =
                new ProcedureSpawnSupport(new FakeProcedureDirectory(Map.of()), unusedMapper());

        ProcedureSpawnSupport.ResolveResult result = support.resolve(spawn("MISSING"));

        assertThat(result.kind()).isEqualTo(ProcedureSpawnSupport.ResolveKind.NOT_FOUND);
        assertThat(result.message()).contains("MISSING");
    }

    @Test
    @DisplayName("resolve returns NOT_FOUND when procedure is not assignable")
    void resolve_unassignableProcedure_returnsNotFound() {
        InstrumentProcedure transitionOnly = new InstrumentProcedure(
                "SID.TRANSITION",
                ProcedureType.SID_TRANSITION,
                "TRANSITION",
                "FAMILY",
                "VARIANT",
                AirportIcao.of("RJTT"),
                true,
                List.of(),
                List.of(),
                List.of(),
                "JOIN");
        ProcedureSpawnSupport support = new ProcedureSpawnSupport(
                new FakeProcedureDirectory(Map.of(transitionOnly.id(), transitionOnly)), unusedMapper());

        ProcedureSpawnSupport.ResolveResult result = support.resolve(spawn(transitionOnly.id()));

        assertThat(result.kind()).isEqualTo(ProcedureSpawnSupport.ResolveKind.NOT_FOUND);
        assertThat(result.message()).contains(transitionOnly.id());
    }

    private static SpawnWithFlightPlanDto spawn(String procedureId) {
        FlightPlanDto flightPlan = new FlightPlanDto(
                "JAL1", "B738", "RJTT", "RJAA", 10000, 250, List.of());
        InitialPositionDto position = new InitialPositionDto(35.5, 139.7, 5000, 90, 250, 0);
        return new SpawnWithFlightPlanDto(flightPlan, position, null, procedureId, null, null);
    }

    private static ProcedureFlightPlanMapper unusedMapper() {
        return new ProcedureFlightPlanMapper(name -> Optional.empty());
    }

    private static final class FakeProcedureDirectory implements ProcedureDirectory {

        private final Map<String, InstrumentProcedure> byId;

        FakeProcedureDirectory(Map<String, InstrumentProcedure> byId) {
            this.byId = Map.copyOf(new HashMap<>(byId));
        }

        @Override
        public Optional<InstrumentProcedure> findById(String id) {
            if (id == null || id.isBlank()) {
                return Optional.empty();
            }
            return Optional.ofNullable(byId.get(id.trim()));
        }
    }
}
