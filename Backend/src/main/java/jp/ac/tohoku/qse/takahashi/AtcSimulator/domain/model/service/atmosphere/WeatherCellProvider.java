package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.WeatherCell;

public interface WeatherCellProvider {

    List<WeatherCell> currentCells();
}
