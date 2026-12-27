package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionLimits;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionRecorder;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.WaypointAction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherAlertDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw.MsawDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.AircraftRepositoryInMemory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.AircraftLocationDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

class GetAllAircraftLocationsDynamicEtaTest {

    private static final Instant T0 = Instant.parse("2026-12-20T12:00:00Z");
    private static final String STORED_ETA = AtcSimulatorConstants.DEFAULT_SIMULATION_ETA.toString();
    private static final double LAT = 35.0;
    private static final double LON = 139.0;

    private AircraftRepository aircraftRepository;
    private ConflictAlertService conflictAlertService;
    private MsawDetector msawDetector;
    private SessionRecorder sessionRecorder;
    private GetAllAircraftLocationsWithRiskUseCase locationsUseCase;

    @BeforeEach
    void setUp() {
        aircraftRepository = new AircraftRepositoryInMemory();
        ConflictDetector conflictDetector = mock(ConflictDetector.class);
        conflictAlertService = new ConflictAlertServiceImpl(conflictDetector, aircraftRepository);
        msawDetector = mock(MsawDetector.class);
        when(msawDetector.detectAlert(any())).thenReturn(null);
        when(conflictDetector.calculateAllConflicts(any())).thenReturn(Map.of());
        WeatherAlertDetector weatherAlertDetector = mock(WeatherAlertDetector.class);
        when(weatherAlertDetector.detectAlert(any())).thenReturn(null);
        sessionRecorder = new SessionRecorder(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                Clock.fixed(T0, ZoneOffset.UTC),
                SessionLimits.DEFAULT);
        locationsUseCase = new GetAllAircraftLocationsWithRiskUseCase(
                aircraftRepository,
                conflictAlertService,
                msawDetector,
                weatherAlertDetector,
                sessionRecorder);
    }

    @Test
    void returnsDynamicEtaForAircraftOnFlightPlan() {
        FixPosition wp = offset(90.0, 60.0);
        CommercialAircraft aircraft = commercial("DYN01", 300.0);
        aircraft.setFlightPlan(plan("DYN01", wp));
        aircraftRepository.add(aircraft);

        sessionRecorder.startSession("dynamic-eta");
        for (int i = 0; i < 5; i++) {
            sessionRecorder.recordTick();
        }

        Instant simNow = sessionRecorder.currentSimulationInstant();
        assertThat(simNow).isEqualTo(T0.plusSeconds(5));

        String expected = EtaCalculator.calculate(aircraft, simNow).orElseThrow();
        AircraftLocationDto dto = locationsUseCase.execute("DYN01");

        assertThat(dto.eta()).isEqualTo(expected);
        assertThat(dto.eta()).isNotEqualTo(STORED_ETA);
        assertThat(dto.eta()).endsWith("Z");
    }

    @Test
    void fallsBackToStoredEtaWhenHolding() {
        FixPosition holdFix = offset(90.0, 5.0);
        CommercialAircraft aircraft = commercial("HLD01", 250.0);
        aircraft.setFlightPlan(plan("HLD01", holdFix, offset(90.0, 40.0)));
        aircraft.setHoldAtFix(holdFix, new HoldInstruction(
                "WP1", HoldTurnDirection.RIGHT, 90.0, new HoldLeg.DistanceNm(5.0)));
        aircraftRepository.add(aircraft);
        sessionRecorder.startSession("hold-fallback");

        AircraftLocationDto dto = locationsUseCase.execute("HLD01");

        assertThat(dto.eta()).isEqualTo(STORED_ETA);
        assertThat(dto.navigationMode()).isEqualTo("HOLDING");
    }

    @Test
    void fallsBackToStoredEtaWithoutFlightPlan() {
        CommercialAircraft aircraft = commercial("NOP01", 250.0);
        aircraftRepository.add(aircraft);
        sessionRecorder.startSession("no-plan");

        AircraftLocationDto dto = locationsUseCase.execute("NOP01");

        assertThat(aircraft.getFlightPlan()).isNull();
        assertThat(dto.eta()).isEqualTo(STORED_ETA);
    }

    private static CommercialAircraft commercial(String callsign, double groundSpeedKt) {
        return new CommercialAircraft(
                new Callsign(callsign),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(LAT), new Longitude(LON), new Altitude(10_000)),
                new AircraftVector(new Heading(90), new GroundSpeed(groundSpeedKt), new VerticalSpeed(0)),
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                STORED_ETA);
    }

    private static FlightPlan plan(String callsign, FixPosition... fixes) {
        List<FlightPlanWaypoint> waypoints = java.util.stream.IntStream.range(0, fixes.length)
                .mapToObj(i -> new FlightPlanWaypoint(
                        "WP" + (i + 1),
                        fixes[i],
                        null,
                        null,
                        AltitudeConstraint.NONE,
                        WaypointAction.CONTINUE))
                .toList();
        return new FlightPlan(
                new Callsign(callsign),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJAA")),
                waypoints,
                new Altitude(30_000),
                new GroundSpeed(400));
    }

    private static FixPosition offset(double bearingDeg, double distanceNm) {
        double[] ll = GeodeticUtils.offsetPointNm(LAT, LON, bearingDeg, distanceNm);
        return new FixPosition(new Latitude(ll[0]), new Longitude(ll[1]));
    }
}
