import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionWeatherAlertSection from "./sessionWeatherAlertSection";

const onsetEvent = {
  simTimeSeconds: 3,
  wallTime: "2026-12-27T00:00:00Z",
  callsign: "JAL512",
  from: null,
  to: { intensity: "HEAVY" as const, trigger: "INSIDE" as const },
};

describe("SessionWeatherAlertSection", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  function mount(
    props: Partial<React.ComponentProps<typeof SessionWeatherAlertSection>> = {}
  ) {
    const onToggle = jest.fn();
    const onRefresh = jest.fn();
    view = render(
      <SessionWeatherAlertSection
        expanded={false}
        onToggle={onToggle}
        alertState={{ kind: "idle" }}
        refreshEnabled={false}
        onRefresh={onRefresh}
        {...props}
      />
    );
    return { view, onToggle, onRefresh };
  }

  it("is collapsed by default and hides refresh until opened", () => {
    mount();
    expect(screen.getByText("WEATHER ALERTS")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).not.toBeInTheDocument();
  });

  it("lists weather alert changes when expanded and ready", () => {
    mount({
      expanded: true,
      alertState: { kind: "ready", events: [onsetEvent] },
      refreshEnabled: true,
    });
    expect(
      screen.getByText("00:00:03 JAL512 — → HEAVY/INSIDE")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).toBeEnabled();
  });

  it("shows empty message when there are no weather alert changes", () => {
    mount({
      expanded: true,
      alertState: { kind: "ready", events: [] },
      refreshEnabled: true,
    });
    expect(screen.getByText("NO WEATHER ALERT CHANGES.")).toBeInTheDocument();
  });

  it("shows NO SESSION when expanded without a session", () => {
    mount({
      expanded: true,
      alertState: { kind: "no-session" },
      refreshEnabled: false,
    });
    expect(screen.getByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view weather alerts.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).toBeDisabled();
  });

  it("shows BACKEND UNREACHABLE on fetch failure", () => {
    mount({
      expanded: true,
      alertState: {
        kind: "unavailable",
        failure: { reason: "unreachable" },
      },
    });
    expect(screen.getByText("BACKEND UNREACHABLE")).toBeInTheDocument();
  });

  it("invokes onToggle and onRefresh", async () => {
    const user = userEvent.setup();
    const { onToggle, onRefresh } = mount({
      expanded: true,
      alertState: { kind: "ready", events: [onsetEvent] },
      refreshEnabled: true,
    });
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    await user.click(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
