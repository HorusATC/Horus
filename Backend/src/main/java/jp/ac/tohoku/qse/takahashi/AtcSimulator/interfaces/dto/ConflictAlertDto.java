package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;

import jakarta.validation.constraints.NotNull;

/**
 * DTO for conflict alert API response.
 * Flattened from RiskAssessment to avoid domain leakage at API boundary.
 * Additive fields: requiredHorizontalSeparationNm, horizontalMinimumKind, wake categories when WAKE.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ConflictAlertDto(
    @NotNull String callsignA,
    @NotNull String callsignB,
    double riskLevel,
    @NotNull String alertLevel,
    double timeToClosest,
    double closestHorizontalDistance,
    double closestVerticalDistance,
    boolean conflictPredicted,
    boolean currentSeparationViolation,
    double currentHorizontalDistance,
    double currentVerticalDistance,
    double requiredHorizontalSeparationNm,
    @NotNull HorizontalMinimumKind horizontalMinimumKind,
    WakeCategoryCode wakeLeaderCategory,
    WakeCategoryCode wakeFollowerCategory
) {}
