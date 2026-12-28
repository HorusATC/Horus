"use client";

import React, { useEffect, useRef, useState } from "react";
import SessionActionTimelineSection from "@/components/sessionActionTimelineSection";
import SessionReportSection from "@/components/sessionReportSection";
import SessionWeatherEventsSections from "@/components/sessionWeatherEventsSections";
import {
  downloadSessionReport,
  downloadSessionResource,
  fetchSessionSummary,
} from "@/utility/api/session";
import {
  canDownload,
  describeSessionFailure,
  formatSimTime,
  formatStartedAtUtc,
  SESSION_DOWNLOAD_RESOURCE_META,
  SESSION_SUMMARY_POLL_INTERVAL_MS,
  type DownloadableSessionResource,
  type SessionDownloadFailure,
  type SessionDownloadTarget,
  type SessionPanelState,
} from "@/utility/session/sessionRecording";

const SessionRecordingPanel: React.FC = () => {
  const [state, setState] = useState<SessionPanelState>({ kind: "loading" });
  const [downloading, setDownloading] = useState<SessionDownloadTarget | null>(
    null
  );
  const [downloadFailure, setDownloadFailure] =
    useState<SessionDownloadFailure | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const abortController = new AbortController();

    const poll = async () => {
      const result = await fetchSessionSummary(abortController.signal);
      if (!aliveRef.current) {
        return;
      }
      if (result.kind === "error") {
        setState({ kind: "unavailable", failure: result.failure });
      } else if (result.session.kind === "no-session") {
        setState({ kind: "no-session" });
      } else {
        setState({ kind: "recording", summary: result.session.summary });
      }
      if (!aliveRef.current) {
        return;
      }
      timeoutId = setTimeout(() => {
        void poll();
      }, SESSION_SUMMARY_POLL_INTERVAL_MS);
    };

    void poll();

    return () => {
      aliveRef.current = false;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      abortController.abort();
    };
  }, []);

  const onDownload = async (resource: DownloadableSessionResource) => {
    if (downloading !== null) {
      return;
    }
    setDownloading(resource);
    setDownloadFailure(null);
    const result = await downloadSessionResource(resource);
    if (!aliveRef.current) {
      return;
    }
    if (result.kind === "error") {
      setDownloadFailure(result.failure);
    }
    setDownloading(null);
  };

  const onDownloadReport = async () => {
    if (downloading !== null) {
      return;
    }
    setDownloading("report.json");
    setDownloadFailure(null);
    const result = await downloadSessionReport();
    if (!aliveRef.current) {
      return;
    }
    if (result.kind === "error") {
      setDownloadFailure(result.failure);
    }
    setDownloading(null);
  };

  const csvEnabled = downloading === null && canDownload(state, "tracks.csv");
  const jsonlEnabled =
    downloading === null && canDownload(state, "events.jsonl");
  const startedAtUtc =
    state.kind === "recording" ? state.summary.startedAtUtc : null;

  return (
    <div
      data-testid="session-recording-panel"
      className="bg-atc-surface border border-atc-border rounded-lg p-3"
    >
      <h3 className="text-xs font-bold text-atc-text font-mono tracking-wider mb-2 text-center">
        SESSION RECORDING
      </h3>
      <div className="flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90">
        {state.kind === "loading" ? (
          <>
            <Row label="SCENARIO" value="…" />
            <Row label="STARTED (UTC)" value="…" />
            <Row label="SIM TIME" value="…" />
            <Row label="SAMPLES" value="…" />
            <Row label="EVENTS" value="…" />
          </>
        ) : null}

        {state.kind === "no-session" ? (
          <div className="space-y-1 text-center">
            <div className="font-bold tracking-wider">NO SESSION</div>
            <div className="text-atc-text/70">
              Load a scenario to start recording.
            </div>
          </div>
        ) : null}

        {state.kind === "unavailable" ? (
          <div className="font-bold tracking-wider text-center">
            {describeSessionFailure(state.failure)}
          </div>
        ) : null}

        {state.kind === "recording" ? (
          <>
            <Row
              label="SCENARIO"
              value={state.summary.scenarioName ?? "—"}
              truncate
              title={state.summary.scenarioName ?? "—"}
            />
            <Row
              label="STARTED (UTC)"
              value={formatStartedAtUtc(state.summary.startedAtUtc)}
            />
            <Row
              label="SIM TIME"
              value={formatSimTime(state.summary.simTimeSeconds)}
            />
            <Row
              label="SAMPLES"
              value={String(state.summary.trackSampleCount)}
            />
            <Row label="EVENTS" value={String(state.summary.eventCount)} />
            {state.summary.trackSampleCount === 0 ? (
              <div className="text-atc-text/70 text-center">
                No track samples yet. Start the simulation.
              </div>
            ) : null}
            {state.summary.droppedTrackSamples > 0 ||
            state.summary.droppedEvents > 0 ? (
              <div className="text-atc-warning text-center tracking-wider">
                {`DROPPED ${state.summary.droppedTrackSamples} SAMPLES / ${state.summary.droppedEvents} EVENTS (OLDEST FIRST). DOWNLOADS ARE INCOMPLETE.`}
              </div>
            ) : null}
            <div className="text-atc-text/70 text-center">
              Loading a new scenario replaces this recording.
            </div>
          </>
        ) : null}

        <button
          type="button"
          disabled={!csvEnabled}
          onClick={() => {
            void onDownload("tracks.csv");
          }}
          className="w-full px-3 py-2 bg-atc-bg text-atc-text font-bold text-[10px]
                     rounded border border-atc-border font-mono tracking-wider
                     transition-colors duration-200
                     hover:border-atc-accent/60
                     focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {downloading === "tracks.csv"
            ? "DOWNLOADING…"
            : SESSION_DOWNLOAD_RESOURCE_META["tracks.csv"].buttonLabel}
        </button>

        <button
          type="button"
          disabled={!jsonlEnabled}
          onClick={() => {
            void onDownload("events.jsonl");
          }}
          className="w-full px-3 py-2 bg-atc-bg text-atc-text font-bold text-[10px]
                     rounded border border-atc-border font-mono tracking-wider
                     transition-colors duration-200
                     hover:border-atc-accent/60
                     focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                     disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {downloading === "events.jsonl"
            ? "DOWNLOADING…"
            : SESSION_DOWNLOAD_RESOURCE_META["events.jsonl"].buttonLabel}
        </button>

        {downloadFailure !== null ? (
          <div
            role="alert"
            className="text-atc-warning text-center tracking-wider"
          >
            {`DOWNLOAD FAILED: ${describeSessionFailure(downloadFailure)}`}
          </div>
        ) : null}

        <SessionReportSection
          startedAtUtc={startedAtUtc}
          downloadBusy={downloading !== null}
          reportDownloading={downloading === "report.json"}
          onDownloadReport={() => {
            void onDownloadReport();
          }}
        />
        <SessionWeatherEventsSections startedAtUtc={startedAtUtc} />
        <SessionActionTimelineSection startedAtUtc={startedAtUtc} />
      </div>
    </div>
  );
};

function Row({
  label,
  value,
  truncate = false,
  title,
}: {
  label: string;
  value: string;
  truncate?: boolean;
  title?: string;
}) {
  return (
    <div className="flex items-baseline gap-2 min-w-0">
      <span className="shrink-0 text-atc-text/70 tracking-wider">{label}</span>
      <span
        className={`min-w-0 text-right flex-1 ${truncate ? "truncate" : ""}`}
        title={title}
      >
        {value}
      </span>
    </div>
  );
}

export default SessionRecordingPanel;
