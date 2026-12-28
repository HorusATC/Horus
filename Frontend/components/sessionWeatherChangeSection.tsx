"use client";

import React from "react";
import {
  describeSessionFailure,
  type SessionFetchFailure,
} from "@/utility/session/sessionRecording";
import {
  formatWeatherChangeRow,
  type WeatherChangeEvent,
} from "@/utility/session/weatherChangeTimeline";

export type WeatherChangePanelState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "no-session" }
  | { kind: "unavailable"; failure: SessionFetchFailure }
  | { kind: "ready"; events: WeatherChangeEvent[] };

type SessionWeatherChangeSectionProps = {
  expanded: boolean;
  onToggle: () => void;
  changeState: WeatherChangePanelState;
  refreshEnabled: boolean;
  onRefresh: () => void;
};

const SessionWeatherChangeSection: React.FC<
  SessionWeatherChangeSectionProps
> = ({ expanded, onToggle, changeState, refreshEnabled, onRefresh }) => {
  return (
    <div
      data-testid="session-weather-change-section"
      className="border-t border-atc-border pt-2 mt-1"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        className="w-full flex items-center justify-between px-1 py-1 text-[10px] font-mono
                   font-bold tracking-wider text-atc-text
                   hover:text-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent
                   focus:ring-offset-2 focus:ring-offset-atc-bg rounded"
      >
        <span>WEATHER CHANGES</span>
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
      </button>

      {expanded ? (
        <div className="mt-2 flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90">
          {changeState.kind === "loading" || changeState.kind === "idle" ? (
            <div className="text-center text-atc-text/70">
              LOADING WEATHER CHANGES…
            </div>
          ) : null}

          {changeState.kind === "no-session" ? (
            <div className="space-y-1 text-center">
              <div className="font-bold tracking-wider">NO SESSION</div>
              <div className="text-atc-text/70">
                Load a scenario to view weather changes.
              </div>
            </div>
          ) : null}

          {changeState.kind === "unavailable" ? (
            <div className="font-bold tracking-wider text-center">
              {describeSessionFailure(changeState.failure)}
            </div>
          ) : null}

          {changeState.kind === "ready" ? (
            changeState.events.length === 0 ? (
              <div className="text-center text-atc-text/70">
                NO WEATHER CHANGES.
              </div>
            ) : (
              <div
                data-testid="session-weather-change-list"
                className="space-y-1"
              >
                {changeState.events.map((event, index) => {
                  const row = formatWeatherChangeRow(event);
                  return (
                    <div
                      key={`${event.wallTime}|${event.kind}|${event.simTimeSeconds}|${index}`}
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
            onClick={onRefresh}
            className="w-full px-2 py-1.5 bg-atc-bg text-atc-text font-bold text-[10px]
                       rounded border border-atc-border font-mono tracking-wider
                       transition-colors duration-200
                       hover:border-atc-accent/60
                       focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg
                       disabled:opacity-50 disabled:cursor-not-allowed"
          >
            REFRESH WEATHER CHANGES
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default SessionWeatherChangeSection;
