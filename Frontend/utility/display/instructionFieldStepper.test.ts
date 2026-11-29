import { stepInstructionFieldDraft } from "./instructionFieldStepper";

describe("stepInstructionFieldDraft", () => {
  it("steps altitude by 100 and clamps at 0", () => {
    expect(stepInstructionFieldDraft("altitude", "", "up")).toBe("100");
    expect(stepInstructionFieldDraft("altitude", "", "down")).toBe("0");
    expect(stepInstructionFieldDraft("altitude", "3000", "up")).toBe("3100");
    expect(stepInstructionFieldDraft("altitude", "3000", "down")).toBe("2900");
    expect(stepInstructionFieldDraft("altitude", "0", "down")).toBe("0");
  });

  it("steps speed by 1 and clamps at 0", () => {
    expect(stepInstructionFieldDraft("groundSpeed", "", "up")).toBe("1");
    expect(stepInstructionFieldDraft("groundSpeed", "", "down")).toBe("0");
    expect(stepInstructionFieldDraft("groundSpeed", "250", "up")).toBe("251");
    expect(stepInstructionFieldDraft("groundSpeed", "250", "down")).toBe("249");
    expect(stepInstructionFieldDraft("groundSpeed", "0", "down")).toBe("0");
  });

  it("steps heading by 1 within 0..360", () => {
    expect(stepInstructionFieldDraft("heading", "", "up")).toBe("1");
    expect(stepInstructionFieldDraft("heading", "", "down")).toBe("0");
    expect(stepInstructionFieldDraft("heading", "359", "up")).toBe("360");
    expect(stepInstructionFieldDraft("heading", "360", "up")).toBe("360");
    expect(stepInstructionFieldDraft("heading", "1", "down")).toBe("0");
    expect(stepInstructionFieldDraft("heading", "0", "down")).toBe("0");
  });

  it("does not step invalid drafts", () => {
    expect(stepInstructionFieldDraft("altitude", "1e3", "up")).toBeNull();
    expect(stepInstructionFieldDraft("groundSpeed", "abc", "down")).toBeNull();
    expect(stepInstructionFieldDraft("heading", "250.5", "up")).toBeNull();
  });

  it("treats surrounding whitespace as part of the same integer draft", () => {
    expect(stepInstructionFieldDraft("groundSpeed", " 250 ", "up")).toBe("251");
    expect(stepInstructionFieldDraft("altitude", "   ", "down")).toBe("0");
  });
});
