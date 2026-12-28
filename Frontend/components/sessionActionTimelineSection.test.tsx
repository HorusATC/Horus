import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionActionTimelineSection from "./sessionActionTimelineSection";
import * as sessionApi from "@/utility/api/session";

jest.mock("@/utility/api/session", () => ({
  fetchSessionEventsText: jest.fn(),
}));

const fetchSessionEventsText = sessionApi.fetchSessionEventsText as jest.Mock;

const controlLine = JSON.stringify({
  kind: "OPERATOR_INPUT",
  simTimeSeconds: 9,
  wallTime: "2026-12-28T00:00:09Z",
  method: "POST",
  pathPattern: "/api/aircraft/control/{callsign}",
  path: "/api/aircraft/control/JAL1",
  callsign: "JAL1",
  status: 200,
  body: JSON.stringify({
    instructedHeading: 270,
    instructedAltitude: 8000,
    instructedGroundSpeed: 220,
  }),
  bodyTruncated: false,
});

const failedLine = JSON.stringify({
  kind: "OPERATOR_INPUT",
  simTimeSeconds: 10,
  wallTime: "2026-12-28T00:00:10Z",
  method: "POST",
  pathPattern: "/api/aircraft/control/{callsign}",
  path: "/api/aircraft/control/ANA2",
  callsign: "ANA2",
  status: 400,
  body: JSON.stringify({
    instructedHeading: 90,
    instructedAltitude: 5000,
    instructedGroundSpeed: 180,
  }),
  bodyTruncated: false,
});

const stcaLine = JSON.stringify({
  kind: "CONFLICT_ALERT_CHANGE",
  simTimeSeconds: 11,
  wallTime: "2026-12-28T00:00:11Z",
  callsignA: "JAL1",
  callsignB: "ANA2",
  from: "SAFE",
  to: "WHITE_CONFLICT",
  currentSeparationViolation: false,
});

describe("SessionActionTimelineSection", () => {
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
      React.ComponentProps<typeof SessionActionTimelineSection>
    > = {}
  ) {
    view = render(
      <SessionActionTimelineSection
        startedAtUtc="2026-12-06T10:21:52.474516544Z"
        {...props}
      />
    );
    return view;
  }

  it("is collapsed by default and does not fetch until opened", () => {
    mount();
    expect(screen.getByText("INSTRUCTIONS & ALERTS")).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /^REFRESH$/i })
    ).not.toBeInTheDocument();
  });

  it("fetches on expand and lists instructions failed and STCA rows", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "ok",
      text: `${controlLine}\n${failedLine}\n${stcaLine}\n`,
    });
    const user = userEvent.setup();
    mount();
    await user.click(
      screen.getByRole("button", { name: /^INSTRUCTIONS & ALERTS/ })
    );
    expect(
      await screen.findByText("00:00:09 JAL1 HDG 270 ALT 8000 GS 220")
    ).toBeInTheDocument();
    expect(
      screen.getByText("00:00:10 ANA2 FAILED 400 HDG 90 ALT 5000 GS 180")
    ).toBeInTheDocument();
    expect(
      screen.getByText("00:00:11 — STCA JAL1/ANA2 SAFE → WHITE_CONFLICT")
    ).toBeInTheDocument();
    expect(
      screen.getByText("2 instructions / 1 failed / 1 alert")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: /^REFRESH$/i })).toBeEnabled();
  });

  it("shows empty message when there are no instructions or alerts", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "ok",
      text: "",
    });
    const user = userEvent.setup();
    mount();
    await user.click(
      screen.getByRole("button", { name: /^INSTRUCTIONS & ALERTS/ })
    );
    expect(
      await screen.findByText("NO INSTRUCTIONS OR ALERTS.")
    ).toBeInTheDocument();
  });

  it("shows NO SESSION when startedAtUtc is null after expand", async () => {
    const user = userEvent.setup();
    mount({ startedAtUtc: null });
    await user.click(
      screen.getByRole("button", { name: /^INSTRUCTIONS & ALERTS/ })
    );
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view weather alerts.")
    ).toBeInTheDocument();
    expect(fetchSessionEventsText).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /^REFRESH$/i })).toBeDisabled();
  });

  it("shows BACKEND UNREACHABLE on fetch failure", async () => {
    fetchSessionEventsText.mockResolvedValue({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    const user = userEvent.setup();
    mount();
    await user.click(
      screen.getByRole("button", { name: /^INSTRUCTIONS & ALERTS/ })
    );
    expect(await screen.findByText("BACKEND UNREACHABLE")).toBeInTheDocument();
  });

  it("refetches when REFRESH is clicked", async () => {
    const laterLine = JSON.stringify({
      kind: "OPERATOR_INPUT",
      simTimeSeconds: 30,
      wallTime: "2026-12-28T00:00:30Z",
      method: "POST",
      pathPattern: "/simulation/start",
      path: "/simulation/start",
      callsign: null,
      status: 200,
      body: "",
      bodyTruncated: false,
    });
    fetchSessionEventsText
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${controlLine}\n`,
      })
      .mockResolvedValueOnce({
        kind: "ok",
        text: `${controlLine}\n${laterLine}\n`,
      });
    const user = userEvent.setup();
    mount();
    await user.click(
      screen.getByRole("button", { name: /^INSTRUCTIONS & ALERTS/ })
    );
    await screen.findByText("00:00:09 JAL1 HDG 270 ALT 8000 GS 220");
    await user.click(screen.getByRole("button", { name: /^REFRESH$/i }));
    await waitFor(() => {
      expect(screen.getByText("00:00:30 — SIM START")).toBeInTheDocument();
    });
    expect(fetchSessionEventsText).toHaveBeenCalledTimes(2);
  });
});
