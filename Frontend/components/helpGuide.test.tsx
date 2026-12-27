import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HelpGuide } from "./helpGuide";
import { LocaleProvider } from "@/context/localeContext";
import { HELP_SECTIONS, translate, type Locale } from "@/utility/i18n";

function renderHelp() {
  return render(
    <LocaleProvider>
      <HelpGuide />
    </LocaleProvider>
  );
}

function expectListBlocksAndRepoLink(locale: Locale) {
  const listTexts = HELP_SECTIONS.flatMap((section) =>
    section.blocks.flatMap((block) =>
      block.kind === "list"
        ? block.itemKeys.map((itemKey) => translate(locale, itemKey))
        : []
    )
  );
  expect(listTexts.length).toBeGreaterThan(0);
  expect(
    Array.from(document.querySelectorAll("ul li"), (item) => item.textContent)
  ).toEqual(listTexts);
  for (const text of listTexts) {
    expect(
      screen.getAllByText(text).some((node) => node.tagName === "LI")
    ).toBe(true);
    expect(screen.queryByRole("link", { name: text })).toBeNull();
  }
  for (const section of HELP_SECTIONS) {
    const paragraphs = section.blocks.flatMap((block) =>
      block.kind === "paragraph" ? [translate(locale, block.textKey)] : []
    );
    const node = document.getElementById(translate(locale, section.idKey));
    for (const text of paragraphs) {
      expect(node).toHaveTextContent(text);
    }
  }
  expect(
    document.getElementById(translate(locale, "help.what.id"))
  ).toHaveTextContent(translate(locale, "help.what.p3"));
  expect(
    document.getElementById(translate(locale, "help.session.id"))
  ).toHaveTextContent(translate(locale, "help.session.p3"));
  const openCopy = translate(locale, "help.open.p2");
  const openSection = document.getElementById(
    translate(locale, "help.open.id")
  );
  expect(openSection).toHaveTextContent(openCopy);
  expect(screen.queryByRole("link", { name: openCopy })).toBeNull();
  if (locale === "ja") {
    expect(openSection).toHaveTextContent("音声認識ツール");
    expect(openSection).toHaveTextContent("認知・ヒューマンファクタ実験");
  } else {
    expect(openSection).toHaveTextContent("speech recognition tool");
    expect(openSection).toHaveTextContent("cognitive / human-factors");
  }
  const externalHrefs = screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href"))
    .filter((href) => href?.startsWith("http"));
  expect(externalHrefs).toEqual(["https://github.com/HorusATC/Horus"]);
  expect(
    screen.getByRole("link", {
      name: translate(locale, "help.open.repo"),
    })
  ).toHaveAttribute("href", "https://github.com/HorusATC/Horus");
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
    expectListBlocksAndRepoLink("ja");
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
    expectListBlocksAndRepoLink("en");
  });
});
