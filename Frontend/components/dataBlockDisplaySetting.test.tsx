import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DataBlockDisplaySetting from "@/components/dataBlockDisplaySetting";
import { DataBlockDisplaySettingProvider } from "@/context/dataBlockDisplaySettingContext";

async function expandPanel(
  user: ReturnType<typeof userEvent.setup>
): Promise<void> {
  await user.click(screen.getByRole("button", { name: /DATA BLOCK/ }));
}

function mount(variant: "controller" | "operator" = "controller") {
  return render(
    <DataBlockDisplaySettingProvider>
      <DataBlockDisplaySetting variant={variant} />
    </DataBlockDisplaySettingProvider>
  );
}

function expectSummaryMatching(re: RegExp): void {
  expect(screen.getByText(re)).toBeInTheDocument();
}

describe("DataBlockDisplaySetting ETA timezone", () => {
  it("defaults to UTC in the radiogroup and collapsed summary", () => {
    mount("controller");
    expectSummaryMatching(/TYPE, ETA \(UTC\), ATC MEMO/);
  });

  it("switches to JST and updates the collapsed summary", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);

    const group = screen.getByRole("radiogroup", { name: "ETA TIME ZONE" });
    const jst = within(group).getByRole("radio", { name: "JST" });
    await user.click(jst);

    expect(jst).toHaveAttribute("aria-checked", "true");
    expect(within(group).getByRole("radio", { name: "UTC" })).toHaveAttribute(
      "aria-checked",
      "false"
    );
    expectSummaryMatching(/ETA \(JST\)/);
    expect(screen.queryByText(/ETA \(UTC\)/)).not.toBeInTheDocument();
  });

  it("disables the timezone radios when ETA is unchecked", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);

    const etaCheckbox = screen.getByRole("checkbox", { name: "ETA" });
    await user.click(etaCheckbox);

    const group = screen.getByRole("radiogroup", { name: "ETA TIME ZONE" });
    expect(within(group).getByRole("radio", { name: "UTC" })).toBeDisabled();
    expect(within(group).getByRole("radio", { name: "JST" })).toBeDisabled();
    expect(screen.queryByText(/ETA \(/)).not.toBeInTheDocument();
  });

  it("exposes the timezone radiogroup on the operator variant", async () => {
    const user = userEvent.setup();
    mount("operator");
    expectSummaryMatching(/ETA \(UTC\)/);
    await expandPanel(user);

    const group = screen.getByRole("radiogroup", { name: "ETA TIME ZONE" });
    expect(within(group).getByRole("radio", { name: "UTC" })).toBeEnabled();
    expect(within(group).getByRole("radio", { name: "JST" })).toBeEnabled();
    expect(screen.queryByText("ATC CLEARANCE MEMO")).not.toBeInTheDocument();
  });

  it("keeps the clearance memo checkbox on the controller variant", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);
    expect(screen.getByText("ATC CLEARANCE MEMO")).toBeInTheDocument();
  });

  it("drops TYPE from the summary when aircraft type is unchecked", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "TYPE" }));
    expect(screen.queryByText(/TYPE,/)).not.toBeInTheDocument();
    expectSummaryMatching(/ETA \(UTC\), ATC MEMO/);
  });

  it("adds SQUAWK to the summary when squawk is checked", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "SQUAWK" }));
    expectSummaryMatching(/TYPE, ETA \(UTC\), ATC MEMO, SQUAWK/);
  });

  it("shows NONE when every data-block option is off", async () => {
    const user = userEvent.setup();
    mount("controller");
    await expandPanel(user);
    await user.click(screen.getByRole("checkbox", { name: "TYPE" }));
    await user.click(screen.getByRole("checkbox", { name: "ETA" }));
    await user.click(
      screen.getByRole("checkbox", { name: "ATC CLEARANCE MEMO" })
    );
    expectSummaryMatching(/^NONE$/);
  });
});
