package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Repository;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.AltitudeWindProfileField;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindField;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WindFieldProvider;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WindProfileLevel;

@Repository
public class ScenarioWindProfileStore implements WindFieldProvider {

    private final Object lock = new Object();
    private List<WindProfileLevel> levels = List.of();

    @Override
    public Optional<WindField> currentWindField() {
        synchronized (lock) {
            if (levels.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(AltitudeWindProfileField.of(levels));
        }
    }

    public List<WindProfileLevel> currentLevels() {
        synchronized (lock) {
            return List.copyOf(levels);
        }
    }

    public void replaceAll(List<WindProfileLevel> next) {
        List<WindProfileLevel> copy =
                next == null || next.isEmpty() ? List.of() : List.copyOf(next);
        synchronized (lock) {
            levels = copy;
        }
    }
}
