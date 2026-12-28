"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { NumericTextInput } from "@/components/NumericTextInput";
import { useLocale } from "@/context/localeContext";
import type { MessageKey } from "@/utility/i18n";
import {
  AUTO_SPAWN_DIFFICULTY_IDS,
  AUTO_SPAWN_DIFFICULTY_PRESETS,
  type AutoSpawnDifficultyId,
} from "@/utility/scenario/autoSpawnDifficultyPresets";
import {
  AUTO_SPAWN_TEMPLATE_SET_OPTIONS,
  type AutoSpawnTemplateSetId,
} from "@/utility/scenario/autoSpawnTemplates";
import {
  AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS,
  type AutoSpawnTemplateWeight,
} from "@/utility/scenario/autoSpawnTemplateWeights";
import {
  AUTO_SPAWN_SEED_RULE,
  buildAutoSpawnBlock,
  defaultNormalAutoSpawnBlock,
  intervalOptionsForValue,
  maxAircraftOptionsForValue,
  remapWeightsForTemplateSetChange,
  templatesForEditor,
  valuesFromAutoSpawnBlock,
  type ScenarioAutoSpawnBlock,
} from "@/utility/scenario/scenarioAutoSpawnDraft";

type AutoSpawnEditorProps = {
  autoSpawn: ScenarioAutoSpawnBlock | undefined;
  onChange: (autoSpawn: ScenarioAutoSpawnBlock | undefined) => void;
};

type EditorValues = ReturnType<typeof valuesFromAutoSpawnBlock>;

export function AutoSpawnEditor({ autoSpawn, onChange }: AutoSpawnEditorProps) {
  const { t } = useLocale();
  const baseId = useId();
  const [values, setValues] = useState<EditorValues>(() =>
    valuesFromAutoSpawnBlock(autoSpawn)
  );
  const [seedError, setSeedError] = useState<MessageKey | null>(null);

  useEffect(() => {
    setValues((previous) => {
      const next = valuesFromAutoSpawnBlock(autoSpawn);
      if (
        previous.enabled &&
        next.enabled &&
        previous.difficultyId === "CUSTOM" &&
        previous.intervalSeconds === next.intervalSeconds &&
        previous.maxAircraft === next.maxAircraft
      ) {
        return { ...next, difficultyId: "CUSTOM" };
      }
      return next;
    });
    setSeedError(null);
  }, [autoSpawn]);

  const seedText = values.seedText;
  const formatSeed = useCallback(() => seedText, [seedText]);

  const fieldClass =
    "w-full rounded-xl border border-[#e4d8c4] bg-white px-3 py-2 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]";
  const errorClass = "mt-1 text-xs text-[#b42318]";
  const labelClass = "block text-xs text-[#6b6256]";

  const emitFromValues = (next: EditorValues) => {
    if (!next.enabled) {
      setSeedError(null);
      onChange(undefined);
      return;
    }
    const templates = templatesForEditor(
      next.templateSetId,
      next.customTemplates
    );
    const built = buildAutoSpawnBlock({
      previous: autoSpawn,
      intervalSeconds: next.intervalSeconds,
      maxAircraft: next.maxAircraft,
      templates,
      templateWeights: next.templateWeights,
      seedText: next.seedText,
    });
    if (!built.ok) {
      setSeedError(built.errorKey);
      return;
    }
    setSeedError(null);
    onChange(built.block);
  };

  const updateValues = (patch: Partial<EditorValues>) => {
    const next = { ...values, ...patch };
    setValues(next);
    emitFromValues(next);
  };

  const onToggleEnabled = (enabled: boolean) => {
    if (!enabled) {
      updateValues({ enabled: false });
      return;
    }
    if (autoSpawn !== undefined) {
      updateValues(valuesFromAutoSpawnBlock(autoSpawn));
      return;
    }
    const defaults = valuesFromAutoSpawnBlock(defaultNormalAutoSpawnBlock());
    updateValues(defaults);
  };

  const onDifficultyChange = (difficultyId: AutoSpawnDifficultyId) => {
    if (difficultyId === "CUSTOM") {
      updateValues({ difficultyId });
      return;
    }
    const preset = AUTO_SPAWN_DIFFICULTY_PRESETS[difficultyId];
    updateValues({
      difficultyId,
      intervalSeconds: preset.intervalSeconds,
      maxAircraft: preset.maxAircraft,
    });
  };

  const onIntervalChange = (intervalSeconds: number) => {
    updateValues({
      intervalSeconds,
      difficultyId: "CUSTOM",
    });
  };

  const onMaxAircraftChange = (maxAircraft: number) => {
    updateValues({
      maxAircraft,
      difficultyId: "CUSTOM",
    });
  };

  const onTemplateSetChange = (nextSetId: AutoSpawnTemplateSetId) => {
    const nextWeights = remapWeightsForTemplateSetChange({
      previousSetId: values.templateSetId,
      previousCustomTemplates: values.customTemplates,
      previousWeights: values.templateWeights,
      nextSetId,
    });
    updateValues({
      templateSetId: nextSetId,
      customTemplates: [],
      templateWeights: nextWeights,
    });
  };

  const onWeightChange = (index: number, weight: AutoSpawnTemplateWeight) => {
    updateValues({
      templateWeights: values.templateWeights.map((current, weightIndex) =>
        weightIndex === index ? weight : current
      ),
    });
  };

  const selectedTemplates = templatesForEditor(
    values.templateSetId,
    values.customTemplates
  );
  const intervalOptions = intervalOptionsForValue(values.intervalSeconds);
  const maxAircraftOptions = maxAircraftOptionsForValue(values.maxAircraft);
  const seedNumericValue =
    values.seedText.trim() === "" ? 0 : Number(values.seedText);
  const seedDisplayValue = Number.isFinite(seedNumericValue)
    ? seedNumericValue
    : 0;

  return (
    <section data-testid="fps-auto-spawn-editor" className="space-y-5">
      <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8a7d6b]">
        {t("fps.autoSpawn.title")}
      </h2>
      <p className="text-sm text-[#6b6256]">{t("fps.autoSpawn.helper")}</p>

      <label className="flex items-center gap-2 text-sm text-[#1c1915]">
        <input
          type="checkbox"
          data-testid="fps-auto-spawn-enabled"
          checked={values.enabled}
          onChange={(event) => onToggleEnabled(event.target.checked)}
        />
        <span>{t("fps.autoSpawn.enabled")}</span>
      </label>

      {values.enabled ? (
        <div className="space-y-3">
          <label className={labelClass} htmlFor={`${baseId}-difficulty`}>
            {t("fps.autoSpawn.difficulty")}
            <select
              id={`${baseId}-difficulty`}
              data-testid="fps-auto-spawn-difficulty"
              className={`${fieldClass} mt-1`}
              value={values.difficultyId}
              onChange={(event) =>
                onDifficultyChange(event.target.value as AutoSpawnDifficultyId)
              }
            >
              {AUTO_SPAWN_DIFFICULTY_IDS.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass} htmlFor={`${baseId}-interval`}>
            {t("fps.autoSpawn.interval")}
            <select
              id={`${baseId}-interval`}
              data-testid="fps-auto-spawn-interval"
              className={`${fieldClass} mt-1`}
              value={values.intervalSeconds}
              onChange={(event) => onIntervalChange(Number(event.target.value))}
            >
              {intervalOptions.map((seconds) => (
                <option key={seconds} value={seconds}>
                  {seconds}
                </option>
              ))}
            </select>
          </label>

          <label className={labelClass} htmlFor={`${baseId}-max`}>
            {t("fps.autoSpawn.maxAircraft")}
            <select
              id={`${baseId}-max`}
              data-testid="fps-auto-spawn-max-aircraft"
              className={`${fieldClass} mt-1`}
              value={values.maxAircraft}
              onChange={(event) =>
                onMaxAircraftChange(Number(event.target.value))
              }
            >
              {maxAircraftOptions.map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>

          {values.templateSetId === null ? (
            <p
              data-testid="fps-auto-spawn-custom-templates"
              className="text-sm text-[#6b6256]"
            >
              {t("fps.autoSpawn.customTemplates", {
                count: selectedTemplates.length,
              })}
            </p>
          ) : (
            <label className={labelClass} htmlFor={`${baseId}-templates`}>
              {t("fps.autoSpawn.templateSet")}
              <select
                id={`${baseId}-templates`}
                data-testid="fps-auto-spawn-template-set"
                className={`${fieldClass} mt-1`}
                value={values.templateSetId}
                onChange={(event) =>
                  onTemplateSetChange(
                    event.target.value as AutoSpawnTemplateSetId
                  )
                }
              >
                {AUTO_SPAWN_TEMPLATE_SET_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div data-testid="fps-auto-spawn-weights" className="space-y-2">
            <p className="text-xs text-[#6b6256]">
              {t("fps.autoSpawn.weights")}
            </p>
            {selectedTemplates.map((template, index) => {
              const callsign = template.flightPlan.callsign;
              return (
                <label
                  key={`${callsign}-${index}`}
                  className="flex items-center justify-between gap-2 text-xs text-[#6b6256]"
                >
                  <span className="truncate">
                    {t("fps.autoSpawn.weightFor", { callsign })}
                  </span>
                  <select
                    data-testid={`fps-auto-spawn-weight-${index}`}
                    aria-label={t("fps.autoSpawn.weightFor", { callsign })}
                    className="w-16 rounded-xl border border-[#e4d8c4] bg-white px-2 py-1 text-sm text-[#1c1915] outline-none focus:border-[#c2410c]"
                    value={values.templateWeights[index] ?? 1}
                    onChange={(event) =>
                      onWeightChange(
                        index,
                        Number(event.target.value) as AutoSpawnTemplateWeight
                      )
                    }
                  >
                    {AUTO_SPAWN_TEMPLATE_WEIGHT_OPTIONS.map((weight) => (
                      <option key={weight} value={weight}>
                        {weight}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
          </div>

          {values.templateSetId === null ? (
            <label className={labelClass} htmlFor={`${baseId}-adopt-set`}>
              {t("fps.autoSpawn.templateSet")}
              <select
                id={`${baseId}-adopt-set`}
                data-testid="fps-auto-spawn-template-set"
                className={`${fieldClass} mt-1`}
                value=""
                onChange={(event) => {
                  if (event.target.value === "") {
                    return;
                  }
                  onTemplateSetChange(
                    event.target.value as AutoSpawnTemplateSetId
                  );
                }}
              >
                <option value="" disabled>
                  {t("fps.autoSpawn.chooseTemplateSet")}
                </option>
                {AUTO_SPAWN_TEMPLATE_SET_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <label className={labelClass} htmlFor={`${baseId}-seed`}>
            {t("fps.autoSpawn.seed")}
            <div className="mt-1">
              <NumericTextInput
                key={`fps-auto-spawn-seed-${seedText === "" ? "empty" : seedText}`}
                id={`${baseId}-seed`}
                rule={AUTO_SPAWN_SEED_RULE}
                value={seedDisplayValue}
                format={formatSeed}
                onCommit={(value) => {
                  updateValues({ seedText: String(value) });
                }}
                onEmptyCommit={() => {
                  updateValues({ seedText: "" });
                }}
                onEdit={() => {
                  setSeedError((current) =>
                    current === null ? current : null
                  );
                }}
                onInvalidChange={(invalid) => {
                  if (invalid) {
                    setSeedError("fps.autoSpawn.error.seed");
                  }
                }}
                messages={{
                  empty: "",
                  syntax: t("fps.autoSpawn.error.seed"),
                  "not-integer": t("fps.autoSpawn.error.seed"),
                  "below-min": t("fps.autoSpawn.error.seed"),
                  "above-max": t("fps.autoSpawn.error.seed"),
                  "off-step": t("fps.autoSpawn.error.seed"),
                }}
                placeholder={t("fps.autoSpawn.seedPlaceholder")}
                aria-label={t("fps.autoSpawn.seed")}
                className={fieldClass}
                hideError
              />
            </div>
            {seedError !== null ? (
              <p
                role="alert"
                data-testid="fps-auto-spawn-seed-error"
                className={errorClass}
              >
                {t(seedError)}
              </p>
            ) : null}
          </label>

          {values.seedText !== "" ? (
            <button
              type="button"
              data-testid="fps-auto-spawn-seed-clear"
              className="rounded-full border border-[#e4d8c4] bg-white px-3 py-1 text-xs font-semibold text-[#1c1915] hover:border-[#c2410c]"
              onClick={() => updateValues({ seedText: "" })}
            >
              {t("fps.autoSpawn.seedClear")}
            </button>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
