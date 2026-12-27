"use client";

import React, { useEffect, useRef, useState } from "react";
import { fetchSessionEventsText } from "@/utility/api/session";
import {
  describeSessionFailure,
  type SessionFetchFailure,
} from "@/utility/session/sessionRecording";
import {
  formatWeatherAlertChangeRow,
  parseWeatherAlertChanges,
  type WeatherAlertChangeEvent,
} from "@/utility/session/weatherAlertTimeline";

type SessionWeatherAlertSectionProps = {
  startedAtUtc: string | null;
};

type WeatherAlertPanelState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "no-session" }
  | { kind: "unavailable"; failure: SessionFetchFailure }
  | { kind: "ready"; events: WeatherAlertChangeEvent[] };

const SessionWeatherAlertSection: React.FC<SessionWeatherAlertSectionProps> = ({
  startedAtUtc,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [alertState, setAlertState] = useState<WeatherAlertPanelState>({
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
      requestIdRef.current += 1;
      setAlertState({ kind: "no-session" });
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    setAlertState({ kind: "loading" });

    void (async () => {
      const result = await fetchSessionEventsText(controller.signal);
      if (
        !aliveRef.current ||
        requestIdRef.current !== requestId ||
        controller.signal.aborted
      ) {
        return;
      }
      if (result.kind === "error") {
        setAlertState({ kind: "unavailable", failure: result.failure });
        return;
      }
      setAlertState({
        kind: "ready",
        events: parseWeatherAlertChanges(result.text),
      });
    })();

    return () => {
      requestIdRef.current += 1;
      controller.abort();
    };
  }, [expanded, startedAtUtc, refreshNonce]);

  const refreshEnabled =
    expanded && startedAtUtc !== null && alertState.kind !== "loading";

  return (
    <div
      data-testid="session-weather-alert-section"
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
        <span>WEATHER ALERTS</span>
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
      </button>

      {expanded ? (
        <div className="mt-2 flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90">
          {alertState.kind === "loading" || alertState.kind === "idle" ? (
            <div className="text-center text-atc-text/70">
              LOADING WEATHER ALERTS…
            </div>
          ) : null}

          {alertState.kind === "no-session" ? (
            <div className="space-y-1 text-center">
              <div className="font-bold tracking-wider">NO SESSION</div>
              <div className="text-atc-text/70">
                Load a scenario to view weather alerts.
              </div>
            </div>
          ) : null}

          {alertState.kind === "unavailable" ? (
            <div className="font-bold tracking-wider text-center">
              {describeSessionFailure(alertState.failure)}
            </div>
          ) : null}

          {alertState.kind === "ready" ? (
            alertState.events.length === 0 ? (
              <div className="text-center text-atc-text/70">
                NO WEATHER ALERT CHANGES.
              </div>
            ) : (
              <div
                data-testid="session-weather-alert-list"
                className="space-y-1"
              >
                {alertState.events.map((event, index) => {
                  const row = formatWeatherAlertChangeRow(event);
                  return (
                    <div
                      key={`${event.wallTime}|${event.callsign}|${event.simTimeSeconds}|${index}`}
                      className="space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
                    >
                      <div className="truncate" title={row}>
                        {row}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : null}

          <button
            type="button"
            disabled={!refreshEnabled}
            onClick={() => {
              setRefreshNonce((n) => n + 1);
            }}
            className="w-full px-2 py-1.5 bg-atc-bg text-atc-text font-bold text-[10px]
                       rounded border border-atc-border font-mono tracking-wider
                       transition-colors duration-200
                       hover:border-atc-accent/60
                       focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            REFRESH WEATHER ALERTS
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default SessionWeatherAlertSection;
