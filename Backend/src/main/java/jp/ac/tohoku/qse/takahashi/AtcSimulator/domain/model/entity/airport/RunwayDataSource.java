package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.airport;

import java.util.List;

public interface RunwayDataSource {

    List<RunwayDefinition> getAllRunways();
}
