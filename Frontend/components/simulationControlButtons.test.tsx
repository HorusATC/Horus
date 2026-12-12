import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import SimulationControlButtons from "./simulationControlButtons";

describe("SimulationControlButtons", () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({ speedMultiplier: 1, tickIntervalWallMs: 1000 }),
    }) as unknown as typeof fetch;
  });

  it("renders START and PAUSE only (no RESET)", async () => {
    render(<SimulationControlButtons />);
    expect(
      screen.getByRole("button", { name: "START SIMULATION" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PAUSE" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "RESET" })).toBeNull();
    expect(document.getElementById("resetButton")).toBeNull();
    await waitFor(() => {
      expect(screen.getByText("1×")).toBeInTheDocument();
    });
  });
});
