package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;

public record ConflictAlertChange(
        SimTime simTime,
        Instant wallTime,
        String callsignA,
        String callsignB,
        AlertLevel from,
        AlertLevel to,
        boolean currentSeparationViolation) implements SessionEvent {
    public ConflictAlertChange {
        if (simTime == null || wallTime == null || from == null || to == null) {
            throw new IllegalArgumentException("simTime, wallTime, from and to are required");
        }
        if (callsignA == null || callsignB == null) {
            throw new IllegalArgumentException("callsigns are required");
        }
        if (callsignA.compareTo(callsignB) > 0) {
            String swap = callsignA;
            callsignA = callsignB;
            callsignB = swap;
        }
    }
}
