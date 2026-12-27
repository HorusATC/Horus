package jp.ac.tohoku.qse.takahashi.AtcSimulator.interfaces.dto;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.annotation.JsonInclude;

import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.MsawAircraftReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.MsawReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.OperatorInputsReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.PathPatternCount;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringDeduction;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.ScoringReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.StcaPairReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.StcaReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.WeatherAircraftReport;
import jp.ac.tohoku.qse.takahashi.AtcSimulator.application.session.SessionReport.WeatherReport;

import io.swagger.v3.oas.annotations.media.Schema;

@JsonInclude(JsonInclude.Include.ALWAYS)
public record SessionReportDto(
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}) String scenarioName,
        @JsonInclude(JsonInclude.Include.ALWAYS) @Schema(types = {"string", "null"}, format = "date-time")
                Instant startedAtUtc,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long simTimeSeconds,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long distinctAircraftCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long trackSampleCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long eventCount,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean truncated,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long droppedTrackSamples,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long droppedEvents,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) OperatorInputsDto operatorInputs,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) StcaDto stca,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) MsawDto msaw,
        WeatherDto weather,
        @Schema(requiredMode = Schema.RequiredMode.REQUIRED) ScoringDto scoring) {

    public static SessionReportDto from(SessionReport report) {
        return new SessionReportDto(
                report.scenarioName(),
                report.startedAtUtc(),
                report.simTimeSeconds(),
                report.distinctAircraftCount(),
                report.trackSampleCount(),
                report.eventCount(),
                report.truncated(),
                report.droppedTrackSamples(),
                report.droppedEvents(),
                OperatorInputsDto.from(report.operatorInputs()),
                StcaDto.from(report.stca()),
                MsawDto.from(report.msaw()),
                WeatherDto.from(report.weather()),
                ScoringDto.from(report.scoring()));
    }

    public record ScoringDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String rulesVersion,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long baseScore,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long score,
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            allowableValues = {"A", "B", "C", "D", "F"})
                    String grade,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalDeduction,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean truncated,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<ScoringDeductionDto> deductions) {
        static ScoringDto from(ScoringReport report) {
            return new ScoringDto(
                    report.rulesVersion(),
                    report.baseScore(),
                    report.score(),
                    report.grade(),
                    report.totalDeduction(),
                    report.truncated(),
                    report.deductions().stream().map(ScoringDeductionDto::from).toList());
        }
    }

    public record ScoringDeductionDto(
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            allowableValues = {
                                "STCA_WHITE_ALERT",
                                "STCA_RED_ALERT",
                                "STCA_SEPARATION_VIOLATION",
                                "MSAW_MSA",
                                "MSAW_LOW"
                            })
                    String category,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long count,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long seconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long pointsPerOccurrence,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long pointsPerSecond,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long points) {
        static ScoringDeductionDto from(ScoringDeduction row) {
            return new ScoringDeductionDto(
                    row.category(),
                    row.count(),
                    row.seconds(),
                    row.pointsPerOccurrence(),
                    row.pointsPerSecond(),
                    row.points());
        }
    }

    public record OperatorInputsDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long total,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long succeeded,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long failed,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<PathPatternCountDto> byPathPattern) {
        static OperatorInputsDto from(OperatorInputsReport report) {
            return new OperatorInputsDto(
                    report.total(),
                    report.succeeded(),
                    report.failed(),
                    report.byPathPattern().stream().map(PathPatternCountDto::from).toList());
        }
    }

    public record PathPatternCountDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String pathPattern,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long count,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long succeeded,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long failed) {
        static PathPatternCountDto from(PathPatternCount row) {
            return new PathPatternCountDto(row.pathPattern(), row.count(), row.succeeded(), row.failed());
        }
    }

    public record StcaDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long whiteAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long redAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long separationViolationSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<StcaPairDto> pairs) {
        static StcaDto from(StcaReport report) {
            return new StcaDto(
                    report.episodeCount(),
                    report.totalAlertSeconds(),
                    report.whiteAlertSeconds(),
                    report.redAlertSeconds(),
                    report.separationViolationSeconds(),
                    report.pairs().stream().map(StcaPairDto::from).toList());
        }
    }

    public record StcaPairDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsignA,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsignB,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long whiteAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long redAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long separationViolationSeconds,
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            allowableValues = {"WHITE_CONFLICT", "RED_CONFLICT"})
                    String maxAlertLevel,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long firstSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long lastSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean activeAtEnd) {
        static StcaPairDto from(StcaPairReport pair) {
            return new StcaPairDto(
                    pair.callsignA(),
                    pair.callsignB(),
                    pair.episodeCount(),
                    pair.totalAlertSeconds(),
                    pair.whiteAlertSeconds(),
                    pair.redAlertSeconds(),
                    pair.separationViolationSeconds(),
                    pair.maxAlertLevel().name(),
                    pair.firstSimTimeSeconds(),
                    pair.lastSimTimeSeconds(),
                    pair.activeAtEnd());
        }
    }

    public record MsawDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long lowSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long msaSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<MsawAircraftDto> aircraft) {
        static MsawDto from(MsawReport report) {
            return new MsawDto(
                    report.episodeCount(),
                    report.totalAlertSeconds(),
                    report.lowSeconds(),
                    report.msaSeconds(),
                    report.aircraft().stream().map(MsawAircraftDto::from).toList());
        }
    }

    public record MsawAircraftDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long lowSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long msaSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long firstSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long lastSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean activeAtEnd) {
        static MsawAircraftDto from(MsawAircraftReport row) {
            return new MsawAircraftDto(
                    row.callsign(),
                    row.episodeCount(),
                    row.totalAlertSeconds(),
                    row.lowSeconds(),
                    row.msaSeconds(),
                    row.firstSimTimeSeconds(),
                    row.lastSimTimeSeconds(),
                    row.activeAtEnd());
        }
    }

    public record WeatherDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long insideEpisodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long predictedOnlyEpisodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long insideSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long predictedSeconds,
            @JsonInclude(JsonInclude.Include.ALWAYS)
                    @Schema(
                            types = {"string", "null"},
                            allowableValues = {"MODERATE", "HEAVY", "EXTREME"})
                    String peakIntensity,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) List<WeatherAircraftDto> aircraft) {
        static WeatherDto from(WeatherReport report) {
            return new WeatherDto(
                    report.episodeCount(),
                    report.insideEpisodeCount(),
                    report.predictedOnlyEpisodeCount(),
                    report.totalAlertSeconds(),
                    report.insideSeconds(),
                    report.predictedSeconds(),
                    report.peakIntensity() == null ? null : report.peakIntensity().name(),
                    report.aircraft().stream().map(WeatherAircraftDto::from).toList());
        }
    }

    public record WeatherAircraftDto(
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) String callsign,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long episodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long insideEpisodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long predictedOnlyEpisodeCount,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long totalAlertSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long insideSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long predictedSeconds,
            @Schema(
                            requiredMode = Schema.RequiredMode.REQUIRED,
                            allowableValues = {"MODERATE", "HEAVY", "EXTREME"})
                    String peakIntensity,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long firstSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) long lastSimTimeSeconds,
            @Schema(requiredMode = Schema.RequiredMode.REQUIRED) boolean activeAtEnd) {
        static WeatherAircraftDto from(WeatherAircraftReport row) {
            return new WeatherAircraftDto(
                    row.callsign(),
                    row.episodeCount(),
                    row.insideEpisodeCount(),
                    row.predictedOnlyEpisodeCount(),
                    row.totalAlertSeconds(),
                    row.insideSeconds(),
                    row.predictedSeconds(),
                    row.peakIntensity().name(),
                    row.firstSimTimeSeconds(),
                    row.lastSimTimeSeconds(),
                    row.activeAtEnd());
        }
    }
}
