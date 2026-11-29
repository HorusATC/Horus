package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.WakeTurbulenceCategory;

/**
 * Pair-specific horizontal separation minimum applied by STCA (NM + reason).
 */
public record AppliedHorizontalSeparation(
        double requiredNm,
        HorizontalMinimumKind kind,
        WakeTurbulenceCategory wakeLeaderCategory,
        WakeTurbulenceCategory wakeFollowerCategory
) {
    public AppliedHorizontalSeparation {
        if (requiredNm <= 0) {
            throw new IllegalArgumentException("requiredNm must be positive: " + requiredNm);
        }
        if (kind == null) {
            throw new IllegalArgumentException("kind must not be null");
        }
        if (kind == HorizontalMinimumKind.WAKE) {
            if (wakeLeaderCategory == null || wakeFollowerCategory == null) {
                throw new IllegalArgumentException("WAKE requires leader and follower categories");
            }
        } else if (wakeLeaderCategory != null || wakeFollowerCategory != null) {
            throw new IllegalArgumentException("Non-WAKE must not carry wake categories");
        }
    }

    public static AppliedHorizontalSeparation base(double requiredNm, HorizontalMinimumKind kind) {
        return new AppliedHorizontalSeparation(requiredNm, kind, null, null);
    }

    public static AppliedHorizontalSeparation wake(
            double requiredNm,
            WakeTurbulenceCategory leader,
            WakeTurbulenceCategory follower
    ) {
        return new AppliedHorizontalSeparation(requiredNm, HorizontalMinimumKind.WAKE, leader, follower);
    }
}
