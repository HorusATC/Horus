package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict;

import java.util.List;
import java.util.Map;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;

/** Single source for per-aircraft max risk over conflict pairs (tracks.csv and location API). */
public final class AircraftMaxRisk {

    private AircraftMaxRisk() {
    }

    public static double forAircraft(
            String targetCallsign,
            Map<ConflictPair, RiskAssessment> conflicts,
            List<Aircraft> allAircraft) {
        double maxRisk = 0.0;
        for (Aircraft other : allAircraft) {
            String otherCs = other.getCallsign().toString();
            if (otherCs.equals(targetCallsign)) {
                continue;
            }
            RiskAssessment risk = conflicts.get(new ConflictPair(targetCallsign, otherCs));
            if (risk != null && risk.getRiskLevel() > maxRisk) {
                maxRisk = risk.getRiskLevel();
            }
        }
        return maxRisk;
    }
}
