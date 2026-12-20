package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.behavior.FixedWingFlightBehavior;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.characteristics.AircraftCharacteristics;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldLeg;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldTurnDirection;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Latitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Longitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.VerticalSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.FixPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

class HoldEatTimeTest {

    @Test
    @DisplayName("setHoldAtFix stores eatTime; resume and direct clear it")
    void holdEatTime_setAndClearedOnExit() {
        AircraftBase aircraft = createAircraft();
        FixPosition fix = new FixPosition(new Latitude(35.1), new Longitude(139.0));
        var instruction = new HoldInstruction(
                "ABENO",
                HoldTurnDirection.RIGHT,
                90.0,
                new HoldLeg.DistanceNm(4.0),
                null,
                "1445");

        aircraft.setHoldAtFix(fix, instruction);
        assertEquals("1445", aircraft.getHoldEatTime());
        assertNull(aircraft.getHoldEfcTime());

        aircraft.setResumeNavigation();
        assertNull(aircraft.getHoldEatTime());

        aircraft.setHoldAtFix(fix, instruction);
        assertEquals("1445", aircraft.getHoldEatTime());

        aircraft.setDirectTo(fix, "ABENO", false);
        assertNull(aircraft.getHoldEatTime());
    }

    @Test
    @DisplayName("hold without eatTime leaves holdEatTime null")
    void holdWithoutEat_leavesNull() {
        AircraftBase aircraft = createAircraft();
        FixPosition fix = new FixPosition(new Latitude(35.1), new Longitude(139.0));
        aircraft.setHoldAtFix(
                fix,
                new HoldInstruction(
                        "ABENO",
                        HoldTurnDirection.RIGHT,
                        90.0,
                        new HoldLeg.DistanceNm(4.0)));
        assertNull(aircraft.getHoldEatTime());
    }

    @Test
    @DisplayName("eatTime is independent of efcTime")
    void holdEatTime_independentOfEfc() {
        AircraftBase aircraft = createAircraft();
        FixPosition fix = new FixPosition(new Latitude(35.1), new Longitude(139.0));
        aircraft.setHoldAtFix(
                fix,
                new HoldInstruction(
                        "ABENO",
                        HoldTurnDirection.RIGHT,
                        90.0,
                        new HoldLeg.DistanceNm(4.0),
                        "1430",
                        "1445"));
        assertEquals("1430", aircraft.getHoldEfcTime());
        assertEquals("1445", aircraft.getHoldEatTime());

        aircraft.setResumeNavigation();
        assertNull(aircraft.getHoldEfcTime());
        assertNull(aircraft.getHoldEatTime());
    }

    private static AircraftBase createAircraft() {
        var characteristics = new AircraftCharacteristics(
                3.0, 3.0, 1640.0, 500.0, 140.0, 42000.0, 0.0,
                AircraftCharacteristics.AircraftCategory.COMMERCIAL_PASSENGER);
        return new AircraftBase(
                new Callsign("EATT01"),
                new AircraftType("B738"),
                new AircraftPosition(new Latitude(35.0), new Longitude(139.0), new Altitude(5000)),
                new AircraftVector(new Heading(90), new GroundSpeed(250), new VerticalSpeed(0)),
                new FixedWingFlightBehavior(),
                characteristics
        ) {
        };
    }
}
