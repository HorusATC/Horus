package jp.ac.tohoku.qse.takahashi.AtcSimulator.config;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionLimits;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;

@Configuration
public class SessionRecordingConfig {

    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    public SessionLimits sessionLimits() {
        return SessionLimits.DEFAULT;
    }

    @Bean
    public SessionRecorder sessionRecorder(
            AircraftRepository aircraftRepository,
            ConflictAlertService conflictAlertService,
            MsawDetector msawDetector,
            WeatherAlertDetector weatherAlertDetector,
            Clock clock,
            SessionLimits sessionLimits) {
        return new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                clock,
                sessionLimits);
    }
}
