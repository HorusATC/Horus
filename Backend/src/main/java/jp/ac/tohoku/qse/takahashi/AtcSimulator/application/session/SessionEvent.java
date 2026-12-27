package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;

public sealed interface SessionEvent
        permits OperatorInput, ConflictAlertChange, MsawAlertChange, WeatherAlertChange {
    SimTime simTime();

    Instant wallTime();
}
