package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.api;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.ScenarioService;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.AircraftNotFoundException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.exception.InvalidParameterException;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.AircraftRepository;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.entity.aircraft.EmergencyStatus;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Altitude;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.GroundSpeed;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.AircraftAttributes.Heading;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Callsign.Callsign;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Position.InstructedVector;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.ControlAircraftDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.EmergencyAssignmentDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.EmergencyResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SectorHandoffRequestDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SectorHandoffResponseDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto.SquawkAssignmentDto;

import jakarta.validation.Valid;

/**
 * 管制クリアランスメモ（InstructionMemo と同型の数値）を機体に紐づけて保持する API。
 * パイロット操縦目標の {@code POST /api/aircraft/control/{callsign}} とは別概念。
 */
@RestController
@RequestMapping("/api/aircraft")
public class AtcClearanceController {

    private static final Logger logger = LoggerFactory.getLogger(AtcClearanceController.class);

    private final AircraftRepository aircraftRepository;
    private final ScenarioService scenarioService;

    public AtcClearanceController(AircraftRepository aircraftRepository, ScenarioService scenarioService) {
        this.aircraftRepository = aircraftRepository;
        this.scenarioService = scenarioService;
    }

    @PostMapping("/{callsign}/atc-clearance")
    public ResponseEntity<String> setAtcClearance(
            @PathVariable String callsign,
            @Valid @RequestBody ControlAircraftDto body) {
        logger.debug("管制クリアランス記録要求: {}", callsign);

        Callsign cs = new Callsign(callsign);
        if (!aircraftRepository.isAircraftExist(cs)) {
            throw new AircraftNotFoundException(callsign);
        }

        InstructedVector clearance = new InstructedVector(
                new Heading(body.instructedHeading()),
                new Altitude(body.instructedAltitude()),
                new GroundSpeed(body.instructedGroundSpeed()));
        scenarioService.setAtcClearance(cs, clearance);

        logger.info("管制クリアランス記録完了: {}", callsign);
        return ResponseEntity.ok("ATC clearance recorded: " + callsign);
    }

    @PostMapping("/{callsign}/squawk")
    public ResponseEntity<String> setSquawk(
            @PathVariable String callsign,
            @Valid @RequestBody SquawkAssignmentDto body) {
        logger.debug("スクオーク割当要求: {} -> {}", callsign, body.squawk());

        Callsign cs = new Callsign(callsign);
        if (!aircraftRepository.isAircraftExist(cs)) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.setSquawk(cs, body.squawk());
        logger.info("スクオーク割当完了: {} -> {}", callsign, body.squawk());
        return ResponseEntity.ok("Squawk assigned: " + callsign);
    }

    @PostMapping("/{callsign}/emergency")
    public ResponseEntity<EmergencyResponseDto> setEmergency(
            @PathVariable String callsign,
            @Valid @RequestBody EmergencyAssignmentDto body) {
        EmergencyStatus status = parseEmergencyStatus(body.emergency());
        logger.debug("緊急事態フラグ要求: {} -> {}", callsign, status);

        Callsign cs = new Callsign(callsign);
        if (!aircraftRepository.isAircraftExist(cs)) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.setEmergencyStatus(cs, status);
        logger.info("緊急事態フラグ設定完了: {} -> {}", callsign, status);
        return ResponseEntity.ok(new EmergencyResponseDto(true, callsign, status.name()));
    }

    @PostMapping("/{callsign}/sector-handoff")
    public ResponseEntity<SectorHandoffResponseDto> setSectorHandoff(
            @PathVariable String callsign,
            @Valid @RequestBody SectorHandoffRequestDto body) {
        if (callsign == null || callsign.isBlank()) {
            throw new InvalidParameterException("callsign", callsign, "must not be blank");
        }
        boolean handedOff = body.handedOff();
        logger.debug("セクター移管フラグ要求: {} -> {}", callsign, handedOff);

        Callsign cs = new Callsign(callsign);
        if (!aircraftRepository.isAircraftExist(cs)) {
            throw new AircraftNotFoundException(callsign);
        }

        scenarioService.setSectorHandoff(cs, handedOff);
        logger.info("セクター移管フラグ設定完了: {} -> {}", callsign, handedOff);
        return ResponseEntity.ok(new SectorHandoffResponseDto(true, callsign, handedOff));
    }

    private static EmergencyStatus parseEmergencyStatus(String raw) {
        String normalized = raw == null ? "" : raw.trim().toUpperCase();
        try {
            return EmergencyStatus.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new InvalidParameterException(
                    "emergency", raw, "must be NONE, MAYDAY, or PAN_PAN");
        }
    }
}
