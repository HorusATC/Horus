package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.WakeTurbulenceCategory;

/**
 * ICAO wake category letter exposed on conflict API (J/H/M/L).
 */
public enum WakeCategoryCode {
    J,
    H,
    M,
    L;

    public static WakeCategoryCode from(WakeTurbulenceCategory category) {
        if (category == null) {
            return null;
        }
        return switch (category) {
            case SUPER -> J;
            case HEAVY -> H;
            case MEDIUM -> M;
            case LIGHT -> L;
        };
    }
}
