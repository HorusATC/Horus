package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;

public record MsawAlertChange(
        SimTime simTime,
        Instant wallTime,
        String callsign,
        Optional<MsawAlertType> from,
        Optional<MsawAlertType> to) implements SessionEvent {
    public MsawAlertChange {
        if (simTime == null || wallTime == null || callsign == null || from == null || to == null) {
            throw new IllegalArgumentException("msaw alert change fields are required");
        }
    }
}
