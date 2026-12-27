"use client";

import Link from "next/link";
import { useLocale } from "@/context/localeContext";

export function FlightPlanSetupNav() {
  const { t } = useLocale();
  return (
    <nav className="flex gap-4 text-sm text-[#8a7d6b]">
      <Link href="/" className="hover:text-[#1c1915]">
        {t("fps.nav.home")}
      </Link>
      <Link href="/controller" className="hover:text-[#1c1915]">
        Controller
      </Link>
      <Link href="/operator" className="hover:text-[#1c1915]">
        Operator
      </Link>
    </nav>
  );
}
