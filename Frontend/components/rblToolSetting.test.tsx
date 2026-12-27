import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RblToolSetting from "@/components/rblToolSetting";
import {
  RblToolProvider,
  useRblTool,
} from "@/context/rblToolContext";

function SeedPendingStart() {
  const { beginOrCompleteEndpoint } = useRblTool();
  return (
    <button
      type="button"
      onClick={() =>
        beginOrCompleteEndpoint({
          kind: "geo",
          latitude: 35.5,
          longitude: 139.7,
        })
      }
    >
      seed-start
    </button>
  );
}

function SeedActiveLine() {
  const { beginOrCompleteEndpoint } = useRblTool();
  return (
    <button
      type="button"
      onClick={() => {
        beginOrCompleteEndpoint({
          kind: "geo",
          latitude: 35.5,
          longitude: 139.7,
        });
        beginOrCompleteEndpoint({
          kind: "geo",
          latitude: 35.6,
          longitude: 139.8,
        });
      }}
    >
      seed-line
    </button>
  );
}

describe("RblToolSetting status labels", () => {
  it("shows OFF when the tool is disabled and no line exists", () => {
    render(
      <RblToolProvider>
        <RblToolSetting />
      </RblToolProvider>
    );
    expect(screen.getByText("OFF")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CLEAR" })).toBeDisabled();
  });

  it("shows CLICK START then CLICK END while the tool is enabled", async () => {
    const user = userEvent.setup();
    render(
      <RblToolProvider>
        <SeedPendingStart />
        <RblToolSetting embedded />
      </RblToolProvider>
    );
    await act(async () => {
      await user.click(screen.getByRole("checkbox", { name: /TOOL/i }));
    });
    expect(screen.getByText("CLICK START")).toBeInTheDocument();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "seed-start" }));
    });
    expect(screen.getByText("CLICK END")).toBeInTheDocument();
  });

  it("shows LINE SET (UNTIL CLEAR) when a line remains after the tool is off", async () => {
    const user = userEvent.setup();
    render(
      <RblToolProvider>
        <SeedActiveLine />
        <RblToolSetting embedded />
      </RblToolProvider>
    );
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "seed-line" }));
    });
    expect(screen.getByText("LINE SET (UNTIL CLEAR)")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CLEAR" })).toBeEnabled();
  });
});
