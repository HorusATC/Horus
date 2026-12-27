import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import AutoSpawnPanel from "./autoSpawnPanel";
import * as autoSpawnApi from "@/utility/api/autoSpawn";
import { AUTO_SPAWN_POLL_INTERVAL_MS } from "@/utility/api/autoSpawn";
import { templatesForAutoSpawnSet } from "@/utility/scenario/autoSpawnTemplates";

jest.mock("@/utility/api/autoSpawn", () => {
  const actual = jest.requireActual<typeof autoSpawnApi>(
    "@/utility/api/autoSpawn"
  );
  return {
    ...actual,
    fetchAutoSpawnStatus: jest.fn(),
    startAutoSpawn: jest.fn(),
    stopAutoSpawn: jest.fn(),
  };
});

const fetchAutoSpawnStatus = autoSpawnApi.fetchAutoSpawnStatus as jest.Mock;
const startAutoSpawn = autoSpawnApi.startAutoSpawn as jest.Mock;
const stopAutoSpawn = autoSpawnApi.stopAutoSpawn as jest.Mock;

const offStatus = {
  enabled: false,
  simTimeSeconds: 0,
  skippedCount: 0,
  spawnedCount: 0,
  templateCount: 0,
  intervalSeconds: null,
  maxAircraft: null,
  nextSpawnSimTimeSeconds: null,
  seed: null,
};

const onStatus = {
  enabled: true,
  simTimeSeconds: 30,
  skippedCount: 1,
  spawnedCount: 2,
  templateCount: 5,
  intervalSeconds: 60,
  maxAircraft: 10,
  nextSpawnSimTimeSeconds: 90,
  seed: null,
};

describe("AutoSpawnPanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    jest.useRealTimers();
    fetchAutoSpawnStatus.mockReset();
    startAutoSpawn.mockReset();
    stopAutoSpawn.mockReset();
    fetchAutoSpawnStatus.mockResolvedValue({ ok: true, data: offStatus });
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
  });

  function mountPanel() {
    view = render(<AutoSpawnPanel />);
    return view;
  }

  it("shows OFF by default", async () => {
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "OFF"
    );
    expect(screen.getByTestId("auto-spawn-panel")).toBeTruthy();
    expect(screen.getByTestId("auto-spawn-start-button")).toHaveTextContent(
      "START AUTO SPAWN"
    );
    expect(screen.getByTestId("auto-spawn-stop-button")).toBeDisabled();
  });

  it("posts the chosen select values on start", async () => {
    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(screen.getByTestId("auto-spawn-interval-select"), {
      target: { value: "30" },
    });
    fireEvent.change(screen.getByTestId("auto-spawn-max-aircraft-select"), {
      target: { value: "20" },
    });
    fireEvent.change(screen.getByTestId("auto-spawn-template-set-select"), {
      target: { value: "rjtt-vamos-departures" },
    });
    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));

    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 30,
      maxAircraft: 20,
      templates: templatesForAutoSpawnSet("rjtt-vamos-departures"),
    });
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    expect(screen.getByTestId("auto-spawn-start-button")).toHaveTextContent(
      "RESTART / APPLY"
    );
  });

  it("shows the counts and countdown when ON", async () => {
    fetchAutoSpawnStatus.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    expect(screen.getByTestId("auto-spawn-interval")).toHaveTextContent("60 s");
    expect(screen.getByTestId("auto-spawn-cap")).toHaveTextContent("10");
    expect(screen.getByTestId("auto-spawn-template-count")).toHaveTextContent(
      "5"
    );
    expect(screen.getByTestId("auto-spawn-spawned-count")).toHaveTextContent(
      "2"
    );
    expect(screen.getByTestId("auto-spawn-skipped-count")).toHaveTextContent(
      "1"
    );
    expect(screen.getByTestId("auto-spawn-next-countdown")).toHaveTextContent(
      "T-01:00"
    );
    expect(screen.getByTestId("auto-spawn-sim-time")).toHaveTextContent(
      "SIM T+00:30"
    );
  });

  it("stop works and applies the response status", async () => {
    fetchAutoSpawnStatus.mockResolvedValue({ ok: true, data: onStatus });
    stopAutoSpawn.mockResolvedValue({ ok: true, data: offStatus });
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    fireEvent.click(screen.getByTestId("auto-spawn-stop-button"));
    await waitFor(() => {
      expect(stopAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "OFF"
    );
  });

  it("shows start errors while keeping controls usable", async () => {
    startAutoSpawn.mockResolvedValue({
      ok: false,
      kind: "http-error",
      status: 400,
      message: "templates must not be empty",
    });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");
    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    expect(
      await screen.findByTestId("auto-spawn-action-error")
    ).toHaveTextContent("templates must not be empty");
    expect(screen.getByTestId("auto-spawn-action-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(screen.getByTestId("auto-spawn-start-button")).not.toBeDisabled();
    expect(screen.getByTestId("auto-spawn-interval-select")).toBeTruthy();
  });

  it("shows stop errors while keeping controls usable", async () => {
    fetchAutoSpawnStatus.mockResolvedValue({ ok: true, data: onStatus });
    stopAutoSpawn.mockResolvedValue({
      ok: false,
      kind: "http-error",
      status: 404,
      message: "HTTP 404",
    });
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    fireEvent.click(screen.getByTestId("auto-spawn-stop-button"));
    expect(
      await screen.findByTestId("auto-spawn-action-error")
    ).toHaveTextContent("HTTP 404");
    expect(screen.getByTestId("auto-spawn-action-error")).toHaveAttribute(
      "role",
      "alert"
    );
    expect(screen.getByTestId("auto-spawn-stop-button")).not.toBeDisabled();
  });

  it("shows the poll-failure message and keeps controls", async () => {
    fetchAutoSpawnStatus.mockResolvedValue({
      ok: false,
      kind: "network",
      message: "Request failed",
    });
    mountPanel();
    expect(
      await screen.findByTestId("auto-spawn-poll-error")
    ).toHaveTextContent("AUTO SPAWN STATUS UNAVAILABLE");
    expect(screen.getByTestId("auto-spawn-poll-error")).toHaveTextContent(
      "Request failed"
    );
    expect(screen.getByTestId("auto-spawn-interval-select")).toBeTruthy();
    expect(screen.getByTestId("auto-spawn-start-button")).toBeTruthy();
  });

  it("a stale poll does not overwrite newer status", async () => {
    jest.useFakeTimers();
    let resolveFirst: ((value: unknown) => void) | null = null;
    fetchAutoSpawnStatus
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockResolvedValue({ ok: true, data: onStatus });

    mountPanel();
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchAutoSpawnStatus).toHaveBeenCalledTimes(1);

    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    await waitFor(() => {
      expect(screen.getByTestId("auto-spawn-status")).toHaveTextContent("ON");
    });

    await act(async () => {
      resolveFirst?.({ ok: true, data: offStatus });
      await Promise.resolve();
    });

    expect(screen.getByTestId("auto-spawn-status")).toHaveTextContent("ON");
  });

  it("polling stops on unmount", async () => {
    jest.useFakeTimers();
    let resolveFirst: ((value: unknown) => void) | null = null;
    fetchAutoSpawnStatus.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    );

    const mounted = mountPanel();
    await act(async () => {
      await Promise.resolve();
    });
    expect(fetchAutoSpawnStatus).toHaveBeenCalledTimes(1);

    mounted.unmount();
    view = null;

    await act(async () => {
      resolveFirst?.({ ok: true, data: onStatus });
      await Promise.resolve();
    });

    await act(async () => {
      await jest.advanceTimersByTimeAsync(AUTO_SPAWN_POLL_INTERVAL_MS * 3);
    });
    expect(fetchAutoSpawnStatus).toHaveBeenCalledTimes(1);
  });

  it("defaults to NORMAL with interval 60 and cap 10", async () => {
    mountPanel();
    await screen.findByTestId("auto-spawn-status");
    expect(screen.getByTestId("auto-spawn-difficulty-select")).toHaveValue(
      "NORMAL"
    );
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("60");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "10"
    );
  });

  it("HARD sets 30/20 and START posts STAR templates", async () => {
    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "HARD" },
    });
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("30");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "20"
    );
    expect(startAutoSpawn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 30,
      maxAircraft: 20,
      templates: templatesForAutoSpawnSet("rjtt-star-arrivals"),
    });
  });

  it("manual interval or cap change selects CUSTOM", async () => {
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "HARD" },
    });
    fireEvent.change(screen.getByTestId("auto-spawn-interval-select"), {
      target: { value: "15" },
    });
    expect(screen.getByTestId("auto-spawn-difficulty-select")).toHaveValue(
      "CUSTOM"
    );
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("15");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "20"
    );

    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "EASY" },
    });
    fireEvent.change(screen.getByTestId("auto-spawn-max-aircraft-select"), {
      target: { value: "15" },
    });
    expect(screen.getByTestId("auto-spawn-difficulty-select")).toHaveValue(
      "CUSTOM"
    );
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("120");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "15"
    );
  });

  it("CUSTOM difficulty keeps the current interval and cap", async () => {
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "HARD" },
    });
    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "CUSTOM" },
    });
    expect(screen.getByTestId("auto-spawn-difficulty-select")).toHaveValue(
      "CUSTOM"
    );
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("30");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "20"
    );
    expect(startAutoSpawn).not.toHaveBeenCalled();
  });

  it("EASY START posts 120/5 with STAR templates", async () => {
    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(screen.getByTestId("auto-spawn-difficulty-select"), {
      target: { value: "EASY" },
    });
    expect(screen.getByTestId("auto-spawn-interval-select")).toHaveValue("120");
    expect(screen.getByTestId("auto-spawn-max-aircraft-select")).toHaveValue(
      "5"
    );

    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 120,
      maxAircraft: 5,
      templates: templatesForAutoSpawnSet("rjtt-star-arrivals"),
    });
  });

  it("omits templateWeights from start when every weight is the default 1", async () => {
    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");
    expect(
      screen.getByTestId("auto-spawn-template-weight-select-0")
    ).toHaveValue("1");

    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: templatesForAutoSpawnSet("rjtt-star-arrivals"),
    });
  });

  it("posts aligned templateWeights when any weight differs from 1", async () => {
    startAutoSpawn.mockResolvedValue({
      ok: true,
      data: { ...onStatus, templateWeights: [3, 1, 1, 1, 1] },
    });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(
      screen.getByTestId("auto-spawn-template-weight-select-0"),
      {
        target: { value: "3" },
      }
    );
    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));

    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: templatesForAutoSpawnSet("rjtt-star-arrivals"),
      templateWeights: [3, 1, 1, 1, 1],
    });
  });

  it("keeps weights for still-selected templates when the set changes", async () => {
    startAutoSpawn.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    await screen.findByTestId("auto-spawn-status");

    fireEvent.change(
      screen.getByTestId("auto-spawn-template-weight-select-0"),
      {
        target: { value: "4" },
      }
    );
    fireEvent.change(
      screen.getByTestId("auto-spawn-template-weight-select-1"),
      {
        target: { value: "7" },
      }
    );
    fireEvent.change(screen.getByTestId("auto-spawn-template-set-select"), {
      target: { value: "rjtt-star-arrivals-and-vamos-departures" },
    });

    expect(
      screen.getByTestId("auto-spawn-template-weight-select-0")
    ).toHaveValue("4");
    expect(
      screen.getByTestId("auto-spawn-template-weight-select-1")
    ).toHaveValue("7");
    expect(
      screen.getByTestId("auto-spawn-template-weight-select-5")
    ).toHaveValue("1");

    fireEvent.click(screen.getByTestId("auto-spawn-start-button"));
    await waitFor(() => {
      expect(startAutoSpawn).toHaveBeenCalledTimes(1);
    });
    expect(startAutoSpawn).toHaveBeenCalledWith({
      intervalSeconds: 60,
      maxAircraft: 10,
      templates: templatesForAutoSpawnSet(
        "rjtt-star-arrivals-and-vamos-departures"
      ),
      templateWeights: [4, 7, 1, 1, 1, 1],
    });
  });

  it("shows MIX in status when templateWeights are present and hides it when absent", async () => {
    fetchAutoSpawnStatus.mockResolvedValue({
      ok: true,
      data: { ...onStatus, templateWeights: [3, 1] },
    });
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    expect(screen.getByTestId("auto-spawn-template-weights")).toHaveTextContent(
      "A×3 B×1"
    );

    view?.unmount();
    view = null;
    fetchAutoSpawnStatus.mockResolvedValue({ ok: true, data: onStatus });
    mountPanel();
    expect(await screen.findByTestId("auto-spawn-status")).toHaveTextContent(
      "ON"
    );
    expect(screen.queryByTestId("auto-spawn-template-weights")).toBeNull();
  });
});
