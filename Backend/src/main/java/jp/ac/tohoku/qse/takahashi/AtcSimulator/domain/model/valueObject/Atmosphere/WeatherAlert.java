package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere;

public record WeatherAlert(
        WeatherCellIntensity intensity,
        WeatherAlertTrigger trigger) {}
