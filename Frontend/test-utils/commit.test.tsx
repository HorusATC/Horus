import { render, screen } from "@testing-library/react";
import { blurUntouched, expectNothingCommitted } from "./commit";

describe("test-utils/commit", () => {
  it("blurUntouched focuses then blurs without committing", async () => {
    const onCommit = jest.fn();
    render(
      <input
        aria-label="demo"
        defaultValue="31000"
        onBlur={() => {
          /* untouched blur must not call onCommit */
        }}
        onChange={() => {
          onCommit();
        }}
      />
    );
    await blurUntouched(screen.getByRole("textbox", { name: "demo" }));
    expectNothingCommitted(onCommit);
  });
});
