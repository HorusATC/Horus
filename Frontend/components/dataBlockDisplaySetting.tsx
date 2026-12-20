"use client";
import React from "react";
import CollapsiblePanel from "@/components/ui/collapsiblePanel";
import { useDataBlockDisplaySetting } from "@/context/dataBlockDisplaySettingContext";
import type { EtaTimeZone } from "@/types/dataBlockDisplaySetting";

type DataBlockDisplaySettingPanelProps = {
  /** Operator 画面では管制クリアランスメモ行は描画しない（spec: 管制側の状況認識用）。 */
  variant?: "controller" | "operator";
};

const ETA_TIME_ZONES: EtaTimeZone[] = ["UTC", "JST"];

const DataBlockDisplaySetting = ({
  variant = "controller",
}: DataBlockDisplaySettingPanelProps) => {
  const { dataBlockDisplaySetting, setDataBlockDisplaySetting } =
    useDataBlockDisplaySetting();

  const activeItems: string[] = [];
  if (dataBlockDisplaySetting.aircraftType) activeItems.push("機種");
  if (dataBlockDisplaySetting.eta) {
    activeItems.push(`ETA (${dataBlockDisplaySetting.etaTimeZone})`);
  }
  if (variant === "controller" && dataBlockDisplaySetting.atcClearanceMemo)
    activeItems.push("管制メモ");
  if (dataBlockDisplaySetting.squawk) activeItems.push("スクオーク");

  const summary =
    activeItems.length > 0 ? activeItems.join(", ") : "追加項目なし";

  return (
    <CollapsiblePanel title="データブロック" summary={summary}>
      <div className="space-y-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={dataBlockDisplaySetting.aircraftType}
            onChange={(e) =>
              setDataBlockDisplaySetting((prev) => ({
                ...prev,
                aircraftType: e.target.checked,
              }))
            }
            className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
          />
          <span className="text-atc-text text-xs">機種</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={dataBlockDisplaySetting.eta}
            onChange={(e) =>
              setDataBlockDisplaySetting((prev) => ({
                ...prev,
                eta: e.target.checked,
              }))
            }
            className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
          />
          <span className="text-atc-text text-xs">ETA</span>
        </label>
        <div
          role="radiogroup"
          aria-label="ETA タイムゾーン"
          className="ml-6 flex gap-1 rounded border border-atc-border p-0.5"
        >
          {ETA_TIME_ZONES.map((tz) => {
            const checked = dataBlockDisplaySetting.etaTimeZone === tz;
            const disabled = !dataBlockDisplaySetting.eta;
            return (
              <button
                key={tz}
                type="button"
                role="radio"
                aria-checked={checked}
                disabled={disabled}
                onClick={() =>
                  setDataBlockDisplaySetting((prev) => ({
                    ...prev,
                    etaTimeZone: tz,
                  }))
                }
                className={`flex-1 px-2 py-1 text-xs font-mono rounded ${
                  checked
                    ? "bg-atc-accent text-white"
                    : "text-atc-text-muted hover:text-atc-text"
                } disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-atc-text-muted`}
              >
                {tz}
              </button>
            );
          })}
        </div>
        {variant === "controller" && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={dataBlockDisplaySetting.atcClearanceMemo}
              onChange={(e) =>
                setDataBlockDisplaySetting((prev) => ({
                  ...prev,
                  atcClearanceMemo: e.target.checked,
                }))
              }
              className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
            />
            <span className="text-atc-text text-xs">
              管制クリアランスメモ行
            </span>
          </label>
        )}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={dataBlockDisplaySetting.squawk}
            onChange={(e) =>
              setDataBlockDisplaySetting((prev) => ({
                ...prev,
                squawk: e.target.checked,
              }))
            }
            className="rounded border-atc-border bg-atc-surface-elevated text-atc-accent focus:ring-atc-accent"
          />
          <span className="text-atc-text text-xs">スクオーク</span>
        </label>
      </div>
    </CollapsiblePanel>
  );
};

export default DataBlockDisplaySetting;
