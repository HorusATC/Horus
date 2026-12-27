import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelpGuide } from "./helpGuide";
import { LocaleProvider } from "@/context/localeContext";
import { HELP_SECTIONS, translate } from "@/utility/i18n";

function renderHelp() {
  return render(
    <LocaleProvider>
      <HelpGuide />
    </LocaleProvider>
  );
}

describe("HelpGuide", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "ja";
  });

  it("renders every help section in ja with a back link", () => {
    renderHelp();
    expect(
      screen.getByRole("link", { name: translate("ja", "help.back") })
    ).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: translate("ja", "help.title"),
      })
    ).toBeInTheDocument();
    for (const section of HELP_SECTIONS) {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: translate("ja", section.titleKey),
        })
      ).toBeInTheDocument();
      expect(
        document.getElementById(translate("ja", section.idKey))
      ).not.toBeNull();
    }
    expect(HELP_SECTIONS).toHaveLength(9);
    expect(
      screen.getByRole("link", {
        name: translate("ja", "help.open.repo"),
      })
    ).toHaveAttribute("href", "https://github.com/HorusATC/Horus");
  });

  it("renders every help section in en after switching", async () => {
    const user = userEvent.setup();
    renderHelp();
    await user.click(screen.getByRole("button", { name: "EN" }));
    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: translate("en", "help.title"),
        })
      ).toBeInTheDocument();
    });
    expect(
      screen.getByRole("link", { name: translate("en", "help.back") })
    ).toHaveAttribute("href", "/");
    for (const section of HELP_SECTIONS) {
      expect(
        screen.getByRole("heading", {
          level: 2,
          name: translate("en", section.titleKey),
        })
      ).toBeInTheDocument();
      expect(
        document.getElementById(translate("en", section.idKey))
      ).not.toBeNull();
    }
    expect(
      screen.getByRole("link", {
        name: translate("en", "help.open.repo"),
      })
    ).toHaveAttribute("href", "https://github.com/HorusATC/Horus");
  });
});
