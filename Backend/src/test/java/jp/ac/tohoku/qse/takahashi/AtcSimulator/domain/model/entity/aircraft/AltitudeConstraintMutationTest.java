package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.config.SimulationTiming;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.FlightPlanConflictException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.behavior.FixedWingFlightBehavior;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.characteristics.AircraftCharacteristics;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraintUpdateResult;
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
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

@DisplayName("Waypoint altitude constraint mutation")
class AltitudeConstraintMutationTest {

    private static FixPosition fixAt(double lat, double lon) {
        return new FixPosition(new Latitude(lat), new Longitude(lon));
    }

    private AircraftBase createAircraft(double lat, double lon, double alt) {
        var characteristics = new AircraftCharacteristics(
                3.0, 3.0, 1640.0, 500.0, 140.0, 42000.0, 0.0,
                AircraftCharacteristics.AircraftCategory.COMMERCIAL_PASSENGER);
        return new AircraftBase(
                new Callsign("ALT01"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(lat), new Longitude(lon), new Altitude(alt)),
                new AircraftVector(new Heading(0), new GroundSpeed(250), new VerticalSpeed(0)),
                new FixedWingFlightBehavior(),
                characteristics) {};
    }

    private FlightPlan twoFixPlan() {
        var wp1 = new FlightPlanWaypoint(
                "ABENO", fixAt(35.1, 139.0), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        var wp2 = new FlightPlanWaypoint(
                "MAIKO", fixAt(35.2, 139.1), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        return new FlightPlan(
                new Callsign("ALT01"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(wp1, wp2),
                new Altitude(35000),
                new GroundSpeed(450));
    }

    @Test
    void preservesIndexLateralHoldingAndProcedureFlag() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        aircraft.setFlightPlan(twoFixPlan());
        aircraft.setCurrentWaypointIndex(1);
        aircraft.setDirectTo(fixAt(35.5, 139.5), "TARGET", true);
        assertEquals(NavigationMode.DIRECT_TO, aircraft.getNavigationMode());
        assertEquals(1, aircraft.getCurrentWaypointIndex());

        AltitudeConstraintUpdateResult result = aircraft.updateWaypointAltitudeConstraint(
                "maiko", AltitudeConstraint.AT, 9000);

        assertEquals(1, aircraft.getCurrentWaypointIndex());
        assertEquals(NavigationMode.DIRECT_TO, aircraft.getNavigationMode());
        assertFalse(aircraft.isProcedureVerticalGuidance());
        assertEquals("MAIKO", result.fix());
        assertEquals(1, result.waypointIndex());
        assertEquals(AltitudeConstraint.AT, result.constraint());
        assertEquals(9000, result.altitudeFt());
        assertEquals(AltitudeConstraint.NONE, result.previousConstraint());
        assertNull(result.previousAltitudeFt());
        assertTrue(result.unreachableAltitudeConstraints().isEmpty());
        assertEquals(
                AltitudeConstraint.AT,
                aircraft.getFlightPlan().getWaypoints().get(1).getAltitudeConstraint());
    }

    @Test
    void preservesTargetSpeedAndActionWhenUpdatingConstraint() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        var wp = new FlightPlanWaypoint(
                "ABENO",
                fixAt(35.1, 139.0),
                null,
                new GroundSpeed(260),
                AltitudeConstraint.NONE,
                WaypointAction.HANDOFF);
        var plan = new FlightPlan(
                new Callsign("ALT01"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(wp),
                new Altitude(35000),
                new GroundSpeed(450));
        aircraft.setFlightPlan(plan);

        aircraft.updateWaypointAltitudeConstraint("ABENO", AltitudeConstraint.AT_OR_ABOVE, 10000);

        FlightPlanWaypoint updated = aircraft.getFlightPlan().getWaypoints().get(0);
        assertEquals(AltitudeConstraint.AT_OR_ABOVE, updated.getAltitudeConstraint());
        assertEquals(10000, updated.getTargetAltitude().toDouble());
        assertEquals(260, updated.getTargetSpeed().toDouble());
        assertEquals(WaypointAction.HANDOFF, updated.getAction());
    }

    @Test
    void preservesHoldingState() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        aircraft.setFlightPlan(twoFixPlan());
        aircraft.setHoldAtFix(
                fixAt(35.1, 139.0),
                new HoldInstruction(
                        "ABENO",
                        HoldTurnDirection.RIGHT,
                        null,
                        new HoldLeg.DistanceNm(HoldLeg.DEFAULT_OUTBOUND_LEG_NM)));
        assertEquals(NavigationMode.HOLDING, aircraft.getNavigationMode());

        aircraft.updateWaypointAltitudeConstraint("ABENO", AltitudeConstraint.AT_OR_ABOVE, 10000);

        assertEquals(NavigationMode.HOLDING, aircraft.getNavigationMode());
        assertEquals(0, aircraft.getCurrentWaypointIndex());
    }

    @Test
    void plainFlightPlanAdheresOnSubsequentTicks() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        aircraft.setFlightPlan(twoFixPlan());
        aircraft.updateWaypointAltitudeConstraint("ABENO", AltitudeConstraint.AT_OR_ABOVE, 12000);

        aircraft.calculateNextAircraftVector(SimulationTiming.SIM_DELTA_SECONDS);

        assertEquals(12000, aircraft.getInstructedVector().instructedAltitude.toDouble());
    }

    @Test
    void procedureAircraftRefreshesUnreachableOnSetAndClear() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 2000);
        var near = new FlightPlanWaypoint(
                "NEAR",
                fixAt(35.01, 139.0),
                new Altitude(5000),
                null,
                AltitudeConstraint.AT_OR_ABOVE,
                WaypointAction.CONTINUE);
        var farHard = new FlightPlanWaypoint(
                "HARD",
                fixAt(35.02, 139.0),
                new Altitude(40000),
                null,
                AltitudeConstraint.AT,
                WaypointAction.CONTINUE);
        var plan = new FlightPlan(
                new Callsign("ALT01"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJTT")),
                List.of(near, farHard),
                new Altitude(10000),
                new GroundSpeed(250));
        aircraft.assignProcedureRoute(plan, null);
        assertTrue(aircraft.isProcedureVerticalGuidance());
        assertTrue(aircraft.getUnreachableAltitudeConstraintFixes().contains("HARD"));

        aircraft.updateWaypointAltitudeConstraint("HARD", AltitudeConstraint.NONE, null);
        assertFalse(aircraft.getUnreachableAltitudeConstraintFixes().contains("HARD"));
        assertTrue(aircraft.isProcedureVerticalGuidance());
        assertEquals(0, aircraft.getCurrentWaypointIndex());
        assertEquals(NavigationMode.FLIGHT_PLAN, aircraft.getNavigationMode());

        aircraft.updateWaypointAltitudeConstraint("HARD", AltitudeConstraint.AT, 40000);
        assertTrue(aircraft.getUnreachableAltitudeConstraintFixes().contains("HARD"));
        assertTrue(aircraft.isProcedureVerticalGuidance());
    }

    @Test
    void selectsFirstRemainingDuplicateFix() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        var wp0 = new FlightPlanWaypoint(
                "DUP", fixAt(35.1, 139.0), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        var wp1 = new FlightPlanWaypoint(
                "DUP", fixAt(35.2, 139.1), null, null, AltitudeConstraint.NONE, WaypointAction.CONTINUE);
        var plan = new FlightPlan(
                new Callsign("ALT01"),
                Optional.of(AirportIcao.of("RJTT")),
                Optional.of(AirportIcao.of("RJOO")),
                List.of(wp0, wp1),
                new Altitude(35000),
                new GroundSpeed(450));
        aircraft.setFlightPlan(plan);
        aircraft.setCurrentWaypointIndex(1);

        AltitudeConstraintUpdateResult result =
                aircraft.updateWaypointAltitudeConstraint("dup", AltitudeConstraint.AT, 8000);

        assertEquals(1, result.waypointIndex());
        assertEquals(
                AltitudeConstraint.NONE,
                aircraft.getFlightPlan().getWaypoints().get(0).getAltitudeConstraint());
        assertEquals(
                AltitudeConstraint.AT,
                aircraft.getFlightPlan().getWaypoints().get(1).getAltitudeConstraint());
    }

    @Test
    void rejectsPassedWaypoint() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        aircraft.setFlightPlan(twoFixPlan());
        aircraft.setCurrentWaypointIndex(1);

        assertThrows(
                FlightPlanConflictException.class,
                () -> aircraft.updateWaypointAltitudeConstraint("ABENO", AltitudeConstraint.AT, 9000));
    }

    @Test
    void rejectsMissingFlightPlan() {
        AircraftBase aircraft = createAircraft(35.0, 139.0, 5000);
        assertThrows(
                FlightPlanConflictException.class,
                () -> aircraft.updateWaypointAltitudeConstraint("ABENO", AltitudeConstraint.AT, 9000));
    }
}
