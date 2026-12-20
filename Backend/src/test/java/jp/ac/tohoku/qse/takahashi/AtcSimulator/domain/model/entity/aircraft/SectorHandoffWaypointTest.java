package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.behavior.FixedWingFlightBehavior;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.characteristics.AircraftCharacteristics;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlan;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.FlightPlanWaypoint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.NavigationMode;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.WaypointAction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

@DisplayName("WaypointAction.HANDOFF sector handoff trigger")
class SectorHandoffWaypointTest {

    private static FixPosition fixAt(double lat, double lon) {
        return new FixPosition(new Latitude(lat), new Longitude(lon));
    }

    private AircraftBase createTestAircraft() {
        var characteristics = new AircraftCharacteristics(
                3.0,
                3.0,
                1640.0,
                500.0,
                140.0,
                42000.0,
                0.0,
                AircraftCharacteristics.AircraftCategory.COMMERCIAL_PASSENGER);
        return new AircraftBase(
                new Callsign("HOF001"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(35.0), new Longitude(139.0), new Altitude(10000)),
                new AircraftVector(new Heading(90), new GroundSpeed(300), new VerticalSpeed(0)),
                new FixedWingFlightBehavior(),
                characteristics) {};
    }

    private static void invokeOnWaypointPassed(AircraftBase aircraft, FlightPlanWaypoint wp)
            throws Exception {
        Method onPassed = AircraftBase.class.getDeclaredMethod("onWaypointPassed", FlightPlanWaypoint.class);
        onPassed.setAccessible(true);
        onPassed.invoke(aircraft, wp);
    }

    @Test
    void handoffWaypointSetsSectorHandoffWithoutRemovingAndAdvances() throws Exception {
        var aircraft = createTestAircraft();
        var handoffWp = new FlightPlanWaypoint(
                "XFER", fixAt(35.1, 139.0), null, null, AltitudeConstraint.NONE, WaypointAction.HANDOFF);
        var nextWp = new FlightPlanWaypoint(
                "NEXT", fixAt(35.2, 139.1), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        var plan = new FlightPlan(
                new Callsign("HOF001"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(handoffWp, nextWp),
                new Altitude(35000),
                new GroundSpeed(450));
        aircraft.setFlightPlan(plan);
        assertFalse(aircraft.isSectorHandoff());
        assertEquals(0, aircraft.getCurrentWaypointIndex());

        invokeOnWaypointPassed(aircraft, handoffWp);

        assertTrue(aircraft.isSectorHandoff());
        assertFalse(aircraft.shouldBeRemovedFromSimulation());
        assertEquals(1, aircraft.getCurrentWaypointIndex());
        assertEquals(NavigationMode.FLIGHT_PLAN, aircraft.getNavigationMode());

        invokeOnWaypointPassed(aircraft, nextWp);

        assertTrue(aircraft.isSectorHandoff());
        assertFalse(aircraft.shouldBeRemovedFromSimulation());
        assertEquals(NavigationMode.HEADING, aircraft.getNavigationMode());
    }

    @Test
    void removeAircraftWaypointStillRemovesWithoutSectorHandoff() throws Exception {
        var aircraft = createTestAircraft();
        var removeWp = new FlightPlanWaypoint(
                "RMV",
                fixAt(35.1, 139.0),
                null,
                null,
                AltitudeConstraint.NONE,
                WaypointAction.REMOVE_AIRCRAFT);
        var plan = new FlightPlan(
                new Callsign("HOF001"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(removeWp),
                new Altitude(35000),
                new GroundSpeed(450));
        aircraft.setFlightPlan(plan);

        invokeOnWaypointPassed(aircraft, removeWp);

        assertFalse(aircraft.isSectorHandoff());
        assertTrue(aircraft.shouldBeRemovedFromSimulation());
        assertEquals(0, aircraft.getCurrentWaypointIndex());
    }

    @Test
    void continueWaypointDoesNotSetSectorHandoff() throws Exception {
        var aircraft = createTestAircraft();
        var continueWp = new FlightPlanWaypoint(
                "CNT", fixAt(35.1, 139.0), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        var plan = new FlightPlan(
                new Callsign("HOF001"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(continueWp),
                new Altitude(35000),
                new GroundSpeed(450));
        aircraft.setFlightPlan(plan);

        invokeOnWaypointPassed(aircraft, continueWp);

        assertFalse(aircraft.isSectorHandoff());
        assertFalse(aircraft.shouldBeRemovedFromSimulation());
    }
}
