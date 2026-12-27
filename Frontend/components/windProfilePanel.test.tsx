import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import WindProfilePanel from "./windProfilePanel";
import * as windProfileApi from "@/utility/api/scenarioWindProfile";
import { MAX_WIND_PROFILE_LEVELS } from "@/utility/weather/windProfileDraft";
import { resetWeatherRowIdCounterForTests } from "@/utility/weather/windProfileMutation";
import { GLOBAL_CONSTANTS } from "@/utility/globals/constants";

jest.mock("@/utility/api/scenarioWindProfile", () => {
  const actual = jest.requireActual<typeof windProfileApi>(
    "@/utility/api/scenarioWindProfile"
  );
  return {
    ...actual,
    fetchWindProfile: jest.fn(),
    updateWindProfile: jest.fn(),
  };
});

const fetchWindProfile = windProfileApi.fetchWindProfile as jest.Mock;
const updateWindProfile = windProfileApi.updateWindProfile as jest.Mock;

const emptyProfile = { levels: [] };

const oneLevel = {
  altitudeFt: 3000,
  directionDeg: 270,
  speedKt: 10,
};

const oneLevelProfile = { levels: [oneLevel] };

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("WindProfilePanel", () => {
  let view: ReturnType<typeof render> | null = null;

  beforeEach(() => {
    jest.useFakeTimers();
    resetWeatherRowIdCounterForTests();
    fetchWindProfile.mockReset();
    updateWindProfile.mockReset();
    fetchWindProfile.mockResolvedValue({ ok: true, data: emptyProfile });
    view = null;
  });

  afterEach(() => {
    view?.unmount();
    view = null;
    jest.useRealTimers();
  });

  function mountPanel() {
    view = render(<WindProfilePanel />);
    return view;
  }

  it("loads levels on mount", async () => {
    fetchWindProfile.mockResolvedValue({ ok: true, data: oneLevelProfile });
    mountPanel();
    await settle();
    expect(screen.getByTestId("wind-profile-list")).toBeTruthy();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "#1 3000ft 270° 10kt"
    );
    expect(screen.getByText("WIND PROFILE (1)")).toBeTruthy();
  });

  it("adds a level locally and sorts by altitude on commit", async () => {
    fetchWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [{ altitudeFt: 10000, directionDeg: 240, speedKt: 40 }],
      },
    });
    mountPanel();
    await settle();
    fireEvent.change(screen.getByTestId("wind-profile-altitude-input"), {
      target: { value: "3000" },
    });
    fireEvent.change(screen.getByTestId("wind-profile-direction-input"), {
      target: { value: "270" },
    });
    fireEvent.change(screen.getByTestId("wind-profile-speed-input"), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-add"));
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "3000ft"
    );
    expect(screen.getByTestId("wind-profile-row-label-1")).toHaveTextContent(
      "10000ft"
    );
    expect(updateWindProfile).not.toHaveBeenCalled();
  });

  it("shows validation errors for invalid add draft", async () => {
    mountPanel();
    await settle();
    fireEvent.change(screen.getByTestId("wind-profile-direction-input"), {
      target: { value: "0" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-add"));
    expect(screen.getByTestId("wind-profile-draft-error")).toHaveTextContent(
      "Direction must be a whole number from 1 to 360"
    );
  });

  it("edits a level locally without PUT until APPLY", async () => {
    fetchWindProfile.mockResolvedValue({ ok: true, data: oneLevelProfile });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-edit-save-button"));
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "25kt"
    );
    expect(updateWindProfile).not.toHaveBeenCalled();
  });

  it("removes a level locally", async () => {
    fetchWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [
          oneLevel,
          { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
        ],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-remove-0"));
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "10000ft"
    );
    expect(updateWindProfile).not.toHaveBeenCalled();
  });

  it("APPLY re-reads then PUTs sorted levels on success", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile });
    updateWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 25 }],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-edit-save-button"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("wind-profile-apply"));
      await settle();
    });
    expect(fetchWindProfile).toHaveBeenCalledTimes(2);
    expect(updateWindProfile).toHaveBeenCalledWith([
      { altitudeFt: 3000, directionDeg: 270, speedKt: 25 },
    ]);
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "25kt"
    );
  });

  it("APPLY shows error and sends nothing when re-read fails", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({
        ok: false,
        kind: "http-error",
        message: "HTTP 503",
      });
    mountPanel();
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("wind-profile-apply"));
      await settle();
    });
    expect(updateWindProfile).not.toHaveBeenCalled();
    expect(screen.getByTestId("wind-profile-action-error")).toHaveTextContent(
      "HTTP 503"
    );
  });

  it("does not apply poll updates while the inline editor is open", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 99 }],
        },
      });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "12" },
    });
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "10kt"
    );
    expect(screen.getByTestId("wind-profile-edit-speed-input")).toHaveValue(
      "12"
    );
  });

  it("applies poll updates when not editing", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({
        ok: true,
        data: {
          levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 99 }],
        },
      });
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "99kt"
    );
  });

  it("keeps the inline editor on the edited row when an earlier row is removed", async () => {
    fetchWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [
          { altitudeFt: 3000, directionDeg: 270, speedKt: 10 },
          { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
        ],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-1"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "55" },
    });
    expect(screen.getByTestId("wind-profile-edit-form-1")).toBeTruthy();
    fireEvent.click(screen.getByTestId("wind-profile-remove-0"));
    expect(screen.getByTestId("wind-profile-edit-form-0")).toBeTruthy();
    expect(screen.queryByTestId("wind-profile-edit-form-1")).toBeNull();
    expect(screen.getByTestId("wind-profile-edit-speed-input")).toHaveValue(
      "55"
    );
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "10000ft"
    );
  });

  it("keeps a staged ADD across a poll tick before APPLY", async () => {
    fetchWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [{ altitudeFt: 10000, directionDeg: 240, speedKt: 40 }],
      },
    });
    mountPanel();
    await settle();
    fireEvent.change(screen.getByTestId("wind-profile-altitude-input"), {
      target: { value: "3000" },
    });
    fireEvent.change(screen.getByTestId("wind-profile-direction-input"), {
      target: { value: "270" },
    });
    fireEvent.change(screen.getByTestId("wind-profile-speed-input"), {
      target: { value: "15" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-add"));
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByText("WIND PROFILE (2)")).toBeTruthy();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "3000ft"
    );
    expect(screen.getByTestId("wind-profile-row-label-1")).toHaveTextContent(
      "10000ft"
    );
  });

  it("keeps a staged REMOVE across a poll tick before APPLY", async () => {
    fetchWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [
          oneLevel,
          { altitudeFt: 10000, directionDeg: 240, speedKt: 40 },
        ],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-remove-0"));
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByText("WIND PROFILE (1)")).toBeTruthy();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "10000ft"
    );
    expect(screen.queryByTestId("wind-profile-row-label-1")).toBeNull();
  });

  it("keeps a staged SAVE across a poll tick before APPLY", async () => {
    fetchWindProfile.mockResolvedValue({ ok: true, data: oneLevelProfile });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-edit-save-button"));
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "25kt"
    );
  });

  it("resumes poll updates after a successful APPLY", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValue({
        ok: true,
        data: {
          levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 99 }],
        },
      });
    updateWindProfile.mockResolvedValue({
      ok: true,
      data: {
        levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 25 }],
      },
    });
    mountPanel();
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    fireEvent.change(screen.getByTestId("wind-profile-edit-speed-input"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByTestId("wind-profile-edit-save-button"));
    await act(async () => {
      fireEvent.click(screen.getByTestId("wind-profile-apply"));
      await settle();
    });
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "25kt"
    );
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "99kt"
    );
  });

  it("ignores a poll that resolves after EDIT opens", async () => {
    let resolvePoll: ((value: unknown) => void) | undefined;
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePoll = resolve;
          })
      );
    mountPanel();
    await settle();
    act(() => {
      jest.advanceTimersByTime(GLOBAL_CONSTANTS.LOCATION_UPDATE_INTERVAL);
    });
    await settle();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    resolvePoll?.({
      ok: true,
      data: {
        levels: [{ altitudeFt: 3000, directionDeg: 270, speedKt: 99 }],
      },
    });
    await settle();
    expect(screen.getByTestId("wind-profile-row-label-0")).toHaveTextContent(
      "10kt"
    );
    expect(screen.getByTestId("wind-profile-edit-form-0")).toBeTruthy();
    expect(screen.getByTestId("wind-profile-edit-speed-input")).toHaveValue(
      "10"
    );
  });

  it("disables APPLY while the inline editor is open", async () => {
    fetchWindProfile.mockResolvedValue({ ok: true, data: oneLevelProfile });
    mountPanel();
    await settle();
    expect(screen.getByTestId("wind-profile-apply")).not.toBeDisabled();
    fireEvent.click(screen.getByTestId("wind-profile-edit-0"));
    expect(screen.getByTestId("wind-profile-apply")).toBeDisabled();
    fireEvent.click(screen.getByTestId("wind-profile-edit-cancel-button"));
    expect(screen.getByTestId("wind-profile-apply")).not.toBeDisabled();
  });

  it("APPLY with an empty list sends PUT levels empty", async () => {
    fetchWindProfile.mockResolvedValue({ ok: true, data: emptyProfile });
    updateWindProfile.mockResolvedValue({ ok: true, data: emptyProfile });
    mountPanel();
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("wind-profile-apply"));
      await settle();
    });
    expect(updateWindProfile).toHaveBeenCalledWith([]);
  });

  it("renders wind-profile-action-error when PUT fails", async () => {
    fetchWindProfile
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile })
      .mockResolvedValueOnce({ ok: true, data: oneLevelProfile });
    updateWindProfile.mockResolvedValue({
      ok: false,
      kind: "http-error",
      message: "HTTP 400",
    });
    mountPanel();
    await settle();
    await act(async () => {
      fireEvent.click(screen.getByTestId("wind-profile-apply"));
      await settle();
    });
    expect(screen.getByTestId("wind-profile-action-error")).toHaveTextContent(
      "HTTP 400"
    );
  });

  it("disables add at the level cap", async () => {
    const levels = Array.from(
      { length: MAX_WIND_PROFILE_LEVELS },
      (_, index) => ({
        altitudeFt: (index + 1) * 1000,
        directionDeg: 270,
        speedKt: 10,
      })
    );
    fetchWindProfile.mockResolvedValue({ ok: true, data: { levels } });
    mountPanel();
    await settle();
    expect(screen.getByTestId("wind-profile-add")).toBeDisabled();
    expect(screen.getByTestId("wind-profile-cap-notice")).toBeTruthy();
  });
});
