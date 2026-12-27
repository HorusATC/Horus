"use client";

import React from "react";
import { useLocale } from "@/context/localeContext";
import type { Locale } from "@/utility/i18n";

const OPTIONS: readonly { locale: Locale; labelKey: "lang.ja" | "lang.en" }[] =
  [
    { locale: "ja", labelKey: "lang.ja" },
    { locale: "en", labelKey: "lang.en" },
  ];

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useLocale();

  return (
    <div
      role="group"
      aria-label={t("lang.groupLabel")}
      className="inline-flex rounded-md border border-atc-border overflow-hidden"
    >
      {OPTIONS.map(({ locale: optionLocale, labelKey }) => {
        const active = locale === optionLocale;
        return (
          <button
            key={optionLocale}
            type="button"
            aria-pressed={active}
            onClick={() => {
              setLocale(optionLocale);
            }}
            className={
              active
                ? "px-3 py-1.5 text-xs font-mono tracking-wider bg-atc-accent text-white"
                : "px-3 py-1.5 text-xs font-mono tracking-wider bg-atc-surface text-atc-text-muted hover:text-atc-text hover:border-atc-accent"
            }
          >
            {t(labelKey)}
          </button>
        );
      })}
    </div>
  );
}
