package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.NavigationMode;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.WaypointAction;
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
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.constants.AtcSimulatorConstants;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

class EtaCalculatorTest {

    private static final Instant SIM_NOW = Instant.parse("2026-12-20T10:00:00Z");
    private static final double ORIGIN_LAT = 35.0;
    private static final double ORIGIN_LON = 139.0;

    @Test
    void multiLegRouteYieldsExactEtaTimestamp() {
        FixPosition wp1 = fixOffset(90.0, 30.0);
        FixPosition wp2 = fixOffsetFrom(wp1, 90.0, 20.0);
        FixPosition wp3 = fixOffsetFrom(wp2, 90.0, 10.0);
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 360.0);
        aircraft.setFlightPlan(plan(wp1, wp2, wp3));

        double remainingNm = remainingDistanceNm(aircraft);
        long expectedSeconds = Math.round((remainingNm / 360.0) * 3600.0);
        String expected = SIM_NOW.plusSeconds(expectedSeconds).truncatedTo(ChronoUnit.SECONDS).toString();

        Optional<String> eta = EtaCalculator.calculate(aircraft, SIM_NOW);

        assertThat(eta).contains(expected);
        assertThat(eta.get()).endsWith("Z");
    }

    @Test
    void singleRemainingWaypointUsesDistanceToThatFixOnly() {
        FixPosition only = fixOffset(0.0, 60.0);
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 240.0);
        aircraft.setFlightPlan(plan(only));

        double remainingNm = GeodeticUtils.distanceToFix(aircraft.getAircraftPosition(), only);
        long expectedSeconds = Math.round((remainingNm / 240.0) * 3600.0);

        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW))
                .contains(SIM_NOW.plusSeconds(expectedSeconds).truncatedTo(ChronoUnit.SECONDS).toString());
    }

    @Test
    void fasterGroundSpeedYieldsEarlierEta() {
        FixPosition wp = fixOffset(90.0, 120.0);
        CommercialAircraft slow = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 180.0);
        CommercialAircraft fast = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 360.0);
        slow.setFlightPlan(plan(wp));
        fast.setFlightPlan(plan(wp));

        Instant slowEta = Instant.parse(EtaCalculator.calculate(slow, SIM_NOW).orElseThrow());
        Instant fastEta = Instant.parse(EtaCalculator.calculate(fast, SIM_NOW).orElseThrow());

        assertThat(fastEta).isBefore(slowEta);
    }

    @Test
    void groundSpeedBelowFloorReturnsEmpty() {
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 29.9);
        aircraft.setFlightPlan(plan(fixOffset(90.0, 10.0)));

        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW)).isEmpty();
    }

    @Test
    void groundSpeedExactlyAtFloorStillComputes() {
        CommercialAircraft aircraft = aircraftAt(
                ORIGIN_LAT, ORIGIN_LON, AtcSimulatorConstants.MIN_ETA_GROUND_SPEED_KNOTS);
        aircraft.setFlightPlan(plan(fixOffset(90.0, 10.0)));

        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW)).isPresent();
    }

    @Test
    void holdingModeReturnsEmpty() {
        FixPosition holdFix = fixOffset(90.0, 5.0);
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 250.0);
        aircraft.setFlightPlan(plan(holdFix, fixOffset(90.0, 50.0)));
        aircraft.setHoldAtFix(holdFix, new HoldInstruction(
                "WP1", HoldTurnDirection.RIGHT, 90.0, new HoldLeg.DistanceNm(5.0)));

        assertThat(aircraft.getNavigationMode()).isEqualTo(NavigationMode.HOLDING);
        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW)).isEmpty();
    }

    @Test
    void noFlightPlanReturnsEmpty() {
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 250.0);

        assertThat(aircraft.getFlightPlan()).isNull();
        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW)).isEmpty();
    }

    @Test
    void pastFinalWaypointReturnsEmpty() {
        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 250.0);
        aircraft.setFlightPlan(plan(fixOffset(90.0, 10.0)));
        aircraft.setCurrentWaypointIndex(1);

        assertThat(EtaCalculator.calculate(aircraft, SIM_NOW)).isEmpty();
    }

    @Test
    void usesProvidedSimulationInstantDeterministically() {
        Instant startedAt = Instant.parse("2026-12-20T08:00:00Z");
        long simTimeSeconds = 90L;
        Instant currentSim = startedAt.plusMillis(Math.round(simTimeSeconds * 1000.0));

        CommercialAircraft aircraft = aircraftAt(ORIGIN_LAT, ORIGIN_LON, 300.0);
        aircraft.setFlightPlan(plan(fixOffset(45.0, 25.0)));

        double remainingNm = remainingDistanceNm(aircraft);
        long remainingSeconds = Math.round((remainingNm / 300.0) * 3600.0);
        String expected = currentSim.plusSeconds(remainingSeconds).truncatedTo(ChronoUnit.SECONDS).toString();

        assertThat(EtaCalculator.calculate(aircraft, currentSim)).contains(expected);
        assertThat(EtaCalculator.calculate(aircraft, currentSim)).contains(expected);
    }

    private static double remainingDistanceNm(CommercialAircraft aircraft) {
        List<FlightPlanWaypoint> waypoints = aircraft.getFlightPlan().getWaypoints();
        int index = aircraft.getCurrentWaypointIndex();
        double remaining = GeodeticUtils.distanceToFix(
                aircraft.getAircraftPosition(), waypoints.get(index).getPosition());
        for (int i = index; i < waypoints.size() - 1; i++) {
            AircraftPosition a = new AircraftPosition(
                    waypoints.get(i).getPosition().latitude,
                    waypoints.get(i).getPosition().longitude,
                    new Altitude(0.0));
            AircraftPosition b = new AircraftPosition(
                    waypoints.get(i + 1).getPosition().latitude,
                    waypoints.get(i + 1).getPosition().longitude,
                    new Altitude(0.0));
            remaining += GeodeticUtils.calculateHorizontalDistance(a, b);
        }
        return remaining;
    }

    private static CommercialAircraft aircraftAt(double lat, double lon, double groundSpeedKt) {
        return new CommercialAircraft(
                new Callsign("ETA01"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(10_000)),
                new AircraftVector(new Heading(90), new GroundSpeed(groundSpeedKt), new VerticalSpeed(0)),
                Optional.of(AirportIata.of("HND")),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIata.of("NRT")),
                Optional.of(AirportIcao.of("RJAA")),
                AtcSimulatorConstants.DEFAULT_SIMULATION_ETA.toString());
    }

    private static FlightPlan plan(FixPosition... fixes) {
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
                new Callsign("ETA01"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJAA")),
                waypoints,
                new Altitude(30_000),
                new GroundSpeed(400));
    }

    private static FixPosition fixOffset(double bearingDeg, double distanceNm) {
        double[] ll = GeodeticUtils.offsetPointNm(ORIGIN_LAT, ORIGIN_LON, bearingDeg, distanceNm);
        return new FixPosition(new Latitude(ll[0]), new Longitude(ll[1]));
    }

    private static FixPosition fixOffsetFrom(FixPosition origin, double bearingDeg, double distanceNm) {
        double[] ll = GeodeticUtils.offsetPointNm(
                origin.latitude.toDouble(), origin.longitude.toDouble(), bearingDeg, distanceNm);
        return new FixPosition(new Latitude(ll[0]), new Longitude(ll[1]));
    }
}
