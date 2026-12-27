import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionWeatherAlertSection from "./sessionWeatherAlertSection";
import * as sessionApi from "@/utility/api/session";

jest.mock("@/utility/api/session", () => ({
  fetchSessionEventsText: jest.fn(),
}));

const fetchSessionEventsText = sessionApi.fetchSessionEventsText as jest.Mock;

const onsetLine = JSON.stringify({
  kind: "WEATHER_ALERT_CHANGE",
  simTimeSeconds: 3,
  wallTime: "2026-12-27T00:00:00Z",
  callsign: "JAL512",
  fromIntensity: null,
  fromTrigger: null,
  toIntensity: "HEAVY",
  toTrigger: "INSIDE",
});

describe("SessionWeatherAlertSection", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    fetchSessionEventsText.mockReset();
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  function mount(
    props: Partial<React.ComponentProps<typeof SessionWeatherAlertSection>> = {}
  ) {
    view = render(
      <SessionWeatherAlertSection
        startedAtUtc="2026-12-06T10:21:52.474516544Z"
        {...props}
      />
    );
    return view;
  }

  it("is collapsed by default and does not fetch until opened", () => {
    mount();
    expect(screen.getByText("WEATHER ALERTS")).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).not.toBeInTheDocument();
  });

  it("fetches on expand and lists weather alert changes", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "ok",
      text: `${onsetLine}\n`,
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(
      await screen.findByText("00:00:03 JAL512 — → HEAVY/INSIDE")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).toBeEnabled();
  });

  it("shows empty message when there are no weather alert changes", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "ok",
      text: "",
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(
      await screen.findByText("NO WEATHER ALERT CHANGES.")
    ).toBeInTheDocument();
  });

  it("shows NO SESSION when startedAtUtc is null after expand", async () => {
    const user = userEvent.setup();
    mount({ startedAtUtc: null });
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view weather alerts.")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    ).toBeDisabled();
  });

  it("shows BACKEND UNREACHABLE on fetch failure", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(await screen.findByText("BACKEND UNREACHABLE")).toBeInTheDocument();
  });

  it("refetches when REFRESH WEATHER ALERTS is clicked", async () => {
    const laterLine = JSON.stringify({
      kind: "WEATHER_ALERT_CHANGE",
      simTimeSeconds: 30,
      wallTime: "2026-12-27T00:00:30Z",
      callsign: "JAL512",
      fromIntensity: "HEAVY",
      fromTrigger: "INSIDE",
      toIntensity: null,
      toTrigger: null,
    });
    fetchSessionEventsText
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${onsetLine}\n`,
      })
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${onsetLine}\n${laterLine}\n`,
      });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    await screen.findByText("00:00:03 JAL512 — → HEAVY/INSIDE");
    await user.click(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    );
    await waitFor(() => {
      expect(
        screen.getByText("00:00:30 JAL512 HEAVY/INSIDE → —")
      ).toBeInTheDocument();
    });
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(2);
  });
});
