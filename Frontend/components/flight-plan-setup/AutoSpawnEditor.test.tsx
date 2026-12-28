import { fireEvent, screen } from "@testing-library/react";
import { renderWithLocale } from "@/test-utils/renderWithLocale";
import { translate } from "@/utility/i18n";
import { AUTO_SPAWN_DIFFICULTY_PRESETS } from "@/utility/scenario/autoSpawnDifficultyPresets";
import { templatesForAutoSpawnSet } from "@/utility/scenario/autoSpawnTemplates";
import type { ScenarioAutoSpawnBlock } from "@/utility/scenario/scenarioAutoSpawnDraft";
import { AutoSpawnEditor } from "./AutoSpawnEditor";

describe("AutoSpawnEditor", () => {
  it("toggles enable to emit a NORMAL default and disable to remove", () => {
    let autoSpawn: ScenarioAutoSpawnBlock | undefined;
    const onChange = jest.fn((next: ScenarioAutoSpawnBlock | undefined) => {
      autoSpawn = next;
      rerender(<AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />
    );

    expect(
      screen.getByText(translate("ja", "fps.autoSpawn.title"))
    ).toBeInTheDocument();
    expect(screen.getByTestId("fps-auto-spawn-enabled")).not.toBeChecked();

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    expect(onChange).toHaveBeenCalled();
    expect(autoSpawn?.intervalSeconds).toBe(
      AUTO_SPAWN_DIFFICULTY_PRESETS.NORMAL.intervalSeconds
    );
    expect(autoSpawn?.maxAircraft).toBe(
      AUTO_SPAWN_DIFFICULTY_PRESETS.NORMAL.maxAircraft
    );
    expect(screen.getByTestId("fps-auto-spawn-difficulty")).toHaveValue(
      "NORMAL"
    );

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    expect(autoSpawn).toBeUndefined();
  });

  it("applies HARD difficulty and updates difficulty when interval changes", () => {
    let autoSpawn: ScenarioAutoSpawnBlock | undefined;
    const onChange = jest.fn((next: ScenarioAutoSpawnBlock | undefined) => {
      autoSpawn = next;
      rerender(<AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    fireEvent.change(screen.getByTestId("fps-auto-spawn-difficulty"), {
      target: { value: "HARD" },
    });
    expect(autoSpawn?.intervalSeconds).toBe(30);
    expect(autoSpawn?.maxAircraft).toBe(20);
    expect(screen.getByTestId("fps-auto-spawn-difficulty")).toHaveValue("HARD");

    fireEvent.change(screen.getByTestId("fps-auto-spawn-interval"), {
      target: { value: "15" },
    });
    expect(screen.getByTestId("fps-auto-spawn-difficulty")).toHaveValue(
      "CUSTOM"
    );
    expect(autoSpawn?.intervalSeconds).toBe(15);
  });

  it("changes template set and weight selects", () => {
    let autoSpawn: ScenarioAutoSpawnBlock | undefined;
    const onChange = jest.fn((next: ScenarioAutoSpawnBlock | undefined) => {
      autoSpawn = next;
      rerender(<AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    fireEvent.change(screen.getByTestId("fps-auto-spawn-template-set"), {
      target: { value: "rjtt-star-arrivals-and-vamos-departures" },
    });
    expect(autoSpawn?.templates).toEqual(
      templatesForAutoSpawnSet("rjtt-star-arrivals-and-vamos-departures")
    );

    fireEvent.change(screen.getByTestId("fps-auto-spawn-weight-0"), {
      target: { value: "4" },
    });
    expect(autoSpawn?.templateWeights?.[0]).toBe(4);
  });

  it("shows a seed error for invalid input and clears seed", () => {
    let autoSpawn: ScenarioAutoSpawnBlock | undefined;
    const onChange = jest.fn((next: ScenarioAutoSpawnBlock | undefined) => {
      autoSpawn = next;
      rerender(<AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />
    );

    fireEvent.click(screen.getByTestId("fps-auto-spawn-enabled"));
    const seedInput = screen.getByLabelText(
      translate("ja", "fps.autoSpawn.seed")
    );
    fireEvent.change(seedInput, { target: { value: "1.5" } });
    fireEvent.blur(seedInput);
    expect(
      screen.getByText(translate("ja", "fps.autoSpawn.error.seed"))
    ).toBeInTheDocument();
    expect(autoSpawn?.seed).toBeUndefined();

    fireEvent.change(seedInput, { target: { value: "9" } });
    fireEvent.blur(seedInput);
    expect(autoSpawn?.seed).toBe(9);
    fireEvent.click(screen.getByTestId("fps-auto-spawn-seed-clear"));
    expect(autoSpawn?.seed).toBeUndefined();
  });

  it("shows CUSTOM TEMPLATES for an imported unmatched set", () => {
    const customTemplate = {
      ...templatesForAutoSpawnSet("rjtt-star-arrivals")[0]!,
      flightPlan: {
        ...templatesForAutoSpawnSet("rjtt-star-arrivals")[0]!.flightPlan,
        callsign: "ZZZ999",
      },
    };
    let autoSpawn: ScenarioAutoSpawnBlock | undefined = {
      intervalSeconds: 45,
      maxAircraft: 7,
      templates: [customTemplate],
    };
    const onChange = jest.fn((next: ScenarioAutoSpawnBlock | undefined) => {
      autoSpawn = next;
      rerender(<AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />);
    });
    const { rerender } = renderWithLocale(
      <AutoSpawnEditor autoSpawn={autoSpawn} onChange={onChange} />
    );

    expect(screen.getByTestId("fps-auto-spawn-enabled")).toBeChecked();
    expect(
      screen.getByTestId("fps-auto-spawn-custom-templates")
    ).toHaveTextContent("CUSTOM TEMPLATES (1)");
    expect(screen.getByTestId("fps-auto-spawn-interval")).toHaveValue("45");
    expect(screen.getByTestId("fps-auto-spawn-max-aircraft")).toHaveValue("7");
  });
});
