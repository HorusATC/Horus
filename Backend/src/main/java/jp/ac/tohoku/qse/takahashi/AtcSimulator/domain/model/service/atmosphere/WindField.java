package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.atmosphere;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Atmosphere.HorizontalWind;

public interface WindField {

    HorizontalWind windAt(double latitudeDeg, double longitudeDeg, double altitudeFt);
}
