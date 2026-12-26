package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere;

public record WeatherCell(
        double latitude,
        double longitude,
        double radiusNm,
        WeatherCellIntensity intensity,
        Integer baseAltitudeFt,
        Integer topAltitudeFt) {}
