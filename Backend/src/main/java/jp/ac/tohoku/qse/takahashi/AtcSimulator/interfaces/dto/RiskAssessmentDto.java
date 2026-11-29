package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;

/**
 * DTO for conflict risk assessment in map responses (e.g. /api/conflict/all).
 * Flattened from RiskAssessment to avoid domain leakage at API boundary.
 * pairId is the map key, so omitted here.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record RiskAssessmentDto(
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
