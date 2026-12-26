package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftNotFoundException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.InvalidParameterException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ControlAircraftDto;

import jakarta.validation.Valid;

/**
 * 航空機制御API
 *
 * 航空機への管制指示を処理する
 */
@RestController
@RequestMapping("/api/aircraft/control")
public class ControlAircraftController {

    private static final Logger logger = LoggerFactory.getLogger(ControlAircraftController.class);

    private final AircraftRepository aircraftRepository;
    private final ScenarioService scenarioService;

    public ControlAircraftController(AircraftRepository aircraftRepository, ScenarioService scenarioService) {
        this.aircraftRepository = aircraftRepository;
        this.scenarioService = scenarioService;
    }

    /**
     * 航空機に管制指示を送信
     *
     * @param callsign 航空機のコールサイン
     * @param controlAircraftDto 管制指示内容
     * @return 制御結果メッセージ
     * @throws AircraftNotFoundException 航空機が見つからない場合
     */
    @RequestMapping(path = "/{callsign}", method = RequestMethod.POST)
    public ResponseEntity<String> controlAircraft(
        @PathVariable String callsign,
        @Valid @RequestBody ControlAircraftDto controlAircraftDto
    ) {
        logger.debug("航空機制御要求: {}", callsign);

        Callsign aircraftCallsign = new Callsign(callsign);

        // 航空機の存在チェック（例外が発生する場合はGlobalExceptionHandlerで処理）
        if (!aircraftRepository.isAircraftExist(aircraftCallsign)) {
            throw new AircraftNotFoundException(callsign);
        }

        Integer ias = controlAircraftDto.instructedIndicatedAirspeed();
        Double mach = controlAircraftDto.instructedMach();
        if (mach != null && ias != null) {
            throw new InvalidParameterException(
                    "instructedMach",
                    mach,
                    "mutually exclusive with instructedIndicatedAirspeed");
        }
        if (mach != null && !Double.isFinite(mach)) {
            throw new InvalidParameterException(
                    "instructedMach", mach, "must be a finite number between 0.40 and 0.99");
        }

        InstructedVector instructedVector = new InstructedVector(
                new Heading(controlAircraftDto.instructedHeading()),
                new Altitude(controlAircraftDto.instructedAltitude()),
                new GroundSpeed(controlAircraftDto.instructedGroundSpeed())
        );
        scenarioService.instructAircraft(aircraftCallsign, instructedVector, ias, mach);

        logger.info("航空機制御完了: {}", callsign);
        return ResponseEntity.ok("Aircraft controlled: " + callsign);
    }

    /**
     * 航空機を特定のフィックスに直行させる
     *
     * @param callsign 航空機のコールサイン
     * @param fixName 目標フィックス名
     * @return 制御結果メッセージ
     * @throws AircraftNotFoundException 航空機が見つからない場合
     */
    @RequestMapping(path = "/{callsign}/direct/{fixName}", method = RequestMethod.POST)
    public ResponseEntity<String> directAircraftToFix(
        @PathVariable String callsign,
        @PathVariable String fixName
    ) {
        logger.debug("航空機フィックス直行要求: {} -> {}", callsign, fixName);

        Callsign aircraftCallsign = new Callsign(callsign);

        // 航空機の存在チェック（例外が発生する場合はGlobalExceptionHandlerで処理）
        if (!aircraftRepository.isAircraftExist(aircraftCallsign)) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.directFixAircraft(aircraftCallsign, fixName);

        logger.info("航空機フィックス直行完了: {} -> {}", callsign, fixName);
        return ResponseEntity.ok("Aircraft directed to fix: " + fixName);
    }
}
