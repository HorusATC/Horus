import { translate } from "./translate";
import { jaMessages, enMessages, type MessageKey } from "./messages";

describe("translate", () => {
  it("returns the ja string for a key", () => {
    expect(translate("ja", "home.helpLink")).toBe(jaMessages["home.helpLink"]);
  });

  it("returns the en string for a key", () => {
    expect(translate("en", "home.helpLink")).toBe(enMessages["home.helpLink"]);
  });

  it("substitutes template variables", () => {
    expect(translate("en", "sample.arrival-star.summary", { count: 5 })).toBe(
      "5 aircraft · RJTT RNAV STAR · ATIS 34L"
    );
    expect(translate("ja", "sample.arrival-star.summary", { count: 5 })).toBe(
      "5 機 · RJTT RNAV STAR · ATIS 34L"
    );
  });

  it("keeps every MessageKey in both locale tables", () => {
    const keys = Object.keys(jaMessages) as MessageKey[];
    expect(keys.length).toBeGreaterThan(0);
    for (const key of keys) {
      expect(enMessages[key]).toEqual(expect.any(String));
      expect(enMessages[key].length).toBeGreaterThan(0);
      expect(jaMessages[key].length).toBeGreaterThan(0);
    }
    expect(Object.keys(enMessages).sort()).toEqual([...keys].sort());
  });

  it("uses the same placeholders in both locales for every key", () => {
    const placeholders = (text: string) =>
      (text.match(/\{\w+\}/g) ?? []).sort();
    for (const key of Object.keys(jaMessages) as MessageKey[]) {
      expect({ key, names: placeholders(enMessages[key]) }).toEqual({
        key,
        names: placeholders(jaMessages[key]),
      });
    }
  });
});
