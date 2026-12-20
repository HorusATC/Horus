import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionRecordingPanel from "./sessionRecordingPanel";
import * as sessionApi from "@/utility/api/session";
import {
  SESSION_SUMMARY_POLL_INTERVAL_MS,
  type ActiveSessionSummary,
} from "@/utility/session/sessionRecording";

jest.mock("@/utility/api/session", () => ({
  fetchSessionSummary: jest.fn(),
  fetchSessionReport: jest.fn(),
  downloadSessionResource: jest.fn(),
  downloadSessionReport: jest.fn(),
}));

const LIMITS = {
  maxTrackSamples: 720000,
  maxEvents: 100000,
  maxBodyBytes: 65536,
};

const recordingSummary: ActiveSessionSummary = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 4,
  trackSampleCount: 20,
  eventCount: 3,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  limits: LIMITS,
};

const fetchSessionSummary = sessionApi.fetchSessionSummary as jest.Mock;
const fetchSessionReport = sessionApi.fetchSessionReport as jest.Mock;
const downloadSessionResource = sessionApi.downloadSessionResource as jest.Mock;
const downloadSessionReport = sessionApi.downloadSessionReport as jest.Mock;

const emptyReportPayload = {
  kind: "ok" as const,
  session: {
    kind: "active" as const,
    report: {
      scenarioName: "Quickstart RJTT RNAV STAR Sample",
      startedAtUtc: "2026-12-06T10:21:52.474516544Z",
      simTimeSeconds: 4,
      distinctAircraftCount: 1,
      trackSampleCount: 20,
      eventCount: 3,
      truncated: false,
      droppedTrackSamples: 0,
      droppedEvents: 0,
      operatorInputs: {
        total: 0,
        succeeded: 0,
        failed: 0,
        byPathPattern: [],
      },
      stca: {
        episodeCount: 0,
        totalAlertSeconds: 0,
        whiteAlertSeconds: 0,
        redAlertSeconds: 0,
        separationViolationSeconds: 0,
        pairs: [],
      },
      msaw: {
        episodeCount: 0,
        totalAlertSeconds: 0,
        lowSeconds: 0,
        msaSeconds: 0,
        aircraft: [],
      },
      scoring: {
        rulesVersion: "v1",
        baseScore: 100,
        score: 100,
        grade: "A",
        totalDeduction: 0,
        truncated: false,
        deductions: [
          {
            category: "STCA_WHITE_ALERT",
            count: 0,
            seconds: 0,
            pointsPerOccurrence: 2,
            pointsPerSecond: 0,
            points: 0,
          },
          {
            category: "STCA_RED_ALERT",
            count: 0,
            seconds: 0,
            pointsPerOccurrence: 5,
            pointsPerSecond: 0,
            points: 0,
          },
          {
            category: "STCA_SEPARATION_VIOLATION",
            count: 0,
            seconds: 0,
            pointsPerOccurrence: 0,
            pointsPerSecond: 1,
            points: 0,
          },
          {
            category: "MSAW_MSA",
            count: 0,
            seconds: 0,
            pointsPerOccurrence: 3,
            pointsPerSecond: 0,
            points: 0,
          },
          {
            category: "MSAW_LOW",
            count: 0,
            seconds: 0,
            pointsPerOccurrence: 6,
            pointsPerSecond: 0,
            points: 0,
          },
        ],
      },
    },
  },
};

describe("SessionRecordingPanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    jest.useRealTimers();
    fetchSessionSummary.mockReset();
    fetchSessionReport.mockReset();
    downloadSessionResource.mockReset();
    downloadSessionReport.mockReset();
    fetchSessionReport.mockResolvedValue(emptyReportPayload);
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
  });

  function mountPanel() {
    view = render(<SessionRecordingPanel />);
    return view;
  }

  it("shows loading placeholders before the first response", () => {
    fetchSessionSummary.mockReturnValue(new Promise(() => undefined));
    mountPanel();
    expect(screen.getByText("SESSION RECORDING")).toBeInTheDocument();
    expect(screen.getAllByText("…")).toHaveLength(5);
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeDisabled();
  });

  it("shows NO SESSION when startedAtUtc is null", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "no-session" },
    });
    mountPanel();
    await waitFor(() => {
      expect(screen.getByText("NO SESSION")).toBeInTheDocument();
    });
    expect(
      screen.getByText("Load a scenario to start recording.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeDisabled();
  });

  it("shows recording fields and enables both downloads when counts are positive", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    mountPanel();
    await waitFor(() => {
      expect(
        screen.getByText("Quickstart RJTT RNAV STAR Sample")
      ).toBeInTheDocument();
    });
    expect(screen.getByText("10:21:52Z")).toBeInTheDocument();
    expect(screen.getByText("00:00:04")).toBeInTheDocument();
    expect(screen.getByText("20")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(
      screen.getByText("Loading a new scenario replaces this recording.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeEnabled();
  });

  it("disables CSV only when track samples are zero", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        summary: {
          ...recordingSummary,
          trackSampleCount: 0,
          eventCount: 1,
          simTimeSeconds: 0,
        },
      },
    });
    mountPanel();
    await waitFor(() => {
      expect(
        screen.getByText("No track samples yet. Start the simulation.")
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeEnabled();
  });

  it("shows dropped warning with both counters", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        summary: {
          ...recordingSummary,
          droppedTrackSamples: 2,
          droppedEvents: 0,
        },
      },
    });
    mountPanel();
    await waitFor(() => {
      expect(
        screen.getByText(
          "DROPPED 2 SAMPLES / 0 EVENTS (OLDEST FIRST). DOWNLOADS ARE INCOMPLETE."
        )
      ).toBeInTheDocument();
    });
  });

  it("shows BACKEND UNREACHABLE without stale numbers", async () => {
    fetchSessionSummary
      .mockResolvedValueOnce({
        kind: "ok",
        session: { kind: "active", summary: recordingSummary },
      })
      .mockResolvedValueOnce({
        kind: "error",
        failure: { reason: "unreachable" },
      });
    jest.useFakeTimers();
    mountPanel();
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      screen.getByText("Quickstart RJTT RNAV STAR Sample")
    ).toBeInTheDocument();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SESSION_SUMMARY_POLL_INTERVAL_MS);
    });
    expect(screen.getByText("BACKEND UNREACHABLE")).toBeInTheDocument();
    expect(
      screen.queryByText("Quickstart RJTT RNAV STAR Sample")
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeDisabled();
  });

  it("shows BACKEND ERROR for non-unreachable http failures", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "error",
      failure: { reason: "http-error", status: 500 },
    });
    mountPanel();
    await waitFor(() => {
      expect(screen.getByText("BACKEND ERROR (HTTP 500)")).toBeInTheDocument();
    });
  });

  it("shows UNEXPECTED RESPONSE for invalid payloads", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "error",
      failure: { reason: "invalid-response" },
    });
    mountPanel();
    await waitFor(() => {
      expect(screen.getByText("UNEXPECTED RESPONSE")).toBeInTheDocument();
    });
  });

  it("restores recording after a failed poll succeeds", async () => {
    fetchSessionSummary
      .mockResolvedValueOnce({
        kind: "error",
        failure: { reason: "unreachable" },
      })
      .mockResolvedValueOnce({
        kind: "ok",
        session: { kind: "active", summary: recordingSummary },
      });
    jest.useFakeTimers();
    mountPanel();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByText("BACKEND UNREACHABLE")).toBeInTheDocument();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SESSION_SUMMARY_POLL_INTERVAL_MS);
    });
    expect(
      screen.getByText("Quickstart RJTT RNAV STAR Sample")
    ).toBeInTheDocument();
  });

  it("polls every 3000 ms only after the previous response", async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    fetchSessionSummary
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockResolvedValue({
        kind: "ok",
        session: { kind: "no-session" },
      });
    jest.useFakeTimers();
    mountPanel();
    expect(fetchSessionSummary).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SESSION_SUMMARY_POLL_INTERVAL_MS);
    });
    expect(fetchSessionSummary).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveFirst({
        kind: "ok",
        session: { kind: "no-session" },
      });
      await Promise.resolve();
    });
    expect(fetchSessionSummary).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SESSION_SUMMARY_POLL_INTERVAL_MS);
    });
    expect(fetchSessionSummary).toHaveBeenCalledTimes(2);
  });

  it("does not fetch or update state after unmount", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "no-session" },
    });
    jest.useFakeTimers();
    const { unmount } = render(<SessionRecordingPanel />);
    await act(async () => {
      await Promise.resolve();
    });
    const callsBefore = fetchSessionSummary.mock.calls.length;
    unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(SESSION_SUMMARY_POLL_INTERVAL_MS * 3);
    });
    expect(fetchSessionSummary.mock.calls.length).toBe(callsBefore);
  });

  it("downloads tracks and shows DOWNLOADING while in flight", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    let resolveDownload: (value: unknown) => void = () => undefined;
    downloadSessionResource.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );
    const user = userEvent.setup();
    mountPanel();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
    await user.click(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    );
    expect(
      screen.getByRole("button", { name: /DOWNLOADING…/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeDisabled();
    await act(async () => {
      resolveDownload({ kind: "ok" });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
    expect(downloadSessionResource).toHaveBeenCalledWith("tracks.csv");
  });

  it("ignores rapid double clicks and issues one download", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    let resolveDownload: (value: unknown) => void = () => undefined;
    downloadSessionResource.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );
    const user = userEvent.setup();
    mountPanel();
    const button = await screen.findByRole("button", {
      name: /DOWNLOAD TRACKS \(CSV\)/i,
    });
    await user.click(button);
    await user.click(button);
    expect(downloadSessionResource).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveDownload({ kind: "ok" });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
  });

  it("shows DOWNLOAD FAILED alert and clears it on the next download", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    downloadSessionResource
      .mockResolvedValueOnce({
        kind: "error",
        failure: { reason: "unreachable" },
      })
      .mockResolvedValueOnce({ kind: "ok" });
    const user = userEvent.setup();
    mountPanel();
    await user.click(
      await screen.findByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "DOWNLOAD FAILED: BACKEND UNREACHABLE"
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
    await user.click(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    );
    await waitFor(() => {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
  });

  it("truncates long scenario names and keeps the full title", async () => {
    const longName =
      "Very Long Scenario Name That Should Truncate In The Narrow Panel";
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        summary: { ...recordingSummary, scenarioName: longName },
      },
    });
    mountPanel();
    const el = await screen.findByText(longName);
    expect(el.className).toMatch(/\btruncate\b/);
    expect(el).toHaveAttribute("title", longName);
  });

  it("shows em dash when scenarioName is null", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        summary: { ...recordingSummary, scenarioName: null },
      },
    });
    mountPanel();
    await waitFor(() => {
      expect(screen.getByText("—")).toBeInTheDocument();
    });
  });

  it("renders a collapsed REPORT section at the bottom", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    mountPanel();
    await waitFor(() => {
      expect(screen.getByTestId("session-report-section")).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /^REPORT/ })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(
      screen.queryByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).not.toBeInTheDocument();
  });

  it("shares the download guard across CSV and REPORT JSON", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    let resolveDownload: (value: unknown) => void = () => undefined;
    downloadSessionResource.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );
    const user = userEvent.setup();
    mountPanel();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
      ).toBeEnabled();
    });
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i });
    await user.click(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    );
    expect(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD EVENTS \(JSONL\)/i })
    ).toBeDisabled();
    await act(async () => {
      resolveDownload({ kind: "ok" });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
      ).toBeEnabled();
    });
  });

  it("downloads the report JSON and shows DOWNLOADING while in flight", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    let resolveDownload: (value: unknown) => void = () => undefined;
    downloadSessionReport.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveDownload = resolve;
        })
    );
    const user = userEvent.setup();
    mountPanel();
    await user.click(await screen.findByRole("button", { name: /^REPORT/ }));
    await user.click(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    );
    expect(
      screen.getByRole("button", { name: /DOWNLOADING…/i })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD TRACKS \(CSV\)/i })
    ).toBeDisabled();
    await act(async () => {
      resolveDownload({ kind: "ok" });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
      ).toBeEnabled();
    });
    expect(downloadSessionReport).toHaveBeenCalledTimes(1);
  });

  it("disables REPORT download when there is no session", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "no-session" },
    });
    const user = userEvent.setup();
    mountPanel();
    await user.click(await screen.findByRole("button", { name: /^REPORT/ }));
    expect(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).toBeDisabled();
  });

  it("shows DOWNLOAD FAILED when report download errors", async () => {
    fetchSessionSummary.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", summary: recordingSummary },
    });
    downloadSessionReport.mockResolvedValue({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    const user = userEvent.setup();
    mountPanel();
    await user.click(await screen.findByRole("button", { name: /^REPORT/ }));
    await user.click(
      await screen.findByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "DOWNLOAD FAILED: BACKEND UNREACHABLE"
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
      ).toBeEnabled();
    });
  });
});
