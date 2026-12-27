import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { LocaleProvider } from "@/context/localeContext";

export function renderWithLocale(ui: ReactElement): RenderResult {
  return render(ui, { wrapper: LocaleProvider });
}
