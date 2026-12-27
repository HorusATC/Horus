package jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.AircraftFactory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ConflictAlertService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherAlertTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCellIntensity;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.AircraftRepositoryInMemory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.CreateAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

class SessionRecorderTest {

    private static final Instant T0 = Instant.parse("2026-12-06T00:00:00Z");
    private static final double RJTT_LAT = 35.5494;
    private static final double RJTT_LON = 139.7798;

    private AircraftRepository aircraftRepository;
    private ConflictAlertService conflictAlertService;
    private MsawDetector msawDetector;
    private WeatherAlertDetector weatherAlertDetector;
    private Clock clock;
    private SessionRecorder recorder;

    @BeforeEach
    void setUp() {
        aircraftRepository = new AircraftRepositoryInMemory();
        conflictAlertService = mock(ConflictAlertService.class);
        msawDetector = mock(MsawDetector.class);
        weatherAlertDetector = mock(WeatherAlertDetector.class);
        when(conflictAlertService.getAllConflictAlerts()).thenReturn(Map.of());
        when(msawDetector.detectAlert(any())).thenReturn(null);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(null);
        clock = Clock.fixed(T0, ZoneOffset.UTC);
        recorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                clock,
                SessionLimits.DEFAULT);
    }

    @Test
    void tenTicksProduceTenTimesAircraftRowsWithSimTimeZeroToNine() {
        aircraftRepository.add(aircraft("AAA001", RJTT_LAT, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("BBB002", RJTT_LAT + 0.5, RJTT_LON, 10000));
        recorder.startSession("ten-tick");

        for (int i = 0; i < 10; i++) {
            recorder.recordTick();
        }

        List<TrackSample> samples = recorder.trackSamplesSnapshot();
        assertThat(samples).hasSize(20);
        assertThat(samples.stream().map(s -> s.simTime().seconds()).distinct())
                .containsExactly(0L, 1L, 2L, 3L, 4L, 5L, 6L, 7L, 8L, 9L);
        assertThat(recorder.summary().simTimeSeconds()).isEqualTo(10);
        assertThat(recorder.currentSimTimeSeconds()).isEqualTo(10);
        assertThat(recorder.currentSimulationInstant()).isEqualTo(T0.plusSeconds(10));
        assertThat(recorder.summary().trackSampleCount()).isEqualTo(20);
    }

    @Test
    void currentSimulationInstantFallsBackToClockWhenNoSession() {
        assertThat(recorder.currentSimulationInstant()).isEqualTo(T0);
    }

    @Test
    void startSessionClearsSamplesEventsAndResetsSimTime() {
        aircraftRepository.add(aircraft("CLR001", RJTT_LAT, RJTT_LON, 10000));
        recorder.startSession("first");
        recorder.recordTick();
        recorder.recordOperatorInput(
                HttpVerb.POST, "/api/x", "/api/x", Optional.empty(), 200, "{}");
        assertThat(recorder.trackSamplesSnapshot()).isNotEmpty();
        assertThat(recorder.eventsSnapshot()).isNotEmpty();

        recorder.startSession("second");

        assertThat(recorder.trackSamplesSnapshot()).isEmpty();
        assertThat(recorder.eventsSnapshot()).isEmpty();
        assertThat(recorder.summary().simTimeSeconds()).isZero();
        assertThat(recorder.summary().scenarioName()).isEqualTo("second");
        assertThat(recorder.summary().droppedTrackSamples()).isZero();
        assertThat(recorder.summary().droppedEvents()).isZero();
    }

    @Test
    void conflictAlertEmitsOnRiseContinuesQuietAndClearsToSafe() {
        aircraftRepository.add(aircraft("AAA", RJTT_LAT, RJTT_LON, 5000));
        double[] offset = GeodeticUtils.offsetPointNm(RJTT_LAT, RJTT_LON, 0.0, 2.8);
        aircraftRepository.add(aircraft("BBB", offset[0], offset[1], 5000));
        ConflictPair pair = new ConflictPair("AAA", "BBB");
        assertThat(pair.callsignA()).isEqualTo("AAA");
        assertThat(pair.callsignB()).isEqualTo("BBB");

        RiskAssessment violation = new RiskAssessment(
                55.0, 30.0, 2.0, 100.0, true, true,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
        assertThat(violation.getAlertLevel()).isNotEqualTo(AlertLevel.SAFE);
        assertThat(violation.isCurrentSeparationViolation()).isTrue();

        recorder.startSession("stca");

        when(conflictAlertService.getAllConflictAlerts()).thenReturn(Map.of(pair, violation));
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);
        ConflictAlertChange rise = (ConflictAlertChange) recorder.eventsSnapshot().get(0);
        assertThat(rise.from()).isEqualTo(AlertLevel.SAFE);
        assertThat(rise.to()).isNotEqualTo(AlertLevel.SAFE);
        assertThat(rise.currentSeparationViolation()).isTrue();
        assertThat(rise.callsignA()).isEqualTo("AAA");
        assertThat(rise.callsignB()).isEqualTo("BBB");

        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);

        when(conflictAlertService.getAllConflictAlerts()).thenReturn(Map.of());
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(2);
        ConflictAlertChange clear = (ConflictAlertChange) recorder.eventsSnapshot().get(1);
        assertThat(clear.from()).isNotEqualTo(AlertLevel.SAFE);
        assertThat(clear.to()).isEqualTo(AlertLevel.SAFE);
        assertThat(clear.currentSeparationViolation()).isFalse();
    }

    @Test
    void conflictPairIsCanonicalRegardlessOfInputOrder() {
        ConflictPair ab = new ConflictPair("BRAVO", "ALPHA");
        assertThat(ab.callsignA()).isEqualTo("ALPHA");
        assertThat(ab.callsignB()).isEqualTo("BRAVO");

        aircraftRepository.add(aircraft("ALPHA", RJTT_LAT, RJTT_LON, 5000));
        aircraftRepository.add(aircraft("BRAVO", RJTT_LAT, RJTT_LON + 0.01, 5000));
        RiskAssessment violation = new RiskAssessment(
                40.0, 20.0, 1.5, 50.0, true, true,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));

        recorder.startSession("pair-order");
        when(conflictAlertService.getAllConflictAlerts()).thenReturn(Map.of(ab, violation));
        recorder.recordTick();

        ConflictAlertChange change = (ConflictAlertChange) recorder.eventsSnapshot().get(0);
        assertThat(change.callsignA()).isEqualTo("ALPHA");
        assertThat(change.callsignB()).isEqualTo("BRAVO");
    }

    @Test
    void msawEmitsOnRiseAndClearAndStaysQuietWhileHeld() {
        Aircraft ac = aircraft("MSAW1", 35.5, 139.5, 2000);
        aircraftRepository.add(ac);
        MsawAlert low = new MsawAlert(MsawAlertType.LOW, 1600.0, MsawTrigger.CURRENT);
        assertThat(Optional.of(MsawAlertType.LOW)).isNotEqualTo(Optional.empty());

        recorder.startSession("msaw");
        when(msawDetector.detectAlert(any())).thenReturn(low);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);
        MsawAlertChange rise = (MsawAlertChange) recorder.eventsSnapshot().get(0);
        assertThat(rise.from()).isEmpty();
        assertThat(rise.to()).contains(MsawAlertType.LOW);

        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);

        when(msawDetector.detectAlert(any())).thenReturn(null);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(2);
        MsawAlertChange clear = (MsawAlertChange) recorder.eventsSnapshot().get(1);
        assertThat(clear.from()).contains(MsawAlertType.LOW);
        assertThat(clear.to()).isEmpty();
    }

    @Test
    void recordTickCallsDetectAlertOncePerAircraft() {
        Aircraft ac = aircraft("ONCE1", RJTT_LAT, RJTT_LON, 2000);
        aircraftRepository.add(ac);
        MsawAlert low = new MsawAlert(MsawAlertType.LOW, 1600.0, MsawTrigger.CURRENT);
        when(msawDetector.detectAlert(any())).thenReturn(low);

        recorder.startSession("msaw-once");
        recorder.recordTick();

        verify(msawDetector, times(1)).detectAlert(ac);
        assertThat(recorder.trackSamplesSnapshot().get(0).msaw()).contains(MsawAlertType.LOW);
        assertThat(recorder.eventsSnapshot()).hasSize(1);
    }

    @Test
    void weatherEmitsOnOnsetIntensityTriggerChangeAndClear() {
        Aircraft ac = aircraft("WX001", RJTT_LAT, RJTT_LON, 20000);
        aircraftRepository.add(ac);
        WeatherAlert moderateInside =
                new WeatherAlert(WeatherCellIntensity.MODERATE, WeatherAlertTrigger.INSIDE);
        WeatherAlert heavyInside =
                new WeatherAlert(WeatherCellIntensity.HEAVY, WeatherAlertTrigger.INSIDE);
        WeatherAlert heavyPredicted =
                new WeatherAlert(WeatherCellIntensity.HEAVY, WeatherAlertTrigger.PREDICTED);

        recorder.startSession("weather");
        when(weatherAlertDetector.detectAlert(any())).thenReturn(moderateInside);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);
        WeatherAlertChange onset = (WeatherAlertChange) recorder.eventsSnapshot().get(0);
        assertThat(onset.from()).isEmpty();
        assertThat(onset.to()).contains(moderateInside);

        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);

        when(weatherAlertDetector.detectAlert(any())).thenReturn(heavyInside);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(2);
        WeatherAlertChange intensity = (WeatherAlertChange) recorder.eventsSnapshot().get(1);
        assertThat(intensity.from()).contains(moderateInside);
        assertThat(intensity.to()).contains(heavyInside);

        when(weatherAlertDetector.detectAlert(any())).thenReturn(heavyPredicted);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(3);
        WeatherAlertChange trigger = (WeatherAlertChange) recorder.eventsSnapshot().get(2);
        assertThat(trigger.from()).contains(heavyInside);
        assertThat(trigger.to()).contains(heavyPredicted);

        when(weatherAlertDetector.detectAlert(any())).thenReturn(null);
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(4);
        WeatherAlertChange clear = (WeatherAlertChange) recorder.eventsSnapshot().get(3);
        assertThat(clear.from()).contains(heavyPredicted);
        assertThat(clear.to()).isEmpty();
    }

    @Test
    void weatherDiffsEmitInCallsignOrder() {
        Aircraft alpha = aircraft("ALPHA", RJTT_LAT, RJTT_LON, 20000);
        Aircraft bravo = aircraft("BRAVO", RJTT_LAT + 0.1, RJTT_LON, 20000);
        aircraftRepository.add(bravo);
        aircraftRepository.add(alpha);
        WeatherAlert alert = new WeatherAlert(WeatherCellIntensity.HEAVY, WeatherAlertTrigger.INSIDE);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(alert);

        recorder.startSession("weather-order");
        recorder.recordTick();

        List<SessionEvent> events = recorder.eventsSnapshot();
        assertThat(events).hasSize(2);
        assertThat(((WeatherAlertChange) events.get(0)).callsign()).isEqualTo("ALPHA");
        assertThat(((WeatherAlertChange) events.get(1)).callsign()).isEqualTo("BRAVO");
    }

    @Test
    void startSessionClearsWeatherStateSoOnsetCanReemit() {
        Aircraft ac = aircraft("WXRST", RJTT_LAT, RJTT_LON, 20000);
        aircraftRepository.add(ac);
        WeatherAlert alert = new WeatherAlert(WeatherCellIntensity.HEAVY, WeatherAlertTrigger.INSIDE);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(alert);

        recorder.startSession("weather-first");
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);

        recorder.startSession("weather-second");
        recorder.recordTick();
        assertThat(recorder.eventsSnapshot()).hasSize(1);
        WeatherAlertChange onset = (WeatherAlertChange) recorder.eventsSnapshot().get(0);
        assertThat(onset.from()).isEmpty();
        assertThat(onset.to()).contains(alert);
    }

    @Test
    void recordTickCallsWeatherDetectAlertOncePerAircraft() {
        Aircraft ac = aircraft("WXONCE", RJTT_LAT, RJTT_LON, 20000);
        aircraftRepository.add(ac);
        WeatherAlert alert = new WeatherAlert(WeatherCellIntensity.MODERATE, WeatherAlertTrigger.PREDICTED);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(alert);

        recorder.startSession("weather-once");
        recorder.recordTick();

        verify(weatherAlertDetector, times(1)).detectAlert(ac);
        assertThat(recorder.eventsSnapshot()).hasSize(1);
    }

    @Test
    void smallTrackLimitDropsOldestAndCountsDropped() {
        SessionLimits tight = new SessionLimits(3, 100, 65_536);
        recorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                clock,
                tight);
        aircraftRepository.add(aircraft("LIM1", RJTT_LAT, RJTT_LON, 10000));
        recorder.startSession("limits-track");

        for (int i = 0; i < 5; i++) {
            recorder.recordTick();
        }

        List<TrackSample> samples = recorder.trackSamplesSnapshot();
        assertThat(samples).hasSize(3);
        assertThat(samples.get(0).simTime().seconds()).isEqualTo(2L);
        assertThat(samples.get(2).simTime().seconds()).isEqualTo(4L);
        assertThat(recorder.summary().droppedTrackSamples()).isEqualTo(2);
    }

    @Test
    void smallEventLimitDropsOldestAndCountsDropped() {
        SessionLimits tight = new SessionLimits(100, 2, 65_536);
        recorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                clock,
                tight);
        recorder.startSession("limits-event");

        recorder.recordOperatorInput(HttpVerb.POST, "/a", "/a", Optional.empty(), 200, "1");
        recorder.recordOperatorInput(HttpVerb.POST, "/b", "/b", Optional.empty(), 200, "2");
        recorder.recordOperatorInput(HttpVerb.POST, "/c", "/c", Optional.empty(), 200, "3");

        List<SessionEvent> events = recorder.eventsSnapshot();
        assertThat(events).hasSize(2);
        assertThat(((OperatorInput) events.get(0)).path()).isEqualTo("/b");
        assertThat(((OperatorInput) events.get(1)).path()).isEqualTo("/c");
        assertThat(recorder.summary().droppedEvents()).isEqualTo(1);
    }

    @Test
    void bodyOverMaxBytesIsTruncated() {
        SessionLimits tight = new SessionLimits(100, 100, 8);
        recorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                clock,
                tight);
        recorder.startSession("body");
        String body = "abcdefghij";
        assertThat(body.getBytes(StandardCharsets.UTF_8).length).isGreaterThan(8);

        recorder.recordOperatorInput(
                HttpVerb.POST, "/api/x", "/api/x", Optional.empty(), 200, body);

        OperatorInput event = (OperatorInput) recorder.eventsSnapshot().get(0);
        assertThat(event.bodyTruncated()).isTrue();
        assertThat(event.body().getBytes(StandardCharsets.UTF_8).length).isEqualTo(8);
        assertThat(event.body()).isEqualTo("abcdefgh");
    }

    @Test
    void recordTickAfterNextStepCapturesMovedPosition() {
        Aircraft ac = aircraft("MOV1", RJTT_LAT, RJTT_LON, 10000);
        aircraftRepository.add(ac);
        double latBefore = ac.getAircraftPosition().latitude.toDouble();
        double lonBefore = ac.getAircraftPosition().longitude.toDouble();
        recorder.startSession("moved");

        aircraftRepository.nextStep(1.0);
        recorder.recordTick();

        TrackSample sample = recorder.trackSamplesSnapshot().get(0);
        boolean moved = sample.latitudeDeg() != latBefore || sample.longitudeDeg() != lonBefore;
        assertThat(moved)
                .as("sample must reflect post-nextStep position (recordTick after nextStep)")
                .isTrue();
    }

    @Test
    void operatorInputUsesCurrentSimTimeEvenWithoutTicks() {
        recorder.startSession("ops");
        recorder.recordOperatorInput(
                HttpVerb.PUT, "/simulation/speed", "/simulation/speed", Optional.empty(), 200, "{}");
        OperatorInput event = (OperatorInput) recorder.eventsSnapshot().get(0);
        assertThat(event.simTime().seconds()).isZero();
        assertThat(event.wallTime()).isEqualTo(T0);
        assertThat(event.method()).isEqualTo(HttpVerb.PUT);
        assertThat(event.status()).isEqualTo(200);
    }

    @Test
    void summaryBeforeStartSessionHasNullScenario() {
        SessionSummary summary = recorder.summary();
        assertThat(summary.scenarioName()).isNull();
        assertThat(summary.startedAtUtc()).isNull();
        assertThat(summary.trackSampleCount()).isZero();
        assertThat(summary.eventCount()).isZero();
    }

    @Test
    void recordTickWithoutSessionDoesNotGrowSamples() {
        aircraftRepository.add(aircraft("NOS1", RJTT_LAT, RJTT_LON, 10000));
        recorder.recordTick();
        assertThat(recorder.trackSamplesSnapshot()).isEmpty();
    }

    private static Aircraft aircraft(String callsign, double lat, double lon, int altFt) {
        return AircraftFactory.createCommercialAircraft(new CreateAircraftDto(
                callsign, lat, lon, altFt, 250, 0, 90,
                "B738", "HND", "RJTT", "NRT", "RJAA", "2026-12-06T00:00:00Z"));
    }
}
