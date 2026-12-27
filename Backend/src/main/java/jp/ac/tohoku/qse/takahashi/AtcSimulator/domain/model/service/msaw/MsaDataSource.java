package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.msaw;

import java.util.List;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;

public interface MsaDataSource {

    double getSuppressionDistanceNm();

    double getApproachCorridorWidthNm();

    double getApproachCorridorExtensionNm();

    double getApproachFloorGradientFtPerNm();

    double getPredictionTimeSeconds();

    double getAirportElevationFt(AirportIcao icao);

    List<MsaArea> getAreas();
}
