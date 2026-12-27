package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict;

import java.util.List;
import java.util.Map;
import java.util.Objects;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;

public interface ConflictDetector {
    record ConflictPair(String callsignA, String callsignB) {
        public ConflictPair {
            Objects.requireNonNull(callsignA, "callsignA must not be null");
            Objects.requireNonNull(callsignB, "callsignB must not be null");
            if (callsignA.compareTo(callsignB) > 0) {
                String tmp = callsignA;
                callsignA = callsignB;
                callsignB = tmp;
            }
        }

        public boolean includes(String callsign) {
            return callsignA.equals(callsign) || callsignB.equals(callsign);
        }
    }

    Map<ConflictPair, RiskAssessment> calculateAllConflicts(List<Aircraft> aircraftList);

    RiskAssessment calculateConflictRisk(Aircraft aircraft1, Aircraft aircraft2);

    AlertLevel determineAlertLevel(double riskLevel);
}
