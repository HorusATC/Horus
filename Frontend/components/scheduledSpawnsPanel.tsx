"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  SCHEDULED_SPAWNS_POLL_INTERVAL_MS,
  fetchScheduledSpawns,
  type ScheduledSpawnsResponseDto,
} from "@/utility/api/scheduledSpawns";
import {
  formatCountdown,
  formatRouteLabel,
  formatSimTime,
} from "@/utility/scenario/scheduledSpawnFormat";

type PanelState =
  | { kind: "pending" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: ScheduledSpawnsResponseDto };

const ScheduledSpawnsPanel: React.FC = () => {
  const [state, setState] = useState<PanelState>({ kind: "pending" });
  const aliveRef = useRef(true);
  const requestIdRef = useRef(0);

  useEffect(() => {
    aliveRef.current = true;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    const abortController = new AbortController();

    const poll = async () => {
      const requestId = requestIdRef.current + 1;
      requestIdRef.current = requestId;
      const result = await fetchScheduledSpawns(abortController.signal);
      if (
        !aliveRef.current ||
        requestIdRef.current !== requestId ||
        abortController.signal.aborted
      ) {
        return;
      }
      if (result.ok) {
        setState({ kind: "ready", data: result.data });
      } else if (result.kind !== "aborted") {
        setState({ kind: "error", message: result.message });
      }
      if (!aliveRef.current || abortController.signal.aborted) {
        return;
      }
      timeoutId = setTimeout(() => {
        void poll();
      }, SCHEDULED_SPAWNS_POLL_INTERVAL_MS);
    };

    void poll();

    return () => {
      aliveRef.current = false;
      requestIdRef.current += 1;
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
      abortController.abort();
    };
  }, []);

  if (state.kind === "pending") {
    return null;
  }

  if (state.kind === "error") {
    return (
      <div
        data-testid="scheduled-spawns-panel-error"
        className="bg-atc-surface border border-atc-border rounded-lg p-3"
      >
        <p className="text-[10px] font-mono text-atc-warning text-center">
          SCHEDULED SPAWNS UNAVAILABLE
        </p>
        <p className="text-[10px] font-mono text-atc-text-muted text-center mt-1">
          {state.message}
        </p>
      </div>
    );
  }

  if (state.data.scheduledCount === 0) {
    return null;
  }

  return (
    <div
      data-testid="scheduled-spawns-panel"
      className="bg-atc-surface border border-atc-border rounded-lg p-3 w-full max-w-80"
    >
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <h3 className="text-xs font-bold text-atc-text font-mono tracking-wider">
          {`SCHEDULED SPAWNS (${state.data.scheduledCount})`}
        </h3>
        <span
          data-testid="scheduled-spawns-sim-time"
          className="text-[10px] font-mono tabular-nums text-atc-text-muted whitespace-nowrap"
        >
          {`SIM ${formatSimTime(state.data.simTimeSeconds)}`}
        </span>
      </div>
      <ol
        data-testid="scheduled-spawns-list"
        className="flex flex-col space-y-2 text-[10px] font-mono text-atc-text/90"
      >
        {state.data.scheduled.map((item) => {
          const route = formatRouteLabel(item.origin, item.destination);
          return (
            <li
              key={`${item.callsign}@${item.spawnTime}`}
              data-testid={`scheduled-spawn-row-${item.callsign}`}
              className="border-t border-atc-border/60 pt-2 first:border-t-0 first:pt-0"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-bold tracking-wide">{item.callsign}</span>
                <span className="tabular-nums text-atc-accent">
                  {formatCountdown(item.remainingSeconds)}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-atc-text-muted">
                <span className="tabular-nums">
                  {`@${formatSimTime(item.spawnTime)}`}
                </span>
                {item.aircraftType ? (
                  <span data-testid={`scheduled-spawn-type-${item.callsign}`}>
                    {item.aircraftType}
                  </span>
                ) : null}
                {route ? (
                  <span data-testid={`scheduled-spawn-route-${item.callsign}`}>
                    {route}
                  </span>
                ) : null}
                {item.procedureId ? (
                  <span
                    data-testid={`scheduled-spawn-procedure-${item.callsign}`}
                  >
                    {item.procedureId}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default ScheduledSpawnsPanel;
