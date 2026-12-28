"use client";

import React, {
  forwardRef,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  parseNumericText,
  type NumericRule,
  type ParseNumericFailReason,
} from "@/utility/input/parseNumericText";

type NumericTextInputMessages = Partial<Record<ParseNumericFailReason, string>>;

export type NumericTextInputFlushResult =
  | { kind: "unchanged" }
  | { kind: "committed"; value: number }
  | { kind: "invalid" };

export type NumericTextInputHandle = {
  flush: () => NumericTextInputFlushResult;
};

type NumericTextInputProps = {
  rule: NumericRule;
  value: number;
  onCommit: (value: number) => void;
  format?: (value: number) => string;
  onEdit?: () => void;
  onEmptyCommit?: () => void;
  onInvalidChange?: (invalid: boolean) => void;
  onErrorMessageChange?: (message: string | null) => void;
  messages?: NumericTextInputMessages;
  "aria-label"?: string;
  id?: string;
  title?: string;
  placeholder?: string;
  className?: string;
  errorId?: string;
  hideError?: boolean;
};

function defaultMessage(
  reason: ParseNumericFailReason,
  rule: NumericRule
): string {
  switch (reason) {
    case "empty":
      return "";
    case "syntax":
      return rule.kind === "integer"
        ? `Enter a whole number from ${rule.min} to ${rule.max}`
        : `Enter a number from ${rule.min} to ${rule.max}`;
    case "not-integer":
      return `Enter a whole number from ${rule.min} to ${rule.max}`;
    case "below-min":
    case "above-max":
      return rule.kind === "integer"
        ? `Enter a whole number from ${rule.min} to ${rule.max}`
        : `Enter a number from ${rule.min} to ${rule.max}`;
    case "off-step":
      return rule.kind === "integer" && rule.step != null
        ? `Enter a multiple of ${rule.step}`
        : `Enter a whole number from ${rule.min} to ${rule.max}`;
    default: {
      const _exhaustive: never = reason;
      return _exhaustive;
    }
  }
}

export const NumericTextInput = forwardRef<
  NumericTextInputHandle,
  NumericTextInputProps
>(function NumericTextInput(
  {
    rule,
    value,
    onCommit,
    format = String,
    onEdit,
    onEmptyCommit,
    onInvalidChange,
    onErrorMessageChange,
    messages,
    id,
    title,
    placeholder,
    className,
    errorId,
    hideError = false,
    "aria-label": ariaLabel,
  },
  ref
) {
  const reactId = useId();
  const alertId = errorId ?? `${reactId}-alert`;
  const [text, setText] = useState(() => format(value));
  const [error, setError] = useState<string | null>(null);
  const invalid = error != null;
  const valueRef = useRef(value);
  const textRef = useRef(text);
  const errorRef = useRef(error);
  const onCommitRef = useRef(onCommit);
  const onEmptyCommitRef = useRef(onEmptyCommit);
  const onInvalidChangeRef = useRef(onInvalidChange);
  const onErrorMessageChangeRef = useRef(onErrorMessageChange);
  const formatRef = useRef(format);
  const ruleRef = useRef(rule);
  const messagesRef = useRef(messages);
  valueRef.current = value;
  textRef.current = text;
  errorRef.current = error;
  onCommitRef.current = onCommit;
  onEmptyCommitRef.current = onEmptyCommit;
  onInvalidChangeRef.current = onInvalidChange;
  onErrorMessageChangeRef.current = onErrorMessageChange;
  formatRef.current = format;
  ruleRef.current = rule;
  messagesRef.current = messages;

  useEffect(() => {
    onErrorMessageChangeRef.current?.(error);
  }, [error]);

  useEffect(() => {
    if (errorRef.current != null) {
      return;
    }
    setText(format(value));
  }, [value, format]);

  const messageFor = (reason: ParseNumericFailReason): string =>
    messagesRef.current?.[reason] ?? defaultMessage(reason, ruleRef.current);

  const clearError = () => {
    if (errorRef.current != null) {
      errorRef.current = null;
      setError(null);
      onInvalidChangeRef.current?.(false);
    }
  };

  const tryCommit = (): NumericTextInputFlushResult => {
    const formatted = formatRef.current(valueRef.current);
    const currentText = textRef.current;
    if (currentText === formatted) {
      clearError();
      return { kind: "unchanged" };
    }
    const result = parseNumericText(currentText, ruleRef.current);
    if (!result.ok) {
      if (result.reason === "empty") {
        if (onEmptyCommitRef.current !== undefined) {
          textRef.current = "";
          setText("");
          clearError();
          onEmptyCommitRef.current();
          return { kind: "unchanged" };
        }
        setText(formatted);
        textRef.current = formatted;
        clearError();
        return { kind: "unchanged" };
      }
      const message = messageFor(result.reason);
      errorRef.current = message;
      setError(message);
      onInvalidChangeRef.current?.(true);
      return { kind: "invalid" };
    }
    clearError();
    const committedText = formatRef.current(result.value);
    textRef.current = committedText;
    setText(committedText);
    onCommitRef.current(result.value);
    return { kind: "committed", value: result.value };
  };

  const tryCommitRef = useRef(tryCommit);
  tryCommitRef.current = tryCommit;
  useImperativeHandle(
    ref,
    () => ({
      flush: () => tryCommitRef.current(),
    }),
    []
  );

  return (
    <div className="block min-w-0">
      <input
        type="text"
        inputMode={rule.kind === "integer" ? "numeric" : "decimal"}
        id={id}
        title={title}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? alertId : undefined}
        value={text}
        className={className}
        onChange={(event) => {
          const next = event.target.value;
          textRef.current = next;
          setText(next);
          clearError();
          onEdit?.();
        }}
        onBlur={() => {
          tryCommit();
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            tryCommit();
            return;
          }
          if (event.key === "Escape") {
            event.preventDefault();
            setText(formatRef.current(valueRef.current));
            clearError();
          }
        }}
      />
      {error != null && !hideError && (
        <p
          id={alertId}
          className="mt-1 block w-full break-words text-xs text-atc-danger"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
});
