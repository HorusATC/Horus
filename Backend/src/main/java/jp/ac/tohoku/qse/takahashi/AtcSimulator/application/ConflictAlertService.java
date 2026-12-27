package jp.ac.tohoku.qse.takahashi.AtcSimulator.application;

import java.util.List;
import java.util.Map;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.service.conflict.ConflictDetector.ConflictPair;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.AlertLevel;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.domain.model.valueObject.Conflict.RiskAssessment;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.ConflictAlertDto;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.shared.dto.ConflictStatisticsDto;

public interface ConflictAlertService {
    Map<ConflictPair, RiskAssessment> getAllConflictAlerts();

    Map<ConflictPair, RiskAssessment> getFilteredConflictAlerts(AlertLevel minimumAlertLevel);

    List<ConflictAlertDto> getAllConflictAlertsAsDto();

    List<ConflictAlertDto> getFilteredConflictAlertsAsDto(String level);

    List<ConflictAlertDto> getCriticalAlerts();

    List<ConflictAlertDto> getSeparationViolationAlerts();

    List<ConflictAlertDto> getAircraftConflicts(String callsign);

    ConflictStatisticsDto getConflictStatistics();
}
