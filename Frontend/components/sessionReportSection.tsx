"use client";

import React, { useEffect, useRef, useState } from "react";
import { fetchSessionReport } from "@/utility/api/session";
import {
  describeSessionFailure,
  formatSimTime,
  type ActiveSessionReport,
  type SessionReportPanelState,
} from "@/utility/session/sessionRecording";

type SessionReportSectionProps = {
  startedAtUtc: string | null;
  downloadBusy: boolean;
  reportDownloading: boolean;
  onDownloadReport: () => void;
};

const SessionReportSection: React.FC<SessionReportSectionProps> = ({
  startedAtUtc,
  downloadBusy,
  reportDownloading,
  onDownloadReport,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [reportState, setReportState] = useState<SessionReportPanelState>({
    kind: "idle",
  });
  const aliveRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!expanded) {
      return;
    }
    if (startedAtUtc === null) {
      // Invalidate in-flight report fetches so an abort → unreachable cannot overwrite NO SESSION.
      requestIdRef.current += 1;
      setReportState({ kind: "no-session" });
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    setReportState({ kind: "loading" });

    void (async () => {
      const result = await fetchSessionReport(controller.signal);
      if (
        !aliveRef.current ||
        requestIdRef.current !== requestId ||
        controller.signal.aborted
      ) {
        return;
      }
      if (result.kind === "error") {
        setReportState({ kind: "unavailable", failure: result.failure });
        return;
      }
      if (result.session.kind === "no-session") {
        setReportState({ kind: "no-session" });
        return;
      }
      setReportState({ kind: "ready", report: result.session.report });
    })();

    return () => {
      requestIdRef.current += 1;
      controller.abort();
    };
  }, [expanded, startedAtUtc, refreshNonce]);

  const reportEnabled = startedAtUtc !== null && !downloadBusy;
  const refreshEnabled =
    expanded &&
    startedAtUtc !== null &&
    reportState.kind !== "loading" &&
    !downloadBusy;

  return (
    <div
      data-testid="session-report-section"
      className="border-t border-atc-border pt-2 mt-1"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => {
          setExpanded((prev) => !prev);
        }}
        className="w-full flex items-center justify-between px-1 py-1 text-[10px] font-mono
                   font-bold tracking-wider text-atc-text
                   hover:text-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                   focus:ring-offset-2 focus:ring-offset-atc-bg rounded"
      >
        <span>REPORT</span>
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
      </button>

      {expanded ? (
        <div className="mt-2 flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90">
          {reportState.kind === "loading" || reportState.kind === "idle" ? (
            <div className="text-center text-atc-text/70">LOADING REPORT…</div>
          ) : null}

          {reportState.kind === "no-session" ? (
            <div className="space-y-1 text-center">
              <div className="font-bold tracking-wider">NO SESSION</div>
              <div className="text-atc-text/70">
                Load a scenario to view the report.
              </div>
            </div>
          ) : null}

          {reportState.kind === "unavailable" ? (
            <div className="font-bold tracking-wider text-center">
              {describeSessionFailure(reportState.failure)}
            </div>
          ) : null}

          {reportState.kind === "ready" ? (
            <ReportBody report={reportState.report} />
          ) : null}

          <div className="flex gap-2">
            <button
              type="button"
              disabled={!refreshEnabled}
              onClick={() => {
                setRefreshNonce((n) => n + 1);
              }}
              className="flex-1 px-2 py-1.5 bg-atc-bg text-atc-text font-bold text-[10px]
                         rounded border border-atc-border font-mono tracking-wider
                         transition-colors duration-200
                         hover:border-atc-accent/60
                         focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                         disabled:opacity-50 disabled:cursor-not-allowed"
            >
              REFRESH REPORT
            </button>
            <button
              type="button"
              disabled={!reportEnabled}
              onClick={onDownloadReport}
              className="flex-1 px-2 py-1.5 bg-atc-bg text-atc-text font-bold text-[10px]
                         rounded border border-atc-border font-mono tracking-wider
                         transition-colors duration-200
                         hover:border-atc-accent/60
                         focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                         disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {reportDownloading ? "DOWNLOADING…" : "DOWNLOAD REPORT (JSON)"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

type ScoringSummary = ActiveSessionReport["scoring"];
type ScoringDeduction = ScoringSummary["deductions"][number];

function scoringCategoryLabel(category: ScoringDeduction["category"]): string {
  switch (category) {
    case "STCA_WHITE_ALERT":
      return "STCA WHITE";
    case "STCA_RED_ALERT":
      return "STCA RED";
    case "STCA_SEPARATION_VIOLATION":
      return "SEP VIOLATION";
    case "MSAW_MSA":
      return "MSAW (MSA)";
    case "MSAW_LOW":
      return "MSAW (LOW)";
  }
}

function formatDeductionBasis(row: ScoringDeduction): string {
  if (row.pointsPerSecond > 0) {
    return `${row.seconds}s × -${row.pointsPerSecond}/s`;
  }
  return `${row.count} × -${row.pointsPerOccurrence}`;
}

function formatDeductionPoints(points: number): string {
  return points > 0 ? `-${points}` : "0";
}

function gradeBadgeClass(grade: ScoringSummary["grade"]): string {
  switch (grade) {
    case "A":
      return "border-atc-accent-hover";
    case "B":
      return "border-atc-text/70";
    case "C":
      return "border-atc-warning";
    case "D":
      return "border-atc-danger";
    case "F":
      return "bg-atc-danger/20 border-atc-danger";
  }
}

function ReportBody({ report }: { report: ActiveSessionReport }) {
  const { scoring } = report;
  return (
    <>
      <div className="text-center tracking-wider text-atc-text/70">
        {`AS OF SIM ${formatSimTime(report.simTimeSeconds)}`}
      </div>

      {report.truncated ? (
        <div className="text-atc-warning text-center tracking-wider">
          TRUNCATED — COUNTS AND DURATIONS ARE LOWER BOUNDS.
        </div>
      ) : null}

      <div data-testid="session-scoring-summary" className="space-y-0.5">
        <div className="text-atc-text/70 tracking-wider">
          {`SCORING (RULES ${scoring.rulesVersion})`}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold">
            {`SCORE ${scoring.score} / ${scoring.baseScore}`}
          </span>
          <span
            aria-label={`Grade ${scoring.grade}`}
            className={`text-atc-text font-bold border rounded px-1.5 py-0.5 ${gradeBadgeClass(scoring.grade)}`}
          >
            {scoring.grade}
          </span>
        </div>
        <div>
          {`TOTAL DEDUCTION ${scoring.totalDeduction > 0 ? `-${scoring.totalDeduction}` : "0"}`}
        </div>
        {scoring.truncated ? (
          <div className="text-atc-warning text-center tracking-wider">
            LOWER-BOUND DATA — DEDUCTIONS MAY BE UNDERSTATED; SCORE IS AN UPPER
            BOUND.
          </div>
        ) : null}
      </div>

      <Breakdown title="DEDUCTIONS">
        <div data-testid="session-scoring-deductions" className="space-y-1">
          {scoring.deductions.map((row) => (
            <div
              key={row.category}
              className={`space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0${
                row.points === 0 ? " opacity-60" : ""
              }`}
            >
              <div className="flex justify-between gap-2 font-bold">
                <span>{scoringCategoryLabel(row.category)}</span>
                <span className="text-right tabular-nums">
                  {formatDeductionPoints(row.points)}
                </span>
              </div>
              <div className="text-atc-text/70">
                {formatDeductionBasis(row)}
              </div>
            </div>
          ))}
          <div className="flex justify-between gap-2 font-bold pt-0.5">
            <span>TOTAL</span>
            <span className="text-right tabular-nums">
              {scoring.totalDeduction > 0 ? `-${scoring.totalDeduction}` : "0"}
            </span>
          </div>
        </div>
      </Breakdown>

      <KpiBlock
        title="AIRCRAFT"
        lines={[`DISTINCT ${report.distinctAircraftCount}`]}
      />
      <KpiBlock
        title="OPERATOR INPUTS"
        lines={[
          `TOTAL ${report.operatorInputs.total}`,
          `OK ${report.operatorInputs.succeeded} / FAIL ${report.operatorInputs.failed}`,
        ]}
      />
      <KpiBlock
        title="STCA"
        lines={[
          `EPISODES ${report.stca.episodeCount}`,
          `ALERT ${report.stca.totalAlertSeconds}s (W ${report.stca.whiteAlertSeconds} / R ${report.stca.redAlertSeconds})`,
          `SEP VIOL ${report.stca.separationViolationSeconds}s`,
        ]}
      />
      <KpiBlock
        title="MSAW"
        lines={[
          `EPISODES ${report.msaw.episodeCount}`,
          `ALERT ${report.msaw.totalAlertSeconds}s (LOW ${report.msaw.lowSeconds} / MSA ${report.msaw.msaSeconds})`,
        ]}
      />
      {report.weather ? (
        <KpiBlock
          title="WEATHER ALERTS"
          lines={[
            `EPISODES ${report.weather.episodeCount} (IN ${report.weather.insideEpisodeCount} / PRED ${report.weather.predictedOnlyEpisodeCount})`,
            `ALERT ${report.weather.totalAlertSeconds}s (IN ${report.weather.insideSeconds}s / PRED ${report.weather.predictedSeconds}s)`,
            `PEAK ${report.weather.peakIntensity ?? "—"}`,
          ]}
        />
      ) : null}

      {report.stca.pairs.length > 0 ? (
        <Breakdown title="STCA PAIRS">
          {report.stca.pairs.map((pair) => (
            <div
              key={`${pair.callsignA}|${pair.callsignB}`}
              className="space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="min-w-0 truncate font-bold">
                  {`${pair.callsignA} – ${pair.callsignB}`}
                </span>
                {pair.activeAtEnd ? <ActiveBadge /> : null}
              </div>
              <div className="text-atc-text/70">
                {`EP ${pair.episodeCount} · ${pair.totalAlertSeconds}s (W ${pair.whiteAlertSeconds} / R ${pair.redAlertSeconds}) · SEP ${pair.separationViolationSeconds}s · ${pair.maxAlertLevel}`}
              </div>
            </div>
          ))}
        </Breakdown>
      ) : null}

      {report.msaw.aircraft.length > 0 ? (
        <Breakdown title="MSAW AIRCRAFT">
          {report.msaw.aircraft.map((row) => (
            <div
              key={row.callsign}
              className="space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="min-w-0 truncate font-bold">
                  {row.callsign}
                </span>
                {row.activeAtEnd ? <ActiveBadge /> : null}
              </div>
              <div className="text-atc-text/70">
                {`EP ${row.episodeCount} · LOW ${row.lowSeconds}s / MSA ${row.msaSeconds}s / TOTAL ${row.totalAlertSeconds}s`}
              </div>
            </div>
          ))}
        </Breakdown>
      ) : null}

      {report.weather && report.weather.aircraft.length > 0 ? (
        <Breakdown title="WEATHER AIRCRAFT">
          {report.weather.aircraft.map((row) => (
            <div
              key={row.callsign}
              className="space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
            >
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="min-w-0 truncate font-bold">
                  {row.callsign}
                </span>
                {row.activeAtEnd ? <ActiveBadge /> : null}
              </div>
              <div className="text-atc-text/70">
                {`EP ${row.episodeCount} · IN ${row.insideSeconds}s / PRED ${row.predictedSeconds}s / TOTAL ${row.totalAlertSeconds}s · ${row.peakIntensity}`}
              </div>
            </div>
          ))}
        </Breakdown>
      ) : null}

      {report.operatorInputs.byPathPattern.length > 0 ? (
        <Breakdown title="INPUTS BY PATH">
          {report.operatorInputs.byPathPattern.map((row) => (
            <div
              key={row.pathPattern}
              className="space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
            >
              <div className="truncate font-bold" title={row.pathPattern}>
                {row.pathPattern}
              </div>
              <div className="text-atc-text/70">
                {`N ${row.count} · OK ${row.succeeded} / FAIL ${row.failed}`}
              </div>
            </div>
          ))}
        </Breakdown>
      ) : null}
    </>
  );
}

function KpiBlock({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="space-y-0.5">
      <div className="text-atc-text/70 tracking-wider">{title}</div>
      {lines.map((line) => (
        <div key={line}>{line}</div>
      ))}
    </div>
  );
}

function Breakdown({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="text-atc-text/70 tracking-wider">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function ActiveBadge() {
  return (
    <span className="shrink-0 text-atc-warning tracking-wider">ACTIVE</span>
  );
}

export default SessionReportSection;
