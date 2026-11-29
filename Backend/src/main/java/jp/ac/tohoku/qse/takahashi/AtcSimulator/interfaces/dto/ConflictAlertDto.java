package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;

/**
 * DTO for conflict alert API response.
 * Flattened from RiskAssessment to avoid domain leakage at API boundary.
 * Additive fields: requiredHorizontalSeparationNm, horizontalMinimumKind, wake categories when WAKE.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ConflictAlertDto(
    String callsignA,
    String callsignB,
    double riskLevel,
    String alertLevel,
    double timeToClosest,
    double closestHorizontalDistance,
    double closestVerticalDistance,
    boolean conflictPredicted,
    boolean currentSeparationViolation,
    double currentHorizontalDistance,
    double currentVerticalDistance,
    double requiredHorizontalSeparationNm,
    HorizontalMinimumKind horizontalMinimumKind,
    WakeCategoryCode wakeLeaderCategory,
    WakeCategoryCode wakeFollowerCategory
) {}
