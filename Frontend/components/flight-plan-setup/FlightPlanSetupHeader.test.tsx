import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { FlightPlanSetupHeader } from "./FlightPlanSetupHeader";

describe("FlightPlanSetupHeader", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders ja by default and en after clicking EN", async () => {
    const user = userEvent.setup();
    renderWithLocale(<FlightPlanSetupHeader count={28} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "フライトを計画" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("この計画には 28 機あります。")
    ).toBeInTheDocument();
    expect(screen.getByText("Horus")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Plan the flight" })
    ).toBeInTheDocument();
    expect(screen.getByText("28 aircraft on this plan.")).toBeInTheDocument();
    expect(screen.getByText("Horus")).toBeInTheDocument();
  });

  it("shows the empty hint instead of a count when there are no aircraft", async () => {
    const user = userEvent.setup();
    renderWithLocale(<FlightPlanSetupHeader count={0} />);
    expect(screen.getByText(/空港を 2 つ選ぶだけ/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "EN" }));
    expect(
      screen.getByText(/Name the flight and pick two airports/)
    ).toBeInTheDocument();
  });
});
