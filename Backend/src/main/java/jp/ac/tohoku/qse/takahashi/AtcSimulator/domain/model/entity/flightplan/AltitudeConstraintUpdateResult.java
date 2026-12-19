package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.flightplan;

import java.util.List;

/**
 * Outcome of a mid-flight altitude-constraint mutation on an active flight plan.
 */
public record AltitudeConstraintUpdateResult(
        String callsign,
        String fix,
        int waypointIndex,
        AltitudeConstraint constraint,
        Integer altitudeFt,
        AltitudeConstraint previousConstraint,
        Integer previousAltitudeFt,
        NavigationMode navigationMode,
        List<String> unreachableAltitudeConstraints) {}
