import { useState } from "react";
import { render, screen } from "@testing-library/react";
import { blurUntouched, expectNothingCommitted } from "./commit";

/** Commits the current value on every blur — used to prove blurUntouched fires blur. */
function CommitOnBlurInput({
  onCommit,
}: {
  onCommit: (value: string) => void;
}) {
  const [value, setValue] = useState("31000");
  return (
    <input
      aria-label="demo"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => {
        onCommit(value);
      }}
    />
  );
}

describe("test-utils/commit", () => {
  it("blurUntouched performs focus then blur (commit-on-blur fires once)", async () => {
    const onCommit = jest.fn();
    render(<CommitOnBlurInput onCommit={onCommit} />);
    await blurUntouched(screen.getByRole("textbox", { name: "demo" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith("31000");
  });

  it("expectNothingCommitted throws when a spy was called", () => {
    const spy = jest.fn();
    spy("committed");
    expect(() => expectNothingCommitted(spy)).toThrow();
  });

  it("expectNothingCommitted passes when no spy was called", () => {
    const spy = jest.fn();
    expectNothingCommitted(spy);
  });
});
