package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

public record TrackSample(
        SimTime simTime,
        String callsign,
        double latitudeDeg,
        double longitudeDeg,
        double altitudeFt,
        double groundSpeedKt,
        double headingDeg,
        double trackDeg,
        double verticalSpeedFpm,
        String squawk,
        double riskLevel,
        Optional<MsawAlertType> msaw) {
    public TrackSample {
        if (callsign == null || callsign.isBlank()) {
            throw new IllegalArgumentException("callsign is required");
        }
        if (msaw == null) {
            throw new IllegalArgumentException("msaw must not be null");
        }
    }
}
