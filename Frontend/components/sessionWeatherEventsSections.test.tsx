import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionWeatherEventsSections from "./sessionWeatherEventsSections";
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

const cellsLine = JSON.stringify({
  kind: "OPERATOR_INPUT",
  simTimeSeconds: 5,
  wallTime: "2026-12-28T00:00:05Z",
  method: "PUT",
  pathPattern: "/api/scenario/weather",
  path: "/api/scenario/weather",
  callsign: null,
  status: 200,
  body: JSON.stringify({ cells: [{}, {}] }),
  bodyTruncated: false,
});

const windLine = JSON.stringify({
  kind: "OPERATOR_INPUT",
  simTimeSeconds: 8,
  wallTime: "2026-12-28T00:00:08Z",
  method: "PUT",
  pathPattern: "/api/scenario/wind-profile",
  path: "/api/scenario/wind-profile",
  callsign: null,
  status: 200,
  body: JSON.stringify({ levels: [{}] }),
  bodyTruncated: false,
});

describe("SessionWeatherEventsSections", () => {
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
    props: Partial<
      React.ComponentProps<typeof SessionWeatherEventsSections>
    > = {}
  ) {
    view = render(
      <SessionWeatherEventsSections
        startedAtUtc="2026-12-06T10:21:52.474516544Z"
        {...props}
      />
    );
    return view;
  }

  it("does not fetch until a section is opened", () => {
    mount();
    expect(screen.getByText("WEATHER ALERTS")).toBeInTheDocument();
    expect(screen.getByText("WEATHER CHANGES")).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
  });

  it("fetches once for weather alerts and reuses the text for weather changes", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "ok",
      text: `${onsetLine}\n${cellsLine}\n${windLine}\n`,
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    expect(
      await screen.findByText("00:00:03 JAL512 — → HEAVY/INSIDE")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: /^WEATHER CHANGES/ }));
    expect(
      await screen.findByText("00:00:05 CELLS 2 cells")
    ).toBeInTheDocument();
    expect(
      screen.getByText("00:00:08 WIND PROFILE 1 level")
    ).toBeInTheDocument();
    expect(
      screen.getByText("00:00:03 JAL512 — → HEAVY/INSIDE")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(1);
  });

  it("refetches when WEATHER ALERTS refresh is clicked", async () => {
    const laterAlert = JSON.stringify({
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
        text: `${onsetLine}\n${cellsLine}\n`,
      })
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${onsetLine}\n${laterAlert}\n${cellsLine}\n`,
      });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    await user.click(screen.getByRole("button", { name: /^WEATHER CHANGES/ }));
    await screen.findByText("00:00:03 JAL512 — → HEAVY/INSIDE");
    await screen.findByText("00:00:05 CELLS 2 cells");
    await user.click(
      screen.getByRole("button", { name: /REFRESH WEATHER ALERTS/i })
    );
    await waitFor(() => {
      expect(
        screen.getByText("00:00:30 JAL512 HEAVY/INSIDE → —")
      ).toBeInTheDocument();
    });
    expect(screen.getByText("00:00:05 CELLS 2 cells")).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(2);
  });

  it("refetches when WEATHER CHANGES refresh is clicked", async () => {
    fetchSessionEventsText
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${onsetLine}\n${cellsLine}\n`,
      })
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${onsetLine}\n${cellsLine}\n${windLine}\n`,
      });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    await user.click(screen.getByRole("button", { name: /^WEATHER CHANGES/ }));
    await screen.findByText("00:00:03 JAL512 — → HEAVY/INSIDE");
    await screen.findByText("00:00:05 CELLS 2 cells");
    await user.click(
      screen.getByRole("button", { name: /REFRESH WEATHER CHANGES/i })
    );
    await waitFor(() => {
      expect(
        screen.getByText("00:00:08 WIND PROFILE 1 level")
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText("00:00:03 JAL512 — → HEAVY/INSIDE")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(2);
  });

  it("shows NO SESSION for both sections without fetching", async () => {
    const user = userEvent.setup();
    mount({ startedAtUtc: null });
    await user.click(screen.getByRole("button", { name: /^WEATHER ALERTS/ }));
    await user.click(screen.getByRole("button", { name: /^WEATHER CHANGES/ }));
    expect(await screen.findAllByText("NO SESSION")).toHaveLength(2);
    expect(
      screen.getByText("Load a scenario to view weather alerts.")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view weather changes.")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
  });
});
