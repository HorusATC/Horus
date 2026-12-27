package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.riskAssessment;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.globals.GlobalVariables;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.InvalidParameterException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.WakeTurbulenceCategory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.AircraftRepositoryInMemory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictAlertDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictStatisticsDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.WakeCategoryCode;

/**
 * Unit tests for ConflictAlertService.
 * Verifies DTO return types and conversion correctness.
 */
@ExtendWith(MockitoExtension.class)
class ConflictAlertServiceTest {

    private ConflictAlertService conflictAlertService;
    private AircraftRepository aircraftRepository;

    @Mock
    private ConflictDetector conflictDetector;

    @BeforeEach
    void setUp() {
        GlobalVariables.isSimulationRunning = false;
        aircraftRepository = new AircraftRepositoryInMemory();
        conflictAlertService = new ConflictAlertService(conflictDetector, aircraftRepository);
    }

    @Test
    @DisplayName("DTO-returning methods return empty when no aircraft")
    void dtoMethods_returnEmptyWhenNoAircraft() {
        when(conflictDetector.calculateAllConflicts(anyList())).thenReturn(Map.of());

        assertThat(conflictAlertService.getCriticalAlerts()).isEmpty();
        assertThat(conflictAlertService.getSeparationViolationAlerts()).isEmpty();
        assertThat(conflictAlertService.getAircraftConflicts("X")).isEmpty();

        ConflictStatisticsDto stats = conflictAlertService.getConflictStatistics();
        assertThat(stats.totalConflicts()).isZero();
        assertThat(stats.redConflictCount()).isZero();
    }

    @Test
    @DisplayName("ConflictAlertDto has valid structure when conflicts detected")
    void getAircraftConflicts_returnsValidDtoStructureWhenConflictExists() {
        RiskAssessment assessment = new RiskAssessment(
                50.0, 120.0, 3.0, 800.0, false,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(new ConflictDetector.ConflictPair("CF1", "CF2"), assessment));

        List<ConflictAlertDto> results = conflictAlertService.getAircraftConflicts("CF1");

        assertThat(results).hasSize(1);
        ConflictAlertDto first = results.get(0);
        assertThat(first.callsignA()).isEqualTo("CF1");
        assertThat(first.callsignB()).isEqualTo("CF2");
        assertThat(first.riskLevel()).isEqualTo(50.0);
        assertThat(first.alertLevel()).isEqualTo("WHITE_CONFLICT");
        assertThat(first.requiredHorizontalSeparationNm()).isEqualTo(3.0);
        assertThat(first.horizontalMinimumKind()).isEqualTo(HorizontalMinimumKind.TERMINAL);
        assertThat(first.wakeLeaderCategory()).isNull();
        assertThat(first.wakeFollowerCategory()).isNull();
    }

    @Test
    @DisplayName("toDto exposes WAKE kind and H-M categories for heavy-then-medium (M1/M5)")
    void getAircraftConflicts_exposesWakeMinimumOnDto() {
        RiskAssessment assessment = new RiskAssessment(
                55.0, 90.0, 4.2, 800.0, true,
                AppliedHorizontalSeparation.wake(
                        5.0, WakeTurbulenceCategory.HEAVY, WakeTurbulenceCategory.MEDIUM));
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(new ConflictDetector.ConflictPair("Hvy1", "Med1"), assessment));

        List<ConflictAlertDto> results = conflictAlertService.getAircraftConflicts("Med1");

        assertThat(results).hasSize(1);
        ConflictAlertDto first = results.get(0);
        assertThat(first.requiredHorizontalSeparationNm()).isEqualTo(5.0);
        assertThat(first.horizontalMinimumKind()).isEqualTo(HorizontalMinimumKind.WAKE);
        assertThat(first.wakeLeaderCategory()).isEqualTo(WakeCategoryCode.H);
        assertThat(first.wakeFollowerCategory()).isEqualTo(WakeCategoryCode.M);
    }

    @Test
    @DisplayName("getAircraftConflicts uses pair boundary matching instead of substring contains")
    void getAircraftConflicts_filtersByPairBoundary() {
        RiskAssessment related = riskAssessment(40.0, 90.0, 4.0, 1200.0, false);
        RiskAssessment unrelatedButContaining = riskAssessment(60.0, 80.0, 3.5, 900.0, false);
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(
                        new ConflictDetector.ConflictPair("A", "B"), related,
                        new ConflictDetector.ConflictPair("JA1-A", "CF2"), unrelatedButContaining
                ));

        List<ConflictAlertDto> results = conflictAlertService.getAircraftConflicts("A");

        assertThat(results).hasSize(1);
        assertThat(results.get(0).callsignA()).isEqualTo("A");
        assertThat(results.get(0).callsignB()).isEqualTo("B");
    }

    @Test
    @DisplayName("getAllConflictAlertsAsDto returns DTO list")
    void getAllConflictAlertsAsDto_returnsDtoList() {
        RiskAssessment a1 = riskAssessment(10.0, 200.0, 8.0, 2000.0, false);
        RiskAssessment a2 = riskAssessment(80.0, 30.0, 2.0, 500.0, true);
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(
                        new ConflictDetector.ConflictPair("A", "B"), a1,
                        new ConflictDetector.ConflictPair("C", "D"), a2));

        List<ConflictAlertDto> result = conflictAlertService.getAllConflictAlertsAsDto();

        assertThat(result).hasSize(2);
        assertThat(result).anySatisfy(alert -> {
            assertThat(alert.callsignA()).isEqualTo("A");
            assertThat(alert.callsignB()).isEqualTo("B");
            assertThat(alert.riskLevel()).isEqualTo(10.0);
        });
        assertThat(result).anySatisfy(alert -> {
            assertThat(alert.callsignA()).isEqualTo("C");
            assertThat(alert.callsignB()).isEqualTo("D");
            assertThat(alert.riskLevel()).isEqualTo(80.0);
            assertThat(alert.conflictPredicted()).isTrue();
        });
    }

    @Test
    @DisplayName("getFilteredConflictAlertsAsDto filters by level and returns DTO list")
    void getFilteredConflictAlertsAsDto_filtersByLevel() {
        RiskAssessment safe = riskAssessment(10.0, 200.0, 8.0, 2000.0, false);
        RiskAssessment white = riskAssessment(50.0, 120.0, 4.0, 1200.0, false);
        RiskAssessment red = riskAssessment(85.0, 45.0, 2.0, 600.0, true);
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(
                        new ConflictDetector.ConflictPair("A", "B"), safe,
                        new ConflictDetector.ConflictPair("C", "D"), white,
                        new ConflictDetector.ConflictPair("E", "F"), red));

        List<ConflictAlertDto> result =
                conflictAlertService.getFilteredConflictAlertsAsDto("WHITE_CONFLICT");

        assertThat(result).hasSize(2);
        assertThat(result).anySatisfy(alert -> {
            assertThat(alert.callsignA()).isEqualTo("C");
            assertThat(alert.callsignB()).isEqualTo("D");
        });
        assertThat(result).anySatisfy(alert -> {
            assertThat(alert.callsignA()).isEqualTo("E");
            assertThat(alert.callsignB()).isEqualTo("F");
        });
        assertThat(result).noneSatisfy(alert -> {
            assertThat(alert.callsignA()).isEqualTo("A");
            assertThat(alert.callsignB()).isEqualTo("B");
        });
    }

    @Test
    @DisplayName("getFilteredConflictAlertsAsDto throws on invalid level")
    void getFilteredConflictAlertsAsDto_throwsOnInvalidLevel() {
        Assertions.assertThrows(InvalidParameterException.class,
                () -> conflictAlertService.getFilteredConflictAlertsAsDto("INVALID"));
    }

    @Test
    @DisplayName("getConflictStatistics aggregates counts correctly")
    void getConflictStatistics_aggregatesCorrectly() {
        RiskAssessment safe = riskAssessment(10.0, 200.0, 8.0, 2000.0, false);
        RiskAssessment white1 = riskAssessment(50.0, 120.0, 4.0, 1200.0, false);
        RiskAssessment white2 = riskAssessment(60.0, 90.0, 3.5, 1100.0, true);
        RiskAssessment red = riskAssessment(85.0, 45.0, 2.0, 600.0, true);
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(
                        new ConflictDetector.ConflictPair("A", "B"), safe,
                        new ConflictDetector.ConflictPair("C", "D"), white1,
                        new ConflictDetector.ConflictPair("E", "F"), white2,
                        new ConflictDetector.ConflictPair("G", "H"), red));

        ConflictStatisticsDto result = conflictAlertService.getConflictStatistics();

        assertThat(result.totalConflicts()).isEqualTo(4);
        assertThat(result.safeCount()).isEqualTo(1);
        assertThat(result.whiteConflictCount()).isEqualTo(2);
        assertThat(result.redConflictCount()).isEqualTo(1);
        assertThat(result.separationViolationCount()).isEqualTo(2);
        assertThat(result.maxRiskLevel()).isEqualTo(85.0);
        assertThat(result.avgRiskLevel()).isEqualTo((10.0 + 50.0 + 60.0 + 85.0) / 4.0);
    }

    @Test
    @DisplayName("DTO exposes currentSeparationViolation; Sep counts current OR predicted")
    void separationAlerts_includeCurrentOrPredicted() {
        RiskAssessment currentOnly = new RiskAssessment(
                12.6, Double.POSITIVE_INFINITY, 2.7, 2330.0, false, true,
                3.1, 680.0,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
        RiskAssessment predictedOnly = new RiskAssessment(
                55.0, 90.0, 2.5, 400.0, true, false,
                4.0, 1200.0,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
        RiskAssessment neither = new RiskAssessment(
                10.0, 200.0, 8.0, 2000.0, false, false,
                AppliedHorizontalSeparation.base(5.0, HorizontalMinimumKind.ENROUTE));
        when(conflictDetector.calculateAllConflicts(anyList()))
                .thenReturn(Map.of(
                        new ConflictDetector.ConflictPair("CUR1", "CUR2"), currentOnly,
                        new ConflictDetector.ConflictPair("PRED1", "PRED2"), predictedOnly,
                        new ConflictDetector.ConflictPair("OK1", "OK2"), neither));

        List<ConflictAlertDto> sep = conflictAlertService.getSeparationViolationAlerts();
        assertThat(sep).hasSize(2);
        assertThat(sep).anySatisfy(dto -> {
            assertThat(dto.currentSeparationViolation()).isTrue();
            assertThat(dto.conflictPredicted()).isFalse();
            assertThat(dto.alertLevel()).isNotEqualTo("SAFE");
            assertThat(dto.riskLevel()).isGreaterThanOrEqualTo(30.0);
            assertThat(dto.currentHorizontalDistance()).isEqualTo(3.1);
            assertThat(dto.currentVerticalDistance()).isEqualTo(680.0);
            assertThat(dto.closestHorizontalDistance()).isEqualTo(2.7);
            assertThat(dto.closestVerticalDistance()).isEqualTo(2330.0);
        });
        assertThat(sep).anySatisfy(dto -> {
            assertThat(dto.conflictPredicted()).isTrue();
            assertThat(dto.currentSeparationViolation()).isFalse();
        });

        ConflictStatisticsDto stats = conflictAlertService.getConflictStatistics();
        assertThat(stats.separationViolationCount()).isEqualTo(2);
    }
}
