package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.EmergencyStatus;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraint;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.AltitudeConstraintUpdateResult;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan.HoldInstruction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;

public interface ScenarioService {
    void spawnAircraft(Aircraft aircraft);
    void instructAircraft(Callsign callsign, InstructedVector instructedVector);

    void instructAircraft(Callsign callsign, InstructedVector instructedVector, Integer indicatedAirspeedKnots);

    void instructAircraft(
            Callsign callsign,
            InstructedVector instructedVector,
            Integer indicatedAirspeedKnots,
            Double instructedMach);

    void joinFinalApproach(Callsign callsign, double interceptLatitude, double interceptLongitude,
                           String interceptLabel, double approachCourseHeading);

    void goAround(Callsign callsign, double thresholdLatitude, double thresholdLongitude,
                  double runwayHeading, double climbAltitudeFeet);

    void depart(Callsign callsign,
                double startLatitude,
                double startLongitude,
                double startElevationFt,
                double runwayHeadingDeg,
                double derElevationFt,
                Double initialHeadingDeg,
                double climbAltitudeFeet);

    void handOffToTower(Callsign callsign, double thresholdLatitude, double thresholdLongitude);

    void setAtcClearance(Callsign callsign, InstructedVector clearance);

    void setSquawk(Callsign callsign, String squawk);

    void setEmergencyStatus(Callsign callsign, EmergencyStatus status);

    void setSectorHandoff(Callsign callsign, boolean sectorHandoff);

    void directFixAircraft(Callsign callsign, String fixName);

    void directToFix(Callsign callsign, String fixName, boolean resumeFlightPlan);

    void holdAtFix(Callsign callsign, HoldInstruction instruction);

    void resumeNavigation(Callsign callsign);

    AltitudeConstraintUpdateResult updateAltitudeConstraint(
            Callsign callsign, String fix, AltitudeConstraint constraint, Integer altitudeFt);
}
