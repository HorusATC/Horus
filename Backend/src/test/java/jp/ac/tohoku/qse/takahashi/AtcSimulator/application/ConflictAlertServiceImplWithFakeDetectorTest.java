package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import static jp.ac.tohoku.qse.takahashi.AtcSimulator.TestFixtures.riskAssessment;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.Aircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory.AircraftRepositoryInMemory;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.ConflictAlertDto;

class ConflictAlertServiceImplWithFakeDetectorTest {

    @Test
    void getAircraftConflicts_returnsDtosFromFakeDetectorPairs() {
        RiskAssessment assessment = riskAssessment(75.0, 40.0, 2.5, 500.0, true);
        ConflictDetector fakeDetector = new ConflictDetector() {
            @Override
            public Map<ConflictPair, RiskAssessment> calculateAllConflicts(List<Aircraft> aircraftList) {
                Map<ConflictPair, RiskAssessment> pairs = new HashMap<>();
                pairs.put(new ConflictPair("FAKE1", "FAKE2"), assessment);
                return pairs;
            }

            @Override
            public RiskAssessment calculateConflictRisk(Aircraft aircraft1, Aircraft aircraft2) {
                throw new UnsupportedOperationException();
            }

            @Override
            public AlertLevel determineAlertLevel(double riskLevel) {
                throw new UnsupportedOperationException();
            }
        };
        AircraftRepository repository = new AircraftRepositoryInMemory();
        ConflictAlertService service = new ConflictAlertServiceImpl(fakeDetector, repository);

        List<ConflictAlertDto> results = service.getAircraftConflicts("FAKE1");

        assertThat(results).hasSize(1);
        ConflictAlertDto dto = results.get(0);
        assertThat(dto.callsignA()).isEqualTo("FAKE1");
        assertThat(dto.callsignB()).isEqualTo("FAKE2");
        assertThat(dto.riskLevel()).isEqualTo(75.0);
        assertThat(dto.conflictPredicted()).isTrue();
    }
}
