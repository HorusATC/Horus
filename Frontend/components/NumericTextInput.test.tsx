import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NumericTextInput } from "@/components/NumericTextInput";
import { blurUntouched, expectNothingCommitted } from "@/test-utils/commit";
import { formatDisplayWholeNumber } from "@/utility/display/formatWholeNumber";
import type { NumericRule } from "@/utility/input/parseNumericText";

const S: NumericRule = { kind: "integer", min: 100, max: 45000, step: 100 };
const I: NumericRule = { kind: "integer", min: 0, max: 100 };
const D: NumericRule = { kind: "decimal", min: 0, max: 100 };

function ControlledNumeric({
  initialValue,
  rule,
  onCommit,
  format,
  onEdit,
  onInvalidChange,
  messages,
}: {
  initialValue: number;
  rule: NumericRule;
  onCommit: jest.Mock;
  format?: (value: number) => string;
  onEdit?: () => void;
  onInvalidChange?: (invalid: boolean) => void;
  messages?: React.ComponentProps<typeof NumericTextInput>["messages"];
}) {
  const [value, setValue] = useState(initialValue);
  return (
    <>
      <NumericTextInput
        rule={rule}
        value={value}
        format={format}
        onCommit={(next) => {
          onCommit(next);
          setValue(next);
        }}
        onEdit={onEdit}
        onInvalidChange={onInvalidChange}
        messages={messages}
        aria-label="numeric"
      />
      <button type="button" onClick={() => setValue(5000)}>
        set-parent-5000
      </button>
    </>
  );
}

describe("NumericTextInput", () => {
  it("uses text input with numeric or decimal inputMode and no native number constraints", () => {
    render(
      <>
        <NumericTextInput
          rule={I}
          value={10}
          onCommit={jest.fn()}
          aria-label="integer-field"
        />
        <NumericTextInput
          rule={D}
          value={1.5}
          onCommit={jest.fn()}
          aria-label="decimal-field"
        />
      </>
    );
    const integerInput = screen.getByRole("textbox", { name: "integer-field" });
    const decimalInput = screen.getByRole("textbox", { name: "decimal-field" });
    expect(integerInput).toHaveAttribute("type", "text");
    expect(integerInput).toHaveAttribute("inputMode", "numeric");
    expect(integerInput).not.toHaveAttribute("min");
    expect(integerInput).not.toHaveAttribute("max");
    expect(integerInput).not.toHaveAttribute("step");
    expect(decimalInput).toHaveAttribute("type", "text");
    expect(decimalInput).toHaveAttribute("inputMode", "decimal");
    expect(decimalInput).not.toHaveAttribute("min");
    expect(decimalInput).not.toHaveAttribute("max");
    expect(decimalInput).not.toHaveAttribute("step");
    expect(screen.queryByRole("spinbutton")).toBeNull();
  });

  it("shows the formatted value initially", () => {
    const format = (value: number) => `ft:${value}`;
    render(
      <NumericTextInput
        rule={I}
        value={42}
        format={format}
        onCommit={jest.fn()}
        aria-label="formatted"
      />
    );
    expect(screen.getByDisplayValue("ft:42")).toBeInTheDocument();
  });

  it("does not commit while typing partial values 3, 30, 300", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={1000}
        onCommit={onCommit}
        aria-label="partial"
      />
    );
    const input = screen.getByRole("textbox", { name: "partial" });
    await user.clear(input);
    await user.type(input, "3");
    await user.type(input, "0");
    await user.type(input, "0");
    expectNothingCommitted(onCommit);
  });

  it("commits a valid value once on blur and resets the buffer to format(value)", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={1000}
        onCommit={onCommit}
        aria-label="blur-commit"
      />
    );
    const input = screen.getByRole("textbox", { name: "blur-commit" });
    await user.clear(input);
    await user.type(input, "3000");
    await user.tab();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(3000);
    expect(input).toHaveValue("3000");
  });

  it("commits a valid value on Enter", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={1000}
        onCommit={onCommit}
        aria-label="enter-commit"
      />
    );
    const input = screen.getByRole("textbox", { name: "enter-commit" });
    await user.clear(input);
    await user.type(input, "3200");
    await user.keyboard("{Enter}");
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(3200);
  });

  it("does not commit on focus then blur without editing", async () => {
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={onCommit}
        aria-label="untouched"
      />
    );
    await blurUntouched(screen.getByRole("textbox", { name: "untouched" }));
    expectNothingCommitted(onCommit);
  });

  it("does not commit display-rounded text that matches the shown value", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={31000.4}
        format={formatDisplayWholeNumber}
        onCommit={onCommit}
        aria-label="display-only"
      />
    );
    const input = screen.getByRole("textbox", { name: "display-only" });
    expect(input).toHaveValue("31000");
    await user.clear(input);
    await user.type(input, "31000");
    await user.tab();
    expectNothingCommitted(onCommit);
    expect(input).toHaveValue("31000");
  });

  it("keeps invalid draft on blur without committing and marks the field invalid", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={onCommit}
        aria-label="invalid-blur"
      />
    );
    const input = screen.getByRole("textbox", { name: "invalid-blur" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expectNothingCommitted(onCommit);
    expect(input).toHaveValue("3050");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Enter a multiple of 100");
  });

  it("notifies onInvalidChange true on invalid and false on valid commit", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    const onInvalidChange = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={onCommit}
        onInvalidChange={onInvalidChange}
        aria-label="invalid-callback"
      />
    );
    const input = screen.getByRole("textbox", { name: "invalid-callback" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expect(onInvalidChange).toHaveBeenCalledWith(true);
    onInvalidChange.mockClear();
    await user.clear(input);
    await user.type(input, "3100");
    await user.tab();
    expect(onCommit).toHaveBeenCalledWith(3100);
    expect(onInvalidChange).toHaveBeenCalledWith(false);
  });

  it("clears alert and aria-invalid when editing after an invalid blur", async () => {
    const user = userEvent.setup();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        aria-label="clear-on-edit"
      />
    );
    const input = screen.getByRole("textbox", { name: "clear-on-edit" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.type(input, "1");
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("clears alert after a valid commit following invalid input", async () => {
    const user = userEvent.setup();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        aria-label="clear-on-valid"
      />
    );
    const input = screen.getByRole("textbox", { name: "clear-on-valid" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "3200");
    await user.tab();
    await waitFor(() => {
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });

  it("restores formatted value on empty blur without error or commit", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={onCommit}
        aria-label="empty-blur"
      />
    );
    const input = screen.getByRole("textbox", { name: "empty-blur" });
    await user.clear(input);
    await user.tab();
    expectNothingCommitted(onCommit);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input).toHaveValue("3000");
  });

  it("calls onEmptyCommit and keeps empty text on empty blur", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    const onEmptyCommit = jest.fn();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={onCommit}
        onEmptyCommit={onEmptyCommit}
        aria-label="empty-commit"
      />
    );
    const input = screen.getByRole("textbox", { name: "empty-commit" });
    await user.clear(input);
    await user.tab();
    expectNothingCommitted(onCommit);
    expect(onEmptyCommit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(input).toHaveValue("");
  });

  it("updates the buffer when the parent value changes while valid", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <ControlledNumeric initialValue={3000} rule={S} onCommit={onCommit} />
    );
    const input = screen.getByRole("textbox", { name: "numeric" });
    expect(input).toHaveValue("3000");
    await user.click(screen.getByRole("button", { name: "set-parent-5000" }));
    await waitFor(() => {
      expect(input).toHaveValue("5000");
    });
  });

  it("does not overwrite the draft when the parent value changes while invalid", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    render(
      <ControlledNumeric initialValue={3000} rule={S} onCommit={onCommit} />
    );
    const input = screen.getByRole("textbox", { name: "numeric" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "set-parent-5000" }));
    expect(input).toHaveValue("3050");
    expectNothingCommitted(onCommit);
  });

  it("restores formatted value and clears error on Escape", async () => {
    const user = userEvent.setup();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        aria-label="escape"
      />
    );
    const input = screen.getByRole("textbox", { name: "escape" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(input).toHaveValue("3000");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("calls onEdit on each keystroke", async () => {
    const user = userEvent.setup();
    const onEdit = jest.fn();
    render(
      <NumericTextInput
        rule={I}
        value={10}
        onCommit={jest.fn()}
        onEdit={onEdit}
        aria-label="on-edit"
      />
    );
    const input = screen.getByRole("textbox", { name: "on-edit" });
    await user.clear(input);
    await user.type(input, "12");
    expect(onEdit.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("uses custom messages and default range text when not overridden", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    const { unmount } = render(
      <NumericTextInput
        rule={I}
        value={10}
        onCommit={onCommit}
        messages={{ syntax: "custom syntax message" }}
        aria-label="custom-msg"
      />
    );
    const customInput = screen.getByRole("textbox", { name: "custom-msg" });
    await user.clear(customInput);
    await user.type(customInput, "abc");
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "custom syntax message"
    );
    unmount();
    render(
      <NumericTextInput
        rule={I}
        value={10}
        onCommit={jest.fn()}
        aria-label="default-msg"
      />
    );
    const defaultInput = screen.getByRole("textbox", { name: "default-msg" });
    await user.clear(defaultInput);
    await user.type(defaultInput, "abc");
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent("0");
    expect(screen.getByRole("alert")).toHaveTextContent("100");
  });

  it("links the alert to the input with aria-describedby when invalid", async () => {
    const user = userEvent.setup();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        aria-label="describedby"
      />
    );
    const input = screen.getByRole("textbox", { name: "describedby" });
    await user.clear(input);
    await user.type(input, "3050");
    await user.tab();
    const alert = screen.getByRole("alert");
    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(alert).toHaveAttribute("id", describedBy);
    expect(
      alert.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_PRECEDING
    ).toBeTruthy();
    expect(alert.parentElement?.className).toMatch(/\bblock\b/);
  });

  it("shows a range message for below-min and the step message only for off-step", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        messages={{ "off-step": "Altitude must be a multiple of 100 ft" }}
        aria-label="range-vs-step"
      />
    );
    const input = screen.getByRole("textbox", { name: "range-vs-step" });
    await user.clear(input);
    await user.type(input, "50");
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a whole number from 100 to 45000"
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent(
      /Altitude must be a multiple of 100 ft/i
    );
    unmount();
    render(
      <NumericTextInput
        rule={S}
        value={3000}
        onCommit={jest.fn()}
        messages={{ "off-step": "Altitude must be a multiple of 100 ft" }}
        aria-label="range-vs-step-2"
      />
    );
    const stepInput = screen.getByRole("textbox", { name: "range-vs-step-2" });
    await user.clear(stepInput);
    await user.type(stepInput, "3050");
    await user.tab();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Altitude must be a multiple of 100 ft"
    );
  });
});
