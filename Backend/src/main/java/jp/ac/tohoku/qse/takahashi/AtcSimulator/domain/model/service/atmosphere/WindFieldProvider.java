package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import java.util.Optional;

public interface WindFieldProvider {

    Optional<WindField> currentWindField();
}
