package jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.factory;

import java.util.Optional;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.characteristics.AircraftCharacteristics;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.commercial.CommercialAircraft;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.helicopter.Helicopter;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.types.military.FighterJet;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIata;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Airport.AirportIcao;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftPosition;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.AircraftVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Type.AircraftType;

/**
 * 航空機作成ファクトリークラス
 * 異なる航空機タイプの作成を統一的にサポート
 */
public class AircraftFactory {

    /**
     * 商用旅客機を作成
     */
    public static CommercialAircraft createCommercialAircraft(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            Optional<AirportIata> originIata, Optional<AirportIcao> originIcao,
            Optional<AirportIata> destinationIata, Optional<AirportIcao> destinationIcao, String eta) {

        return new CommercialAircraft(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            originIata,
            originIcao,
            destinationIata,
            destinationIcao,
            eta
        );
    }

    /**
     * カスタム特性を持つ商用旅客機を作成
     */
    public static CommercialAircraft createCommercialAircraft(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            Optional<AirportIata> originIata, Optional<AirportIcao> originIcao,
            Optional<AirportIata> destinationIata, Optional<AirportIcao> destinationIcao, String eta,
            AircraftCharacteristics customCharacteristics) {

        return new CommercialAircraft(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            originIata,
            originIcao,
            destinationIata,
            destinationIcao,
            eta,
            customCharacteristics
        );
    }

    /**
     * 戦闘機を作成
     */
    public static FighterJet createFighterJet(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            String squadron, String mission, String homeBase) {

        return new FighterJet(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            squadron,
            mission,
            homeBase
        );
    }

    /**
     * カスタム特性を持つ戦闘機を作成
     */
    public static FighterJet createFighterJet(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            String squadron, String mission, String homeBase,
            AircraftCharacteristics customCharacteristics) {

        return new FighterJet(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            squadron,
            mission,
            homeBase,
            customCharacteristics
        );
    }

    /**
     * ヘリコプターを作成
     */
    public static Helicopter createHelicopter(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            String operator, String purpose, String homeBase) {

        return new Helicopter(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            operator,
            purpose,
            homeBase
        );
    }

    /**
     * カスタム特性を持つヘリコプターを作成
     */
    public static Helicopter createHelicopter(
            String callsign, String aircraftTypeStr, AircraftPosition position, AircraftVector vector,
            String operator, String purpose, String homeBase,
            AircraftCharacteristics customCharacteristics) {

        return new Helicopter(
            new Callsign(callsign),
            new AircraftType(aircraftTypeStr),
            position,
            vector,
            operator,
            purpose,
            homeBase,
            customCharacteristics
        );
    }

}
