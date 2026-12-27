"use client";
import React, { useId, useState } from "react";
import { useDisplayRange } from "@/context/displayRangeContext";
import { NumericTextInput } from "@/components/NumericTextInput";
import { numericFieldRules } from "@/utility/input/numericFieldRules";

const DisplayRangeSetting = ({ embedded = false }: { embedded?: boolean }) => {
  const { displayRange, setDisplayRange } = useDisplayRange();
  const rule = numericFieldRules.displayRangeKm;
  const errorId = useId();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const content = (
    <>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="displayRange"
            className="shrink-0 font-bold text-atc-text font-mono tracking-wider text-xs"
          >
            DISPLAY RANGE:
          </label>
          <div className="flex items-center space-x-2">
            <NumericTextInput
              id="displayRange"
              rule={rule}
              value={displayRange.range}
              onCommit={(range) => {
                setDisplayRange((prevRange) => ({
                  ...prevRange,
                  range,
                }));
              }}
              hideError
              errorId={errorId}
              onErrorMessageChange={setErrorMessage}
              className="w-16 px-2 py-1 bg-atc-surface-elevated border border-atc-border rounded
                         text-atc-text text-center font-mono text-xs
                         focus:outline-none focus:border-atc-accent
                         hover:border-atc-text-muted"
            />
            <span className="text-atc-text-muted font-mono text-xs tracking-wider">
              km
            </span>
          </div>
        </div>
        {errorMessage != null && errorMessage !== "" && (
          <p
            id={errorId}
            role="alert"
            className="w-full break-words text-xs text-atc-danger"
          >
            {errorMessage}
          </p>
        )}
      </div>

      <div className="mt-2 flex justify-between text-xs font-mono text-atc-text-muted">
        <span>{rule.min}km</span>
        <span className="text-atc-text">Current: {displayRange.range}km</span>
        <span>{rule.max}km</span>
      </div>

      <div className="mt-1 w-full bg-atc-surface-elevated rounded-full h-1">
        <div
          className="bg-atc-accent h-1 rounded-full transition-all duration-200"
          style={{
            width: `${((displayRange.range - rule.min) / (rule.max - rule.min)) * 100}%`,
          }}
        />
      </div>
    </>
  );

  if (embedded) {
    return content;
  }
  return (
    <div className="bg-atc-surface border border-atc-border rounded-lg p-3 mb-3">
      {content}
    </div>
  );
};

export default DisplayRangeSetting;
