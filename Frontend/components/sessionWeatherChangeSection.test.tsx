import React from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionWeatherChangeSection from "./sessionWeatherChangeSection";

const cellsEvent = {
  simTimeSeconds: 3,
  wallTime: "2026-12-28T00:00:00Z",
  kind: "CELLS" as const,
  summary: "2 cells",
};

const windEvent = {
  simTimeSeconds: 12,
  wallTime: "2026-12-28T00:00:12Z",
  kind: "WIND PROFILE" as const,
  summary: "1 levels",
};

describe("SessionWeatherChangeSection", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  function mount(
    props: Partial<
      React.ComponentProps<typeof SessionWeatherChangeSection>
    > = {}
  ) {
    const onToggle = jest.fn();
    const onRefresh = jest.fn();
    view = render(
      <SessionWeatherChangeSection
        expanded={false}
        onToggle={onToggle}
        changeState={{ kind: "idle" }}
        refreshEnabled={false}
        onRefresh={onRefresh}
        {...props}
      />
    );
    return { view, onToggle, onRefresh };
  }

  it("is collapsed by default and hides refresh until opened", () => {
    mount();
    expect(screen.getByText("WEATHER CHANGES")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /REFRESH WEATHER CHANGES/i })
    ).not.toBeInTheDocument();
  });

  it("lists weather change rows when expanded and ready", () => {
    mount({
      expanded: true,
      changeState: { kind: "ready", events: [cellsEvent, windEvent] },
      refreshEnabled: true,
    });
    expect(screen.getByText("00:00:03 CELLS 2 cells")).toBeInTheDocument();
    expect(
      screen.getByText("00:00:12 WIND PROFILE 1 levels")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER CHANGES/i })
    ).toBeEnabled();
  });

  it("shows empty message when there are no weather changes", () => {
    mount({
      expanded: true,
      changeState: { kind: "ready", events: [] },
      refreshEnabled: true,
    });
    expect(screen.getByText("NO WEATHER CHANGES.")).toBeInTheDocument();
  });

  it("shows NO SESSION when expanded without a session", () => {
    mount({
      expanded: true,
      changeState: { kind: "no-session" },
      refreshEnabled: false,
    });
    expect(screen.getByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view weather changes.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER CHANGES/i })
    ).toBeDisabled();
  });

  it("shows BACKEND UNREACHABLE on fetch failure", () => {
    mount({
      expanded: true,
      changeState: {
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
      changeState: { kind: "ready", events: [cellsEvent] },
      refreshEnabled: true,
    });
    await user.click(screen.getByRole("button", { name: /^WEATHER CHANGES/ }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    await user.click(
      screen.getByRole("button", { name: /REFRESH WEATHER CHANGES/i })
    );
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});
