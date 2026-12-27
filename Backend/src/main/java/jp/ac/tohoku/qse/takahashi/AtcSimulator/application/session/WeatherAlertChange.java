package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import java.time.Instant;
import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;

public record WeatherAlertChange(
        SimTime simTime,
        Instant wallTime,
        String callsign,
        Optional<WeatherAlert> from,
        Optional<WeatherAlert> to) implements SessionEvent {
    public WeatherAlertChange {
        if (simTime == null || wallTime == null || callsign == null || from == null || to == null) {
            throw new IllegalArgumentException("weather alert change fields are required");
        }
    }
}
