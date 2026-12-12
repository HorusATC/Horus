---
code:
  - Frontend/app/operator/page.tsx
  - Frontend/components/controlAircraft.tsx
  - Frontend/components/selectedCallsignDisplay.tsx
  - Frontend/utility/api/controlAircraft.ts
  - Frontend/app/api/aircraft/control/[callsign]/route.ts
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/ControlAircraftService.java
tests:
  - Frontend/components/controlAircraftApply.test.tsx
  - Frontend/utility/api/controlAircraft.test.ts
  - Frontend/components/selectedCallsignDisplay.test.tsx
spec:
  - spec/20261129-instruction-input-integers/spec.md
  - spec/20261129-altitude-input-100ft/spec.md
  - spec/20261017-indicated-airspeed-instruction/spec.md
drive: .cursor/skills/verify-horus/drive/operator-instruction.mjs
---

# Operator の指示入力（高度・速度・針路）

Operator 画面でレーダー上の機を選び、高度・速度・針路を入力して実行すると、Backend の指示値が変わり機が旋回する。

## Sub-features

- `select-aircraft` レーダーの機をクリックすると、選択コールサインが表示される。
- `panel-prefilled-from-api` 選択した機の入力欄に、現在の指示高度・指示速度が入る。
- `execute-updates-instruction` EXECUTE COMMAND で位置 API の `instructedVector` が入力値になる。
- `heading-turns-toward-instruction` シミュレーション再開後、針路が指示針路へ近づく。

## How to get to it (user POV)

- `/operator` を開き、レーダー上の機をクリックし、右パネルに入力して「EXECUTE COMMAND」を押す。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive operator-instruction`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/operator-instruction/` に残る。
- 証拠: `before-execute.png`、`after-execute.png`、`turning.png`。
- 対象は JAL505（既定サンプルで単独の位置にいる）。重なった機は先頭の 1 機しか選べない。

## Gotchas

- 選択は `data-testid="selected-callsign"` の表示で確認する。キャンバスは DOM でないので、グリッドを走査してクリックする（約 8 秒）。
- 入力は `getByRole("textbox", { name, exact: true })`。`Altitude` を部分一致にすると 3 要素に当たる。
- 実行前に PAUSE する。動く機は走査中に位置がずれる。
