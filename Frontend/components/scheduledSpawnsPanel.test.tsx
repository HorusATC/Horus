import React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import ScheduledSpawnsPanel from "./scheduledSpawnsPanel";
import * as scheduledSpawnsApi from "@/utility/api/scheduledSpawns";
import { SCHEDULED_SPAWNS_POLL_INTERVAL_MS } from "@/utility/api/scheduledSpawns";

jest.mock("@/utility/api/scheduledSpawns", () => {
  const actual = jest.requireActual<typeof scheduledSpawnsApi>(
    "@/utility/api/scheduledSpawns"
  );
  return {
    ...actual,
    fetchScheduledSpawns: jest.fn(),
  };
});

const fetchScheduledSpawns =
  scheduledSpawnsApi.fetchScheduledSpawns as jest.Mock;

const twoScheduled = {
  simTimeSeconds: 0,
  scheduledCount: 2,
  scheduled: [
    {
      callsign: "ANA101",
      spawnTime: 60,
      remainingSeconds: 60,
      procedureId: "OSHIMA1A",
      aircraftType: "B787",
      origin: "RJBB",
      destination: "RJTT",
    },
    {
      callsign: "JAL201",
      spawnTime: 120,
      remainingSeconds: 120,
      procedureId: null,
      aircraftType: "B777",
      origin: "RJAA",
      destination: "RJBB",
    },
  ],
};

describe("ScheduledSpawnsPanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    jest.useRealTimers();
    fetchScheduledSpawns.mockReset();
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
  });

  function mountPanel() {
    view = render(<ScheduledSpawnsPanel />);
    return view;
  }

  it("renders nothing before the first response", () => {
    fetchScheduledSpawns.mockReturnValue(new Promise(() => undefined));
    mountPanel();
    expect(screen.queryByTestId("scheduled-spawns-panel")).toBeNull();
    expect(screen.queryByTestId("scheduled-spawns-panel-error")).toBeNull();
  });

  it("renders nothing when scheduledCount is 0", async () => {
    fetchScheduledSpawns.mockResolvedValue({
      ok: true,
      data: { simTimeSeconds: 0, scheduledCount: 0, scheduled: [] },
    });
    mountPanel();
    await waitFor(() => {
      expect(fetchScheduledSpawns).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("scheduled-spawns-panel")).toBeNull();
    expect(screen.queryByTestId("scheduled-spawns-panel-error")).toBeNull();
  });

  it("renders countdown rows in backend order", async () => {
    fetchScheduledSpawns.mockResolvedValue({
      ok: true,
      data: twoScheduled,
    });
    mountPanel();
    expect(await screen.findByTestId("scheduled-spawns-panel")).toBeTruthy();
    expect(screen.getByText("SCHEDULED SPAWNS (2)")).toBeTruthy();
    expect(screen.getByTestId("scheduled-spawns-sim-time").textContent).toBe(
      "SIM T+00:00"
    );
    const rows = screen.getAllByTestId(/scheduled-spawn-row-/);
    expect(rows).toHaveLength(2);
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "scheduled-spawn-row-ANA101",
      "scheduled-spawn-row-JAL201",
    ]);
    const first = rows[0]!;
    const second = rows[1]!;
    expect(first.textContent).toContain("ANA101");
    expect(first.textContent).toContain("T-01:00");
    expect(first.textContent).toContain("@T+01:00");
    expect(first.textContent).toContain("B787");
    expect(first.textContent).toContain("RJBB→RJTT");
    expect(first.textContent).toContain("OSHIMA1A");
    expect(second.textContent).toContain("JAL201");
    expect(second.textContent).toContain("T-02:00");
  });

  it("polls and updates countdown values", async () => {
    jest.useFakeTimers();
    fetchScheduledSpawns
      .mockResolvedValueOnce({ ok: true, data: twoScheduled })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          ...twoScheduled,
          simTimeSeconds: 10,
          scheduled: [
            { ...twoScheduled.scheduled[0], remainingSeconds: 50 },
            { ...twoScheduled.scheduled[1], remainingSeconds: 110 },
          ],
        },
      })
      .mockReturnValue(new Promise(() => undefined));

    mountPanel();
    expect(await screen.findByText("T-01:00")).toBeTruthy();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(SCHEDULED_SPAWNS_POLL_INTERVAL_MS);
    });

    await waitFor(() => {
      expect(screen.getByTestId("scheduled-spawns-sim-time").textContent).toBe(
        "SIM T+00:10"
      );
    });
    expect(screen.getByText("T-00:50")).toBeTruthy();
    expect(fetchScheduledSpawns.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("shows a compact error note on fetch failure", async () => {
    fetchScheduledSpawns.mockResolvedValue({
      ok: false,
      kind: "network",
      message: "Network error",
    });
    mountPanel();
    expect(
      await screen.findByTestId("scheduled-spawns-panel-error")
    ).toBeTruthy();
    expect(screen.getByText("SCHEDULED SPAWNS UNAVAILABLE")).toBeTruthy();
    expect(screen.getByText("Network error")).toBeTruthy();
    expect(screen.queryByTestId("scheduled-spawns-panel")).toBeNull();
  });

  it("cleans up polling and ignores stale responses after unmount", async () => {
    jest.useFakeTimers();
    let resolveFirst: ((value: unknown) => void) | null = null;
    fetchScheduledSpawns.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    );

    const mounted = mountPanel();
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchScheduledSpawns).toHaveBeenCalledTimes(1);

    mounted.unmount();
    view = null;

    await act(async () => {
      resolveFirst?.({ ok: true, data: twoScheduled });
      await Promise.resolve();
    });

    expect(screen.queryByTestId("scheduled-spawns-panel")).toBeNull();

    await act(async () => {
      await jest.advanceTimersByTimeAsync(
        SCHEDULED_SPAWNS_POLL_INTERVAL_MS * 3
      );
    });
    expect(fetchScheduledSpawns).toHaveBeenCalledTimes(1);
  });
});
