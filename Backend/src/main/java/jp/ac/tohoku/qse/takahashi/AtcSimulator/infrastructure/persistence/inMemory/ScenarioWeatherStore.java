package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Repository;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherCellProvider;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;

@Repository
public class ScenarioWeatherStore implements WeatherCellProvider {

    private final Object lock = new Object();
    private List<WeatherCell> cells = List.of();

    @Override
    public List<WeatherCell> currentCells() {
        synchronized (lock) {
            return List.copyOf(cells);
        }
    }

    public void replaceAll(List<WeatherCell> next) {
        List<WeatherCell> copy = next == null ? List.of() : List.copyOf(new ArrayList<>(next));
        synchronized (lock) {
            cells = copy;
        }
    }
}
