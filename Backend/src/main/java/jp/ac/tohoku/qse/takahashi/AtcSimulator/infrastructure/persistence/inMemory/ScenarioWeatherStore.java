package jp.ac.tohoku.qse.takahashi.AtcSimulator.infrastructure.persistence.inMemory;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Repository;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere.WeatherCellProvider;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.utility.GeodeticUtils;

@Repository
public class ScenarioWeatherStore implements WeatherCellProvider {

    private final Object lock = new Object();
    private List<WeatherCell> cells = List.of();
    private double elapsedSimSeconds = 0.0;

    @Override
    public List<WeatherCell> currentCells() {
        synchronized (lock) {
            if (elapsedSimSeconds <= 0.0) {
                return List.copyOf(cells);
            }
            List<WeatherCell> advected = new ArrayList<>(cells.size());
            for (WeatherCell cell : cells) {
                advected.add(advectCell(cell, elapsedSimSeconds));
            }
            return List.copyOf(advected);
        }
    }

    public void replaceAll(List<WeatherCell> next) {
        List<WeatherCell> copy = next == null ? List.of() : List.copyOf(new ArrayList<>(next));
        synchronized (lock) {
            cells = copy;
            elapsedSimSeconds = 0.0;
        }
    }

    public void advance(double simDeltaSeconds) {
        if (!Double.isFinite(simDeltaSeconds) || simDeltaSeconds <= 0.0) {
            return;
        }
        synchronized (lock) {
            elapsedSimSeconds += simDeltaSeconds;
        }
    }

    private static WeatherCell advectCell(WeatherCell cell, double elapsedSimSeconds) {
        Double driftSpeedKt = cell.driftSpeedKt();
        Double driftHeadingDeg = cell.driftHeadingDeg();
        if (driftSpeedKt == null || driftSpeedKt <= 0.0 || driftHeadingDeg == null) {
            return cell;
        }
        double distanceNm = driftSpeedKt * (elapsedSimSeconds / 3600.0);
        double[] moved = GeodeticUtils.offsetPointNm(
                cell.latitude(), cell.longitude(), driftHeadingDeg, distanceNm);
        return new WeatherCell(
                moved[0],
                moved[1],
                cell.radiusNm(),
                cell.intensity(),
                cell.baseAltitudeFt(),
                cell.topAltitudeFt(),
                cell.driftSpeedKt(),
                cell.driftHeadingDeg());
    }
}
