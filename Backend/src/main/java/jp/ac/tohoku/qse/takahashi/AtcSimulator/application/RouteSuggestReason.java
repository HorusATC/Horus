package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

/** Wire tokens for GET /ats/route/suggest {@code reason}. */
public enum RouteSuggestReason {
    REJECT,
    NO_AIRPORT,
    NO_NEAREST_FIX,
    SAME_FIX,
    OK_ASTAR,
    FALLBACK_NO_PATH
}
