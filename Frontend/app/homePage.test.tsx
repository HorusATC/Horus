import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "./page";
import { LocaleProvider } from "@/context/localeContext";
import { loadScenarioAndStart } from "@/utility/api/scenario";
import {
  SAMPLE_SCENARIO_IDS,
  SAMPLE_SCENARIOS,
  type SampleScenarioId,
} from "@/utility/scenario/sampleScenarios";
import { translate } from "@/utility/i18n";

const push = jest.fn();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

jest.mock("@/utility/api/scenario", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/scenario")>(
    "@/utility/api/scenario"
  );
  return {
    ...actual,
    loadScenarioAndStart: jest.fn(),
  };
});

const loadScenarioAndStartMock = loadScenarioAndStart as jest.MockedFunction<
  typeof loadScenarioAndStart
>;

function sampleLabel(id: SampleScenarioId, locale: "ja" | "en" = "ja"): string {
  return translate(locale, SAMPLE_SCENARIOS[id].labelKey);
}

function sampleSummary(
  id: SampleScenarioId,
  locale: "ja" | "en" = "ja"
): string {
  return translate(locale, SAMPLE_SCENARIOS[id].summaryKey, {
    count: SAMPLE_SCENARIOS[id].scenario.aircraft.length,
  });
}

function renderHome() {
  return render(
    <LocaleProvider>
      <Home />
    </LocaleProvider>
  );
}

describe("Home page sample catalog", () => {
  beforeEach(() => {
    push.mockReset();
    loadScenarioAndStartMock.mockReset();
    loadScenarioAndStartMock.mockResolvedValue({
      ok: true,
      message: "Scenario loaded",
    });
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
    localStorage.clear();
    document.documentElement.lang = "ja";
    if (typeof File.prototype.text !== "function") {
      File.prototype.text = function text() {
        return new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () =>
            reject(reader.error ?? new Error("FileReader failed"));
          reader.readAsText(this);
        });
      };
    }
  });

  it.each(SAMPLE_SCENARIO_IDS)(
    "starts sample %s via load → start → /controller",
    async (id: SampleScenarioId) => {
      const user = userEvent.setup();
      renderHome();
      await user.click(screen.getByRole("button", { name: sampleLabel(id) }));
      await waitFor(() => {
        expect(loadScenarioAndStartMock).toHaveBeenCalledWith(
          SAMPLE_SCENARIOS[id].scenario
        );
      });
      expect(global.fetch).toHaveBeenCalledWith("/api/simulation/start", {
        method: "POST",
      });
      expect(push).toHaveBeenCalledWith("/controller");
    }
  );

  it("renders the five sample buttons in SAMPLE_SCENARIO_IDS order with ja labels", () => {
    renderHome();
    const buttons = screen.getAllByRole("button");
    const sampleButtons = buttons.filter((button) =>
      SAMPLE_SCENARIO_IDS.some((id) => button.textContent === sampleLabel(id))
    );
    expect(sampleButtons).toHaveLength(5);
    expect(sampleButtons.map((button) => button.textContent)).toEqual(
      SAMPLE_SCENARIO_IDS.map((id) => sampleLabel(id))
    );
    const [primaryButton, ...secondaryButtons] = sampleButtons;
    expect(primaryButton).toBeDefined();
    expect(primaryButton?.className).toContain("bg-atc-accent");
    expect(primaryButton?.className).not.toContain("bg-atc-surface");
    for (const button of secondaryButtons) {
      expect(button.className).toContain("bg-atc-surface");
      expect(button.className).not.toContain("bg-atc-accent");
    }
    for (const id of SAMPLE_SCENARIO_IDS) {
      expect(screen.getByText(sampleSummary(id))).toBeInTheDocument();
    }
  });

  it("shows the help link and language switcher", () => {
    renderHome();
    expect(
      screen.getByRole("link", { name: translate("ja", "home.helpLink") })
    ).toHaveAttribute("href", "/help");
    expect(screen.getByRole("button", { name: "日本語" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "EN" })).toBeInTheDocument();
  });

  it("switches visible home copy to en", async () => {
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole("button", { name: "EN" }));
    await waitFor(() => {
      expect(
        screen.getByText(translate("en", "home.tagline"))
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("link", { name: translate("en", "home.helpLink") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: sampleLabel("arrival-star", "en") })
    ).toBeInTheDocument();
    expect(
      screen.getByText(sampleSummary("arrival-star", "en"))
    ).toBeInTheDocument();
  });

  it("disables all five sample buttons and the file input while loading", async () => {
    let resolveLoad: (value: { ok: boolean; message: string }) => void = () =>
      undefined;
    loadScenarioAndStartMock.mockReturnValue(
      new Promise((resolve) => {
        resolveLoad = resolve;
      })
    );
    const user = userEvent.setup();
    renderHome();
    await user.click(
      screen.getByRole("button", {
        name: sampleLabel("arrival-star"),
      })
    );
    await waitFor(() => {
      expect(
        screen.getAllByRole("button", { name: translate("ja", "home.loading") })
      ).toHaveLength(5);
    });
    for (const button of screen.getAllByRole("button", {
      name: translate("ja", "home.loading"),
    })) {
      expect(button).toBeDisabled();
    }
    expect(
      screen.getByLabelText(translate("ja", "home.loadJson"))
    ).toBeDisabled();
    resolveLoad({ ok: true, message: "Scenario loaded" });
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/controller");
    });
  });

  it("does not navigate when loadScenarioAndStart fails", async () => {
    loadScenarioAndStartMock.mockResolvedValue({
      ok: false,
      message: "Duplicate callsign: JAL101",
    });
    const user = userEvent.setup();
    renderHome();
    await user.click(
      screen.getByRole("button", {
        name: sampleLabel("arrival-star"),
      })
    );
    await waitFor(() => {
      expect(
        screen.getByText("Duplicate callsign: JAL101")
      ).toBeInTheDocument();
    });
    expect(push).not.toHaveBeenCalled();
    expect(global.fetch).not.toHaveBeenCalledWith(
      "/api/simulation/start",
      expect.anything()
    );
  });

  it("does not navigate when simulation start fails", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false });
    const user = userEvent.setup();
    renderHome();
    await user.click(
      screen.getByRole("button", {
        name: sampleLabel("arrival-star"),
      })
    );
    await waitFor(() => {
      expect(
        screen.getByText(translate("ja", "home.failedStart"))
      ).toBeInTheDocument();
    });
    expect(push).not.toHaveBeenCalled();
  });

  it("starts a scenario chosen via the file input", async () => {
    const user = userEvent.setup();
    renderHome();
    const scenario = SAMPLE_SCENARIOS["arrival-star"].scenario;
    const file = new File([JSON.stringify(scenario)], "upload.json", {
      type: "application/json",
    });
    await user.upload(
      screen.getByLabelText(translate("ja", "home.loadJson")),
      file
    );
    await waitFor(() => {
      expect(loadScenarioAndStartMock).toHaveBeenCalledWith(scenario);
    });
    expect(push).toHaveBeenCalledWith("/controller");
  });

  it("shows a parse error and does not navigate for invalid JSON file", async () => {
    const user = userEvent.setup();
    renderHome();
    const file = new File(["{}"], "bad.json", {
      type: "application/json",
    });
    Object.defineProperty(file, "text", {
      value: () => Promise.resolve("{}"),
    });
    await user.upload(
      screen.getByLabelText(translate("ja", "home.loadJson")),
      file
    );
    expect(
      await screen.findByText("Invalid scenario: missing aircraft array")
    ).toBeInTheDocument();
    expect(loadScenarioAndStartMock).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });
});
