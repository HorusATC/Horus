"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LanguageSwitcher } from "@/components/languageSwitcher";
import { useLocale } from "@/context/localeContext";
import {
  loadScenarioAndStart,
  parseScenarioJson,
} from "@/utility/api/scenario";
import {
  SAMPLE_SCENARIO_IDS,
  SAMPLE_SCENARIOS,
  type SampleScenarioId,
} from "@/utility/scenario/sampleScenarios";
import type { ScenarioJson } from "@/types/scenario";

export default function Home() {
  const router = useRouter();
  const { t } = useLocale();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const startScenario = async (scenario: ScenarioJson) => {
    setLoading(true);
    setError(null);
    try {
      const result = await loadScenarioAndStart(scenario);
      if (!result.ok) {
        setError(result.message);
        setLoading(false);
        return;
      }
      const startResponse = await fetch("/api/simulation/start", {
        method: "POST",
      });
      if (!startResponse.ok) {
        setError(t("home.failedStart"));
        setLoading(false);
        return;
      }
      router.push("/controller");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setLoading(false);
    }
  };

  const handleStartSample = async (id: SampleScenarioId) => {
    await startScenario(SAMPLE_SCENARIOS[id].scenario);
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const scenario = parseScenarioJson(text);
      await startScenario(scenario);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="min-h-screen bg-atc-bg text-atc-text flex flex-col items-center justify-center p-8">
      <div className="max-w-2xl w-full space-y-10">
        <div className="flex justify-end">
          <LanguageSwitcher />
        </div>

        <header className="text-center space-y-4">
          <h1 className="font-mono text-4xl sm:text-5xl font-bold tracking-[0.25em] text-atc-text">
            HORUS
          </h1>
          <p className="text-atc-text-muted text-sm sm:text-base leading-relaxed max-w-md mx-auto">
            {t("home.tagline")}
          </p>
          <p>
            <Link
              href="/help"
              className="inline-block text-sm font-mono font-bold tracking-wider text-atc-accent hover:text-atc-accent-hover underline underline-offset-4 transition-colors"
            >
              {t("home.helpLink")}
            </Link>
          </p>
        </header>

        <div className="space-y-4">
          {SAMPLE_SCENARIO_IDS.map((id, index) => {
            const sample = SAMPLE_SCENARIOS[id];
            const primary = index === 0;
            const label = t(sample.labelKey);
            const summary = t(sample.summaryKey, {
              count: sample.scenario.aircraft.length,
            });
            return (
              <div key={id} className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    void handleStartSample(id);
                  }}
                  disabled={loading}
                  className={
                    primary
                      ? "w-full rounded-lg p-6 bg-atc-accent text-white font-mono font-bold tracking-wider transition-colors duration-200 hover:bg-atc-accent-hover focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg disabled:opacity-50 disabled:cursor-not-allowed"
                      : "w-full rounded-lg p-4 bg-atc-surface border border-atc-border text-atc-text font-mono font-bold tracking-wider transition-colors duration-200 hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg disabled:opacity-50 disabled:cursor-not-allowed"
                  }
                >
                  {loading ? t("home.loading") : label}
                </button>
                <p className="text-xs font-mono text-atc-text-muted px-1">
                  {summary}
                </p>
              </div>
            );
          })}

          <div className="relative">
            <input
              type="file"
              accept=".json"
              onChange={(e) => {
                void handleFileUpload(e);
              }}
              disabled={loading}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              id="file-upload"
              aria-label={t("home.loadJson")}
            />
            <label
              htmlFor="file-upload"
              className="block w-full rounded-lg p-4 bg-atc-surface border border-atc-border text-center
                         transition-colors duration-200
                         hover:border-atc-accent cursor-pointer"
            >
              <span className="text-sm font-mono text-atc-text">
                {t("home.loadJson")}
              </span>
            </label>
          </div>

          {error && (
            <div className="rounded-lg p-4 bg-red-900/20 border border-red-700/50">
              <p className="text-sm text-red-300 font-mono">{error}</p>
            </div>
          )}
        </div>

        <nav className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/controller"
            className="group block rounded-lg p-6 bg-atc-surface border border-atc-border
                       transition-colors duration-200 animate-fade-in
                       hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg"
            style={{ animationDelay: "100ms" }}
          >
            <h2 className="font-mono text-lg font-bold tracking-wider text-atc-text mb-2">
              {t("home.controller.title")}
            </h2>
            <p className="text-sm text-atc-text-muted leading-relaxed">
              {t("home.controller.body")}
            </p>
            <span className="inline-block mt-3 text-xs font-mono text-atc-accent group-hover:text-atc-accent-hover transition-colors">
              {t("home.controller.cta")}
            </span>
          </Link>

          <Link
            href="/operator"
            className="group block rounded-lg p-6 bg-atc-surface border border-atc-border
                       transition-colors duration-200 animate-fade-in
                       hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg"
            style={{ animationDelay: "200ms" }}
          >
            <h2 className="font-mono text-lg font-bold tracking-wider text-atc-text mb-2">
              {t("home.operator.title")}
            </h2>
            <p className="text-sm text-atc-text-muted leading-relaxed">
              {t("home.operator.body")}
            </p>
            <span className="inline-block mt-3 text-xs font-mono text-atc-accent group-hover:text-atc-accent-hover transition-colors">
              {t("home.operator.cta")}
            </span>
          </Link>

          <Link
            href="/flight-plan-setup"
            className="group block rounded-lg p-6 bg-atc-surface border border-atc-border
                       transition-colors duration-200 animate-fade-in
                       hover:border-atc-accent focus:outline-none focus:ring-2 focus:ring-atc-accent focus:ring-offset-2 focus:ring-offset-atc-bg sm:col-span-2"
            style={{ animationDelay: "300ms" }}
          >
            <h2 className="font-mono text-lg font-bold tracking-wider text-atc-text mb-2">
              {t("home.flightPlanSetup.title")}
            </h2>
            <p className="text-sm text-atc-text-muted leading-relaxed">
              {t("home.flightPlanSetup.body")}
            </p>
            <span className="inline-block mt-3 text-xs font-mono text-atc-accent group-hover:text-atc-accent-hover transition-colors">
              {t("home.flightPlanSetup.cta")}
            </span>
          </Link>
        </nav>
      </div>
    </div>
  );
}
