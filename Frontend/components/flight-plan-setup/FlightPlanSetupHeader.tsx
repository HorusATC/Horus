"use client";

import { LanguageSwitcher } from "@/components/languageSwitcher";
import { useLocale } from "@/context/localeContext";

interface FlightPlanSetupHeaderProps {
  count: number;
}

export function FlightPlanSetupHeader({ count }: FlightPlanSetupHeaderProps) {
  const { t } = useLocale();
  return (
    <header className="mb-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#8a7d6b]">
            Horus
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-geist-sans)] text-3xl font-semibold tracking-tight text-[#1c1915]">
            {t("fps.header.title")}
          </h1>
        </div>
        <div className="shrink-0">
          <LanguageSwitcher />
        </div>
      </div>
      <p className="mt-1 text-sm text-[#6b6256]">
        {count === 0
          ? t("fps.header.emptyHint")
          : t("fps.header.count", { count })}
      </p>
    </header>
  );
}
