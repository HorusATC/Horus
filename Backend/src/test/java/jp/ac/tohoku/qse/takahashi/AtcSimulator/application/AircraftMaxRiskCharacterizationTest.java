package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionLimits;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.TrackSample;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AircraftMaxRisk;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AppliedHorizontalSeparation;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.HorizontalMinimumKind;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlert;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawAlertType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Msaw.MsawTrigger;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.AircraftRepositoryInMemory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.AircraftLocationDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ConflictStatisticsDto;

class AircraftMaxRiskCharacterizationTest {

    private static final Instant T0 = Instant.parse("2026-12-13T00:00:00Z");
    private static final double RJTT_LAT = 35.5494;
    private static final double RJTT_LON = 139.7798;

    private AircraftRepository aircraftRepository;
    private ConflictAlertService conflictAlertService;
    private MsawDetector msawDetector;
    private ConflictDetector conflictDetector;
    private GetAllAircraftLocationsWithRiskUseCase locationsUseCase;
    private SessionRecorder recorder;

    @BeforeEach
    void setUp() {
        aircraftRepository = new AircraftRepositoryInMemory();
        conflictDetector = mock(ConflictDetector.class);
        conflictAlertService = new ConflictAlertService(conflictDetector, aircraftRepository);
        msawDetector = mock(MsawDetector.class);
        when(msawDetector.detectAlert(any())).thenReturn(null);
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(Map.of());
        recorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                Clock.fixed(T0, ZoneOffset.UTC),
                SessionLimits.DEFAULT);
        WeatherAlertDetector weatherAlertDetector = mock(WeatherAlertDetector.class);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(null);
        locationsUseCase = new GetAllAircraftLocationsWithRiskUseCase(
                aircraftRepository, conflictAlertService, msawDetector, weatherAlertDetector, recorder);
    }

    @Test
    void locationRiskLevelMatchesMaxPairRiskIncludingThatAircraft() {
        aircraftRepository.add(aircraft("AAA001", RJTT_LAT, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("BBB002", RJTT_LAT + 0.02, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("CCC003", RJTT_LAT, RJTT_LON + 0.02, 10000));

        RiskAssessment ab = risk(40.0);
        RiskAssessment ac = risk(70.0);
        RiskAssessment bc = risk(55.0);
        assertThat(ab.getRiskLevel()).isNotEqualTo(ac.getRiskLevel());
        assertThat(ac.getRiskLevel()).isNotEqualTo(bc.getRiskLevel());

        Map<ConflictPair, RiskAssessment> pairs = Map.of(
                new ConflictPair("AAA001", "BBB002"), ab,
                new ConflictPair("AAA001", "CCC003"), ac,
                new ConflictPair("BBB002", "CCC003"), bc);
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(pairs);

        Map<String, Double> byCallsign = locationsUseCase.execute().stream()
                .collect(Collectors.toMap(AircraftLocationDto::callsign, AircraftLocationDto::riskLevel));

        assertThat(byCallsign.get("AAA001")).isEqualTo(70.0);
        assertThat(byCallsign.get("BBB002")).isEqualTo(55.0);
        assertThat(byCallsign.get("CCC003")).isEqualTo(70.0);

        Map<String, Double> fromPairs = expectedPerAircraftMax(pairs);
        assertThat(byCallsign).isEqualTo(fromPairs);
    }

    @Test
    void locationRiskLevelIsZeroWhenZeroOrOneAircraft() {
        assertThat(locationsUseCase.execute()).isEmpty();

        aircraftRepository.add(aircraft("SOLO1", RJTT_LAT, RJTT_LON, 10000));
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(Map.of());

        List<AircraftLocationDto> one = locationsUseCase.execute();
        assertThat(one).hasSize(1);
        assertThat(one.get(0).riskLevel()).isEqualTo(0.0);
    }

    @Test
    void forAircraftIgnoresSelfPairEvenWhenPresentInMap() {
        Aircraft a = aircraft("AAA001", RJTT_LAT, RJTT_LON, 10000);
        Aircraft b = aircraft("BBB002", RJTT_LAT + 0.02, RJTT_LON, 10000);
        RiskAssessment self = risk(99.0);
        RiskAssessment ab = risk(40.0);
        assertThat(self.getRiskLevel()).isNotEqualTo(ab.getRiskLevel());

        Map<ConflictPair, RiskAssessment> pairs = Map.of(
                new ConflictPair("AAA001", "AAA001"), self,
                new ConflictPair("AAA001", "BBB002"), ab);

        assertThat(AircraftMaxRisk.forAircraft("AAA001", pairs, List.of(a, b))).isEqualTo(40.0);
        assertThat(AircraftMaxRisk.forAircraft("BBB002", pairs, List.of(a, b))).isEqualTo(40.0);
    }

    @Test
    void tracksCsvRiskLevelMatchesLocationRiskAtOneDecimal() {
        aircraftRepository.add(aircraft("AAA001", RJTT_LAT, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("BBB002", RJTT_LAT + 0.02, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("CCC003", RJTT_LAT, RJTT_LON + 0.02, 10000));

        RiskAssessment ab = risk(41.4);
        RiskAssessment ac = risk(72.6);
        RiskAssessment bc = risk(55.0);
        assertThat(ab.getRiskLevel()).isNotEqualTo(ac.getRiskLevel());

        Map<ConflictPair, RiskAssessment> pairs = Map.of(
                new ConflictPair("AAA001", "BBB002"), ab,
                new ConflictPair("AAA001", "CCC003"), ac,
                new ConflictPair("BBB002", "CCC003"), bc);
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(pairs);

        Map<String, Double> locationRisk = locationsUseCase.execute().stream()
                .collect(Collectors.toMap(AircraftLocationDto::callsign, AircraftLocationDto::riskLevel));

        recorder.startSession("max-risk-csv");
        recorder.recordTick();
        Map<String, TrackSample> tracks = recorder.trackSamplesSnapshot().stream()
                .collect(Collectors.toMap(TrackSample::callsign, Function.identity()));

        for (String callsign : locationRisk.keySet()) {
            double location = locationRisk.get(callsign);
            double track = tracks.get(callsign).riskLevel();
            assertThat(track).isEqualTo(location);
            assertThat(String.format(Locale.ROOT, "%.1f", track))
                    .isEqualTo(String.format(Locale.ROOT, "%.1f", location));
        }
    }

    @Test
    void statisticsMaxRiskIsGlobalPairMaxAndCanExceedOneAircraftMax() {
        aircraftRepository.add(aircraft("AAA001", RJTT_LAT, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("BBB002", RJTT_LAT + 0.02, RJTT_LON, 10000));
        aircraftRepository.add(aircraft("CCC003", RJTT_LAT, RJTT_LON + 0.02, 10000));

        RiskAssessment ab = risk(40.0);
        RiskAssessment ac = risk(85.0);
        RiskAssessment bc = risk(50.0);
        assertThat(ab.getRiskLevel()).isNotEqualTo(ac.getRiskLevel());
        assertThat(bc.getRiskLevel()).isNotEqualTo(ac.getRiskLevel());

        Map<ConflictPair, RiskAssessment> pairs = Map.of(
                new ConflictPair("AAA001", "BBB002"), ab,
                new ConflictPair("AAA001", "CCC003"), ac,
                new ConflictPair("BBB002", "CCC003"), bc);
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(pairs);

        ConflictStatisticsDto stats = conflictAlertService.getConflictStatistics();
        Map<String, Double> locationRisk = locationsUseCase.execute().stream()
                .collect(Collectors.toMap(AircraftLocationDto::callsign, AircraftLocationDto::riskLevel));

        assertThat(stats.maxRiskLevel()).isEqualTo(85.0);
        assertThat(locationRisk.get("BBB002")).isEqualTo(50.0);
        assertThat(stats.maxRiskLevel()).isGreaterThan(locationRisk.get("BBB002"));
        assertThat(stats.maxRiskLevel())
                .isEqualTo(pairs.values().stream().mapToDouble(RiskAssessment::getRiskLevel).max().orElse(0.0));
    }

    @Test
    void tracksMsawAndEventsMatchDetectAlertWithoutChangingRecordedContent() {
        Aircraft target = aircraft("MSAW1", RJTT_LAT, RJTT_LON, 2000);
        aircraftRepository.add(target);
        MsawAlert low = new MsawAlert(MsawAlertType.LOW, 1600.0, MsawTrigger.CURRENT);
        when(msawDetector.detectAlert(any())).thenReturn(low);

        recorder.startSession("msaw-once");
        recorder.recordTick();

        TrackSample sample = recorder.trackSamplesSnapshot().get(0);
        assertThat(sample.msaw()).contains(MsawAlertType.LOW);
        assertThat(sample.msaw().map(Enum::name).orElse("")).isEqualTo("LOW");

        assertThat(recorder.eventsSnapshot()).hasSize(1);
        var rise = (jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.MsawAlertChange)
                recorder.eventsSnapshot().get(0);
        assertThat(rise.from()).isEmpty();
        assertThat(rise.to()).contains(MsawAlertType.LOW);

        AircraftLocationDto dto = locationsUseCase.execute().get(0);
        assertThat(dto.msawAlert()).isNotNull();
        assertThat(dto.msawAlert().type()).isEqualTo("LOW");
    }

    private static Map<String, Double> expectedPerAircraftMax(Map<ConflictPair, RiskAssessment> pairs) {
        Map<String, Double> max = new java.util.HashMap<>();
        for (Map.Entry<ConflictPair, RiskAssessment> entry : pairs.entrySet()) {
            ConflictPair pair = entry.getKey();
            double risk = entry.getValue().getRiskLevel();
            max.merge(pair.callsignA(), risk, Math::max);
            max.merge(pair.callsignB(), risk, Math::max);
        }
        return max;
    }

    private static RiskAssessment risk(double level) {
        return new RiskAssessment(
                level, 120.0, 3.0, 800.0, false,
                AppliedHorizontalSeparation.base(3.0, HorizontalMinimumKind.TERMINAL));
    }

    private static Aircraft aircraft(String callsign, double lat, double lon, int altFt) {
        return AircraftFactory.createCommercialAircraft(new jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.CreateAircraftDto(
                callsign, lat, lon, altFt, 250, 0, 90,
                "B738", "HND", "RJTT", "NRT", "RJAA", "2026-12-13T00:00:00Z"));
    }
}
