package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

public record SessionLimits(int maxTrackSamples, int maxEvents, int maxBodyBytes) {
    // 720_000 ≈ 50 aircraft × 4 h at 1 sample/s; 64 KiB caps request bodies kept in memory.
    public static final SessionLimits DEFAULT = new SessionLimits(720_000, 100_000, 65_536);

    public SessionLimits {
        if (maxTrackSamples < 1 || maxEvents < 1 || maxBodyBytes < 1) {
            throw new IllegalArgumentException("session limits must be positive");
        }
    }
}
