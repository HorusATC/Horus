import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SessionReportSection from "./sessionReportSection";
import * as sessionApi from "@/utility/api/session";
import type { ActiveSessionReport } from "@/utility/session/sessionRecording";

jest.mock("@/utility/api/session", () => ({
  fetchSessionReport: jest.fn(),
}));

const fetchSessionReport = sessionApi.fetchSessionReport as jest.Mock;

const activeReport: ActiveSessionReport = {
  scenarioName: "Quickstart RJTT RNAV STAR Sample",
  startedAtUtc: "2026-12-06T10:21:52.474516544Z",
  simTimeSeconds: 12,
  distinctAircraftCount: 2,
  trackSampleCount: 24,
  eventCount: 5,
  truncated: false,
  droppedTrackSamples: 0,
  droppedEvents: 0,
  operatorInputs: {
    total: 3,
    succeeded: 2,
    failed: 1,
    byPathPattern: [
      {
        pathPattern: "/api/aircraft/control/{callsign}",
        count: 2,
        succeeded: 2,
        failed: 0,
      },
    ],
  },
  stca: {
    episodeCount: 1,
    totalAlertSeconds: 4,
    whiteAlertSeconds: 3,
    redAlertSeconds: 1,
    separationViolationSeconds: 0,
    pairs: [
      {
        callsignA: "ANA123",
        callsignB: "JAL456",
        episodeCount: 1,
        totalAlertSeconds: 4,
        whiteAlertSeconds: 3,
        redAlertSeconds: 1,
        separationViolationSeconds: 0,
        maxAlertLevel: "RED_CONFLICT",
        firstSimTimeSeconds: 2,
        lastSimTimeSeconds: 5,
        activeAtEnd: true,
      },
    ],
  },
  msaw: {
    episodeCount: 1,
    totalAlertSeconds: 2,
    lowSeconds: 1,
    msaSeconds: 1,
    aircraft: [
      {
        callsign: "ANA123",
        episodeCount: 1,
        totalAlertSeconds: 2,
        lowSeconds: 1,
        msaSeconds: 1,
        firstSimTimeSeconds: 8,
        lastSimTimeSeconds: 9,
        activeAtEnd: false,
      },
    ],
  },
  weather: {
    episodeCount: 1,
    insideEpisodeCount: 1,
    predictedOnlyEpisodeCount: 0,
    totalAlertSeconds: 30,
    insideSeconds: 20,
    predictedSeconds: 10,
    peakIntensity: "HEAVY",
    aircraft: [
      {
        callsign: "JAL512",
        episodeCount: 1,
        insideEpisodeCount: 1,
        predictedOnlyEpisodeCount: 0,
        totalAlertSeconds: 30,
        insideSeconds: 20,
        predictedSeconds: 10,
        peakIntensity: "HEAVY",
        firstSimTimeSeconds: 3,
        lastSimTimeSeconds: 32,
        activeAtEnd: true,
      },
    ],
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
};

const emptyDeductions = activeReport.scoring.deductions;

const scoredReport: ActiveSessionReport = {
  ...activeReport,
  scoring: {
    rulesVersion: "v1",
    baseScore: 100,
    score: 88,
    grade: "B",
    totalDeduction: 12,
    truncated: false,
    deductions: [
      {
        category: "STCA_WHITE_ALERT",
        count: 1,
        seconds: 0,
        pointsPerOccurrence: 2,
        pointsPerSecond: 0,
        points: 2,
      },
      {
        category: "STCA_RED_ALERT",
        count: 1,
        seconds: 0,
        pointsPerOccurrence: 5,
        pointsPerSecond: 0,
        points: 5,
      },
      {
        category: "STCA_SEPARATION_VIOLATION",
        count: 0,
        seconds: 5,
        pointsPerOccurrence: 0,
        pointsPerSecond: 1,
        points: 5,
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
};

const SCORING_UPPER_BOUND_WARNING =
  "LOWER-BOUND DATA — DEDUCTIONS MAY BE UNDERSTATED; SCORE IS AN UPPER BOUND.";

const GRADE_BADGE_CLASS: Record<
  ActiveSessionReport["scoring"]["grade"],
  string
> = {
  A: "border-atc-accent-hover",
  B: "border-atc-text/70",
  C: "border-atc-warning",
  D: "border-atc-danger",
  F: "bg-atc-danger/20 border-atc-danger",
};

describe("SessionReportSection", () => {
  let view: ReturnType<typeof render> | null = null;
  const onDownloadReport = jest.fn();

  beforeEach(() => {
    fetchSessionReport.mockReset();
    onDownloadReport.mockReset();
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
  });

  function mount(
    props: Partial<React.ComponentProps<typeof SessionReportSection>> = {}
  ) {
    view = render(
      <SessionReportSection
        startedAtUtc="2026-12-06T10:21:52.474516544Z"
        downloadBusy={false}
        reportDownloading={false}
        onDownloadReport={onDownloadReport}
        {...props}
      />
    );
    return view;
  }

  it("is collapsed by default and does not fetch until opened", () => {
    mount();
    expect(screen.getByText("REPORT")).toBeInTheDocument();
    expect(fetchSessionReport).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).not.toBeInTheDocument();
  });

  it("fetches on expand and shows compact KPIs and breakdowns", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: activeReport },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await waitFor(() => {
      expect(screen.getByText("AS OF SIM 00:00:12")).toBeInTheDocument();
    });
    expect(fetchSessionReport).toHaveBeenCalledTimes(1);
    expect(screen.getByText("SCORING (RULES v1)")).toBeInTheDocument();
    expect(screen.getByText("SCORE 100 / 100")).toBeInTheDocument();
    expect(screen.getByLabelText("Grade A")).toBeInTheDocument();
    expect(screen.getByText("TOTAL DEDUCTION 0")).toBeInTheDocument();
    expect(
      screen
        .getByTestId("session-scoring-deductions")
        .lastElementChild?.querySelector(".text-right")?.textContent
    ).toBe("0");
    expect(screen.getByText("DISTINCT 2")).toBeInTheDocument();
    expect(screen.getByText("TOTAL 3")).toBeInTheDocument();
    expect(screen.getByText("OK 2 / FAIL 1")).toBeInTheDocument();
    expect(screen.getAllByText("EPISODES 1")).toHaveLength(2);
    expect(screen.getByText("ALERT 4s (W 3 / R 1)")).toBeInTheDocument();
    expect(screen.getByText("SEP VIOL 0s")).toBeInTheDocument();
    expect(screen.getByText("ALERT 2s (LOW 1 / MSA 1)")).toBeInTheDocument();
    expect(screen.getByText("WEATHER ALERTS")).toBeInTheDocument();
    expect(screen.getByText("EPISODES 1 (IN 1 / PRED 0)")).toBeInTheDocument();
    expect(
      screen.getByText("ALERT 30s (IN 20s / PRED 10s)")
    ).toBeInTheDocument();
    expect(screen.getByText("PEAK HEAVY")).toBeInTheDocument();
    expect(screen.getByText("ANA123 – JAL456")).toBeInTheDocument();
    expect(screen.getAllByText("ACTIVE")).toHaveLength(2);
    expect(screen.getByText(/RED_CONFLICT/)).toBeInTheDocument();
    expect(screen.getByText("WEATHER AIRCRAFT")).toBeInTheDocument();
    expect(screen.getByText("JAL512")).toBeInTheDocument();
    expect(
      screen.getByText("EP 1 · IN 20s / PRED 10s / TOTAL 30s · HEAVY")
    ).toBeInTheDocument();
    expect(screen.queryByText("firstSimTimeSeconds")).not.toBeInTheDocument();
    expect(
      screen.getByText("/api/aircraft/control/{callsign}")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).toBeEnabled();
  });

  it("omits weather summary when weather is absent", async () => {
    const withoutWeather = { ...activeReport };
    delete withoutWeather.weather;
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: withoutWeather },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("AS OF SIM 00:00:12");
    expect(screen.queryByText("WEATHER ALERTS")).not.toBeInTheDocument();
    expect(screen.queryByText("WEATHER AIRCRAFT")).not.toBeInTheDocument();
    expect(screen.queryByText("PEAK")).not.toBeInTheDocument();
  });

  it("shows peak dash when weather peakIntensity is null", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        report: {
          ...activeReport,
          weather: {
            episodeCount: 0,
            insideEpisodeCount: 0,
            predictedOnlyEpisodeCount: 0,
            totalAlertSeconds: 0,
            insideSeconds: 0,
            predictedSeconds: 0,
            peakIntensity: null,
            aircraft: [],
          },
        },
      },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("WEATHER ALERTS");
    expect(screen.getByText("PEAK —")).toBeInTheDocument();
    expect(screen.queryByText("WEATHER AIRCRAFT")).not.toBeInTheDocument();
  });

  it("shows TRUNCATED notice when truncated is true", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        report: { ...activeReport, truncated: true },
      },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(
      await screen.findByText(
        "TRUNCATED — COUNTS AND DURATIONS ARE LOWER BOUNDS."
      )
    ).toBeInTheDocument();
  });

  it("shows NO SESSION when startedAtUtc is null after expand", async () => {
    const user = userEvent.setup();
    mount({ startedAtUtc: null });
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.getByText("Load a scenario to view the report.")
    ).toBeInTheDocument();
    expect(fetchSessionReport).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).toBeDisabled();
  });

  it("shows BACKEND UNREACHABLE on fetch failure", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("BACKEND UNREACHABLE")).toBeInTheDocument();
  });

  it("refetches when REFRESH REPORT is clicked", async () => {
    fetchSessionReport
      .mockResolvedValueOnce({
        kind: "ok",
        session: { kind: "active", report: activeReport },
      })
      .mockResolvedValueOnce({
        kind: "ok",
        session: {
          kind: "active",
          report: { ...activeReport, simTimeSeconds: 30 },
        },
      });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("AS OF SIM 00:00:12");
    await user.click(screen.getByRole("button", { name: /REFRESH REPORT/i }));
    await waitFor(() => {
      expect(screen.getByText("AS OF SIM 00:00:30")).toBeInTheDocument();
    });
    expect(fetchSessionReport).toHaveBeenCalledTimes(2);
  });

  it("refetches when startedAtUtc changes while expanded", async () => {
    fetchSessionReport
      .mockResolvedValueOnce({
        kind: "ok",
        session: { kind: "active", report: activeReport },
      })
      .mockResolvedValueOnce({
        kind: "ok",
        session: {
          kind: "active",
          report: {
            ...activeReport,
            startedAtUtc: "2026-12-07T01:00:00Z",
            simTimeSeconds: 1,
          },
        },
      });
    const user = userEvent.setup();
    const { rerender } = mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("AS OF SIM 00:00:12");
    rerender(
      <SessionReportSection
        startedAtUtc="2026-12-07T01:00:00Z"
        downloadBusy={false}
        reportDownloading={false}
        onDownloadReport={onDownloadReport}
      />
    );
    await waitFor(() => {
      expect(screen.getByText("AS OF SIM 00:00:01")).toBeInTheDocument();
    });
    expect(fetchSessionReport).toHaveBeenCalledTimes(2);
  });

  it("does not apply a superseded response after startedAtUtc changes", async () => {
    let resolveFirst: (value: unknown) => void = () => undefined;
    let resolveSecond: (value: unknown) => void = () => undefined;
    fetchSessionReport
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve;
          })
      );
    const user = userEvent.setup();
    const { rerender } = mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await waitFor(() => {
      expect(fetchSessionReport).toHaveBeenCalledTimes(1);
    });
    rerender(
      <SessionReportSection
        startedAtUtc="2026-12-07T01:00:00Z"
        downloadBusy={false}
        reportDownloading={false}
        onDownloadReport={onDownloadReport}
      />
    );
    await waitFor(() => {
      expect(fetchSessionReport).toHaveBeenCalledTimes(2);
    });
    await act(async () => {
      resolveSecond({
        kind: "ok",
        session: {
          kind: "active",
          report: {
            ...activeReport,
            startedAtUtc: "2026-12-07T01:00:00Z",
            simTimeSeconds: 99,
          },
        },
      });
      await Promise.resolve();
    });
    expect(await screen.findByText("AS OF SIM 00:01:39")).toBeInTheDocument();
    await act(async () => {
      resolveFirst({
        kind: "ok",
        session: {
          kind: "active",
          report: { ...activeReport, simTimeSeconds: 1 },
        },
      });
      await Promise.resolve();
    });
    expect(screen.getByText("AS OF SIM 00:01:39")).toBeInTheDocument();
    expect(screen.queryByText("AS OF SIM 00:00:01")).not.toBeInTheDocument();
  });

  it("aborts in-flight fetch on unmount", async () => {
    const signals: AbortSignal[] = [];
    fetchSessionReport.mockImplementation((_signal?: AbortSignal) => {
      if (_signal !== undefined) {
        signals.push(_signal);
      }
      return new Promise(() => undefined);
    });
    const user = userEvent.setup();
    const { unmount } = mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await waitFor(() => {
      expect(signals.length).toBe(1);
    });
    unmount();
    expect(signals[0]?.aborted).toBe(true);
  });

  it("disables download while downloadBusy and shows DOWNLOADING label", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: activeReport },
    });
    const user = userEvent.setup();
    const { rerender } = mount({ downloadBusy: true });
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("AS OF SIM 00:00:12");
    expect(
      screen.getByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    ).toBeDisabled();
    rerender(
      <SessionReportSection
        startedAtUtc="2026-12-06T10:21:52.474516544Z"
        downloadBusy={true}
        reportDownloading={true}
        onDownloadReport={onDownloadReport}
      />
    );
    expect(
      screen.getByRole("button", { name: /DOWNLOADING…/i })
    ).toBeDisabled();
  });

  it("keeps NO SESSION when an in-flight fetch aborts after the session ends", async () => {
    let resolveFetch: (value: unknown) => void = () => undefined;
    let capturedSignal: AbortSignal | undefined;
    fetchSessionReport.mockImplementation((signal?: AbortSignal) => {
      capturedSignal = signal;
      return new Promise((resolve) => {
        resolveFetch = resolve;
      });
    });
    const user = userEvent.setup();
    const { rerender } = mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await waitFor(() => {
      expect(fetchSessionReport).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByText("LOADING REPORT…")).toBeInTheDocument();

    rerender(
      <SessionReportSection
        startedAtUtc={null}
        downloadBusy={false}
        reportDownloading={false}
        onDownloadReport={onDownloadReport}
      />
    );
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
    expect(capturedSignal?.aborted).toBe(true);

    await act(async () => {
      resolveFetch({
        kind: "error",
        failure: { reason: "unreachable" },
      });
      await Promise.resolve();
    });

    expect(screen.getByText("NO SESSION")).toBeInTheDocument();
    expect(screen.queryByText("BACKEND UNREACHABLE")).not.toBeInTheDocument();
    expect(screen.queryByText(/AS OF SIM/)).not.toBeInTheDocument();
  });

  it("invokes onDownloadReport when the download button is clicked", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: activeReport },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await user.click(
      await screen.findByRole("button", { name: /DOWNLOAD REPORT \(JSON\)/i })
    );
    expect(onDownloadReport).toHaveBeenCalledTimes(1);
  });

  it("shows NO SESSION when the report payload has no startedAtUtc", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "no-session" },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
  });

  it("renders scoring summary for a non-zero score", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: scoredReport },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    await screen.findByText("SCORING (RULES v1)");
    expect(screen.getByText("SCORE 88 / 100")).toBeInTheDocument();
    expect(screen.getByLabelText("Grade B")).toBeInTheDocument();
    expect(screen.getByText("TOTAL DEDUCTION -12")).toBeInTheDocument();
    expect(
      screen.queryByText(SCORING_UPPER_BOUND_WARNING)
    ).not.toBeInTheDocument();
  });

  it.each([
    ["A", 100],
    ["B", 88],
    ["C", 75],
    ["D", 62],
    ["F", 0],
  ] as const)(
    "renders grade %s badge with expected contrast class",
    async (grade, score) => {
      fetchSessionReport.mockResolvedValue({
        kind: "ok",
        session: {
          kind: "active",
          report: {
            ...activeReport,
            scoring: {
              ...activeReport.scoring,
              score,
              grade,
              totalDeduction: 100 - score,
              deductions: emptyDeductions,
            },
          },
        },
      });
      const user = userEvent.setup();
      mount();
      await user.click(screen.getByRole("button", { name: /^REPORT/ }));
      const badge = await screen.findByLabelText(`Grade ${grade}`);
      expect(badge).toHaveTextContent(grade);
      expect(badge.className).toContain(GRADE_BADGE_CLASS[grade]);
      if (grade === "D") {
        expect(badge.className).not.toContain("bg-atc-danger/20");
      }
      if (grade === "F") {
        expect(screen.getByText("SCORE 0 / 100")).toBeInTheDocument();
        expect(badge.className).toContain("bg-atc-danger/20");
      }
    }
  );

  it("renders all five deduction rows in API order with basis and points", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: { kind: "active", report: scoredReport },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    const deductions = await screen.findByTestId("session-scoring-deductions");
    const labels = [
      "STCA WHITE",
      "STCA RED",
      "SEP VIOLATION",
      "MSAW (MSA)",
      "MSAW (LOW)",
    ];
    const children = Array.from(deductions.children) as HTMLElement[];
    expect(children).toHaveLength(6);
    const [whiteRow, redRow, sepRow, msaRow, lowRow, footer] = children;
    expect(whiteRow).toBeDefined();
    expect(redRow).toBeDefined();
    expect(sepRow).toBeDefined();
    expect(msaRow).toBeDefined();
    expect(lowRow).toBeDefined();
    expect(footer).toBeDefined();
    const rows = [whiteRow, redRow, sepRow, msaRow, lowRow] as HTMLElement[];
    expect(
      rows.map(
        (row) => row.querySelector(".flex.justify-between span")?.textContent
      )
    ).toEqual(labels);

    expect(whiteRow).toHaveTextContent("1 × -2");
    expect(whiteRow!.className).toBe(
      "space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
    );

    expect(redRow).toHaveTextContent("1 × -5");
    expect(redRow!.className).toBe(
      "space-y-0.5 border-b border-atc-border/40 pb-1 last:border-0 last:pb-0"
    );

    expect(sepRow).toHaveTextContent("5s × -1/s");

    expect(msaRow).toHaveTextContent("0 × -3");
    expect(msaRow!.className).toContain("opacity-60");

    expect(lowRow).toHaveTextContent("0 × -6");
    expect(lowRow!.className).toContain("opacity-60");

    const pointsCells = rows.map((row) => {
      const right = row.querySelector(".flex.justify-between .text-right");
      expect(right).toBeTruthy();
      return right!.textContent;
    });
    expect(pointsCells).toEqual(["-2", "-5", "-5", "0", "0"]);

    expect(footer).toHaveTextContent("TOTAL");
    expect(footer!.querySelector(".text-right")).toHaveTextContent("-12");
    expect(footer!.querySelector(".text-right")!.textContent).toBe("-12");
  });

  it("shows scoring upper-bound warning when scoring.truncated is true", async () => {
    fetchSessionReport.mockResolvedValue({
      kind: "ok",
      session: {
        kind: "active",
        report: {
          ...scoredReport,
          truncated: true,
          scoring: { ...scoredReport.scoring, truncated: true },
        },
      },
    });
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(
      await screen.findByText(SCORING_UPPER_BOUND_WARNING)
    ).toBeInTheDocument();
  });

  it("omits scoring blocks while loading", async () => {
    fetchSessionReport.mockImplementation(() => new Promise(() => undefined));
    const user = userEvent.setup();
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("LOADING REPORT…")).toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-summary")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-deductions")
    ).not.toBeInTheDocument();
  });

  it("omits scoring blocks in no-session and unavailable states", async () => {
    const user = userEvent.setup();
    mount({ startedAtUtc: null });
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("NO SESSION")).toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-summary")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-deductions")
    ).not.toBeInTheDocument();

    view?.unmount();
    fetchSessionReport.mockResolvedValue({
      kind: "error",
      failure: { reason: "unreachable" },
    });
    mount();
    await user.click(screen.getByRole("button", { name: /^REPORT/ }));
    expect(await screen.findByText("BACKEND UNREACHABLE")).toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-summary")
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("session-scoring-deductions")
    ).not.toBeInTheDocument();
  });
});
