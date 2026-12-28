"use client";

import React, { useEffect, useRef, useState } from "react";
import SessionWeatherAlertSection, {
  type WeatherAlertPanelState,
} from "@/components/sessionWeatherAlertSection";
import SessionWeatherChangeSection, {
  type WeatherChangePanelState,
} from "@/components/sessionWeatherChangeSection";
import { fetchSessionEventsText } from "@/utility/api/session";
import { parseWeatherAlertChanges } from "@/utility/session/weatherAlertTimeline";
import { parseWeatherChanges } from "@/utility/session/weatherChangeTimeline";

type SessionWeatherEventsSectionsProps = {
  startedAtUtc: string | null;
};

type SharedEventsState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "no-session" }
  | {
      kind: "unavailable";
      failure: Extract<
        WeatherAlertPanelState,
        { kind: "unavailable" }
      >["failure"];
    }
  | { kind: "ready"; text: string };

const SessionWeatherEventsSections: React.FC<
  SessionWeatherEventsSectionsProps
> = ({ startedAtUtc }) => {
  const [alertsExpanded, setAlertsExpanded] = useState(false);
  const [changesExpanded, setChangesExpanded] = useState(false);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const [eventsState, setEventsState] = useState<SharedEventsState>({
    kind: "idle",
  });
  const aliveRef = useRef(true);
  const requestIdRef = useRef(0);

  const anyExpanded = alertsExpanded || changesExpanded;

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!anyExpanded) {
      return;
    }
    if (startedAtUtc === null) {
      requestIdRef.current += 1;
      setEventsState({ kind: "no-session" });
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    const controller = new AbortController();
    setEventsState({ kind: "loading" });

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
        setEventsState({ kind: "unavailable", failure: result.failure });
        return;
      }
      setEventsState({ kind: "ready", text: result.text });
    })();

    return () => {
      requestIdRef.current += 1;
      controller.abort();
    };
  }, [anyExpanded, startedAtUtc, refreshNonce]);

  const refreshEnabled =
    anyExpanded && startedAtUtc !== null && eventsState.kind !== "loading";

  const alertState: WeatherAlertPanelState =
    eventsState.kind === "ready"
      ? {
          kind: "ready",
          events: parseWeatherAlertChanges(eventsState.text),
        }
      : eventsState;

  const changeState: WeatherChangePanelState =
    eventsState.kind === "ready"
      ? {
          kind: "ready",
          events: parseWeatherChanges(eventsState.text),
        }
      : eventsState;

  return (
    <>
      <SessionWeatherAlertSection
        expanded={alertsExpanded}
        onToggle={() => {
          setAlertsExpanded((prev) => !prev);
        }}
        alertState={alertState}
        refreshEnabled={refreshEnabled}
        onRefresh={() => {
          setRefreshNonce((n) => n + 1);
        }}
      />
      <SessionWeatherChangeSection
        expanded={changesExpanded}
        onToggle={() => {
          setChangesExpanded((prev) => !prev);
        }}
        changeState={changeState}
        refreshEnabled={refreshEnabled}
        onRefresh={() => {
          setRefreshNonce((n) => n + 1);
        }}
      />
    </>
  );
};

export default SessionWeatherEventsSections;
