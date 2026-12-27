import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LocaleProvider, useLocale } from "./localeContext";
import { LOCALE_STORAGE_KEY } from "@/utility/i18n";

const paintLocales: string[] = [];

function Probe() {
  const { locale, setLocale, t } = useLocale();
  paintLocales.push(locale);
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="tagline">{t("home.tagline")}</span>
      <button type="button" onClick={() => setLocale("en")}>
        to-en
      </button>
      <button type="button" onClick={() => setLocale("ja")}>
        to-ja
      </button>
    </div>
  );
}

describe("LocaleProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "ja";
    paintLocales.length = 0;
  });

  it("defaults to ja before and after mount when storage is empty", async () => {
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>
    );
    expect(paintLocales[0]).toBe("ja");
    expect(screen.getByTestId("locale")).toHaveTextContent("ja");
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("ja");
    });
    expect(screen.getByTestId("tagline")).toHaveTextContent(
      "訓練用 ATC レーダーシミュレータ"
    );
  });

  it("switches to en, persists, and updates html lang", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>
    );
    await user.click(screen.getByRole("button", { name: "to-en" }));
    expect(screen.getByTestId("locale")).toHaveTextContent("en");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByTestId("tagline")).toHaveTextContent(
      "ATC radar simulation for training"
    );
  });

  it("restores a stored locale after mount starting from ja first paint", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>
    );
    expect(paintLocales[0]).toBe("ja");
    await waitFor(() => {
      expect(screen.getByTestId("locale")).toHaveTextContent("en");
    });
    expect(document.documentElement.lang).toBe("en");
  });

  it("throws when useLocale is called outside the provider", () => {
    const spy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    expect(() => {
      render(<Probe />);
    }).toThrow("useLocale must be used within a LocaleProvider");
    spy.mockRestore();
  });

  it("can switch back to ja after en", async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>
    );
    await user.click(screen.getByRole("button", { name: "to-en" }));
    await user.click(screen.getByRole("button", { name: "to-ja" }));
    expect(screen.getByTestId("locale")).toHaveTextContent("ja");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
  });
});
