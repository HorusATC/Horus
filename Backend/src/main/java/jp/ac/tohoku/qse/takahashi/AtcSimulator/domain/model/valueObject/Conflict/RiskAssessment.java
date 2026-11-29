package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.SeparationStandards.ENROUTE_HORIZONTAL_NM;

import java.util.Objects;

/**
 * 航空機間のコンフリクトリスク評価結果を表す値オブジェクト
 * CPA（Closest Point of Approach）分析による危険度評価情報を格納
 */
public class RiskAssessment {

    /** WHITE_CONFLICT 下限。現在の間隔欠如では SAFE に落とさない。 */
    private static final double MIN_RISK_FOR_CURRENT_VIOLATION = 30.0;

    /**
     * 危険度レベル（0-100）
     * 0: 完全に安全, 100: 極めて危険
     */
    private final double riskLevel;

    /**
     * 最接近までの時間（秒）
     * 負の値は既に最接近点を通過済みを示す
     */
    private final double timeToClosest;

    /**
     * 最接近時の水平距離（海里）
     */
    private final double closestHorizontalDistance;

    /**
     * 最接近時の垂直距離（フィート）
     */
    private final double closestVerticalDistance;

    /**
     * 現在の測地水平距離（海里）
     */
    private final double currentHorizontalDistance;

    /**
     * 現在の測地垂直距離（フィート）
     */
    private final double currentVerticalDistance;

    /**
     * 管制間隔欠如予測フラグ
     * true: 適用した水平基準未満かつ垂直 1000 フィート未満の予測
     */
    private final boolean isConflictPredicted;

    /**
     * 現在の測地隔離が適用海里未満かつ垂直 1000 ft 未満のとき true（TCPA / EPSILON 非依存）。
     */
    private final boolean currentSeparationViolation;

    /**
     * アラートレベル
     */
    private final AlertLevel alertLevel;

    /** Pair-specific horizontal separation minimum applied for this assessment. */
    private final AppliedHorizontalSeparation appliedHorizontalSeparation;

    /**
     * コンストラクタ
     *
     * @param riskLevel 危険度レベル（0-100）
     * @param timeToClosest 最接近までの時間（秒）
     * @param closestHorizontalDistance 最接近時の水平距離（海里）
     * @param closestVerticalDistance 最接近時の垂直距離（フィート）
     * @param isConflictPredicted 管制間隔欠如予測フラグ
     * @param currentSeparationViolation 現在の測地隔離欠如フラグ
     * @param currentHorizontalDistance 現在の測地水平距離（海里）
     * @param currentVerticalDistance 現在の測地垂直距離（フィート）
     * @param appliedHorizontalSeparation 当該ペアに適用した水平間隔基準
     * @throws IllegalArgumentException 無効な値が渡された場合
     */
    public RiskAssessment(double riskLevel, double timeToClosest,
                         double closestHorizontalDistance, double closestVerticalDistance,
                         boolean isConflictPredicted,
                         boolean currentSeparationViolation,
                         double currentHorizontalDistance, double currentVerticalDistance,
                         AppliedHorizontalSeparation appliedHorizontalSeparation) {
        validateRiskLevel(riskLevel);
        validateDistance(closestHorizontalDistance, "水平距離");
        validateDistance(closestVerticalDistance, "垂直距離");
        validateDistance(currentHorizontalDistance, "現在水平距離");
        validateDistance(currentVerticalDistance, "現在垂直距離");
        if (appliedHorizontalSeparation == null) {
            throw new IllegalArgumentException("appliedHorizontalSeparation must not be null");
        }

        // Current infringement must never remain SAFE (parallel / post-CPA discount).
        this.riskLevel = currentSeparationViolation
                ? Math.max(riskLevel, MIN_RISK_FOR_CURRENT_VIOLATION)
                : riskLevel;
        this.timeToClosest = timeToClosest;
        this.closestHorizontalDistance = closestHorizontalDistance;
        this.closestVerticalDistance = closestVerticalDistance;
        this.currentHorizontalDistance = currentHorizontalDistance;
        this.currentVerticalDistance = currentVerticalDistance;
        this.isConflictPredicted = isConflictPredicted;
        this.currentSeparationViolation = currentSeparationViolation;
        this.appliedHorizontalSeparation = appliedHorizontalSeparation;
        this.alertLevel = AlertLevel.fromRiskLevel(this.riskLevel);
    }

    public RiskAssessment(double riskLevel, double timeToClosest,
                         double closestHorizontalDistance, double closestVerticalDistance,
                         boolean isConflictPredicted,
                         boolean currentSeparationViolation,
                         AppliedHorizontalSeparation appliedHorizontalSeparation) {
        this(riskLevel, timeToClosest, closestHorizontalDistance, closestVerticalDistance,
                isConflictPredicted, currentSeparationViolation,
                closestHorizontalDistance, closestVerticalDistance, appliedHorizontalSeparation);
    }

    public RiskAssessment(double riskLevel, double timeToClosest,
                         double closestHorizontalDistance, double closestVerticalDistance,
                         boolean isConflictPredicted,
                         AppliedHorizontalSeparation appliedHorizontalSeparation) {
        this(riskLevel, timeToClosest, closestHorizontalDistance, closestVerticalDistance,
                isConflictPredicted, false, appliedHorizontalSeparation);
    }

    public RiskAssessment(double riskLevel, double timeToClosest,
                         double closestHorizontalDistance, double closestVerticalDistance,
                         boolean isConflictPredicted, double requiredHorizontalSeparationNm) {
        this(riskLevel, timeToClosest, closestHorizontalDistance, closestVerticalDistance,
                isConflictPredicted, false,
                AppliedHorizontalSeparation.base(requiredHorizontalSeparationNm, HorizontalMinimumKind.ENROUTE));
    }

    public RiskAssessment(double riskLevel, double timeToClosest,
                         double closestHorizontalDistance, double closestVerticalDistance,
                         boolean isConflictPredicted) {
        this(riskLevel, timeToClosest, closestHorizontalDistance, closestVerticalDistance,
                isConflictPredicted, ENROUTE_HORIZONTAL_NM);
    }

    private void validateRiskLevel(double riskLevel) {
        if (riskLevel < 0.0 || riskLevel > 100.0) {
            throw new IllegalArgumentException("危険度は0-100の範囲で指定してください: " + riskLevel);
        }
    }

    private void validateDistance(double distance, String type) {
        if (distance < 0.0) {
            throw new IllegalArgumentException(type + "は負の値にできません: " + distance);
        }
    }

    public double getRiskLevel() {
        return riskLevel;
    }

    public double getTimeToClosest() {
        return timeToClosest;
    }

    public double getClosestHorizontalDistance() {
        return closestHorizontalDistance;
    }

    public double getClosestVerticalDistance() {
        return closestVerticalDistance;
    }

    public double getCurrentHorizontalDistance() {
        return currentHorizontalDistance;
    }

    public double getCurrentVerticalDistance() {
        return currentVerticalDistance;
    }

    public boolean isConflictPredicted() {
        return isConflictPredicted;
    }

    public boolean isCurrentSeparationViolation() {
        return currentSeparationViolation;
    }

    /**
     * Sep / 違反バナー対象: 現在の欠如または CPA 予測のいずれか。
     */
    public boolean isSeparationAlert() {
        return currentSeparationViolation || isConflictPredicted;
    }

    public AlertLevel getAlertLevel() {
        return alertLevel;
    }

    public AppliedHorizontalSeparation getAppliedHorizontalSeparation() {
        return appliedHorizontalSeparation;
    }

    public double getRequiredHorizontalSeparationNm() {
        return appliedHorizontalSeparation.requiredNm();
    }

    public HorizontalMinimumKind getHorizontalMinimumKind() {
        return appliedHorizontalSeparation.kind();
    }

    /**
     * CPA 距離に基づく間隔欠如判定（現在隔離ではない）。
     * API / Sep の「現在違反」信号には使わないこと。
     *
     * @return CPA 水平が基準未満かつ垂直 1000 フィート未満の場合 true
     */
    public boolean isSeparationViolation() {
        return closestHorizontalDistance < getRequiredHorizontalSeparationNm()
                && closestVerticalDistance < 1000.0;
    }

    public boolean isUrgent() {
        return timeToClosest >= 0 && timeToClosest <= 60.0;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        RiskAssessment that = (RiskAssessment) o;
        return Double.compare(that.riskLevel, riskLevel) == 0 &&
               Double.compare(that.timeToClosest, timeToClosest) == 0 &&
               Double.compare(that.closestHorizontalDistance, closestHorizontalDistance) == 0 &&
               Double.compare(that.closestVerticalDistance, closestVerticalDistance) == 0 &&
               Double.compare(that.currentHorizontalDistance, currentHorizontalDistance) == 0 &&
               Double.compare(that.currentVerticalDistance, currentVerticalDistance) == 0 &&
               isConflictPredicted == that.isConflictPredicted &&
               currentSeparationViolation == that.currentSeparationViolation &&
               alertLevel == that.alertLevel &&
               Objects.equals(appliedHorizontalSeparation, that.appliedHorizontalSeparation);
    }

    @Override
    public int hashCode() {
        return Objects.hash(riskLevel, timeToClosest, closestHorizontalDistance,
                           closestVerticalDistance, currentHorizontalDistance, currentVerticalDistance,
                           isConflictPredicted, currentSeparationViolation,
                           alertLevel, appliedHorizontalSeparation);
    }

    @Override
    public String toString() {
        return String.format(
            "RiskAssessment{riskLevel=%.2f, timeToClosest=%.2f, " +
            "cpaH=%.2f NM, cpaV=%.0f ft, nowH=%.2f NM, nowV=%.0f ft, " +
            "conflictPredicted=%s, currentSeparationViolation=%s, alertLevel=%s, " +
            "requiredNm=%.1f, kind=%s}",
            riskLevel, timeToClosest, closestHorizontalDistance, closestVerticalDistance,
            currentHorizontalDistance, currentVerticalDistance,
            isConflictPredicted, currentSeparationViolation, alertLevel,
            getRequiredHorizontalSeparationNm(), getHorizontalMinimumKind()
        );
    }
}
