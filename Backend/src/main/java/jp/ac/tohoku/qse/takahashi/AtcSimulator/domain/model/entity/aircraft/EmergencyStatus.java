package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

/**
 * Training emergency flag on an aircraft. Independent of SSR squawk
 * (7500/7600/7700 display remains a separate concern).
 */
public enum EmergencyStatus {
    NONE,
    MAYDAY,
    PAN_PAN
}
