---
code:
  - Frontend/app/flight-plan-setup/page.tsx
  - Frontend/components/flight-plan-setup/
  - Frontend/utility/flightPlanSetup/
  - Frontend/utility/api/scenario.ts
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/FlightPlanController.java
tests:
  - Frontend/app/flight-plan-setup/page.test.tsx
  - Frontend/components/flight-plan-setup/AddAircraftForm.test.tsx
  - Frontend/components/flight-plan-setup/AircraftRouteEditor.test.tsx
  - Frontend/components/flight-plan-setup/FlightPlanSetupHeader.test.tsx
spec:
  - spec/20261017-flight-plan-setup-ux/spec.md
  - spec/20261227-i18n-flight-plan-setup/spec.md
drive: .cursor/skills/verify-horus/drive/flight-plan-setup.mjs
---

# フライトプラン設定

Flight Plan Setup で複数機の計画を作り、「シミュレーション開始 / Start simulation」で Backend のシナリオを置き換える。画面は ja/en を切り替えられる。

## Sub-features

- `language-switch` 既定は ja。EN を押すと見出しと開始ボタンが英語になり、Controller / Operator のリンクは両言語で英語のまま。
- `plan-lists-routes` 「経路付きサンプル / Sample with routes」で 28 機が並び、JAL101 に経路の fix が並ぶ。
- `start-replaces-scenario` 「シミュレーション開始 / Start simulation」で Backend の機が元の 3 機から計画の 28 機に置き換わる。
- `route-reaches-backend` 位置 API の JAL101 に計画した fix `ISPUM` が含まれる。

## How to get to it (user POV)

- トップ `/` の「FLIGHT PLAN SETUP」リンク、または `/flight-plan-setup`。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive flight-plan-setup`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/flight-plan-setup/` に残る。
- 証拠: `spec111-fps-ja.png` と `spec111-fps-en.png`（経路付きサンプル読込後、JAL101 を選択して経路編集欄が見える状態。EN 側はステータス行も英語）、`plan.png`。
- 前提のシナリオは「START TOKYO APPROACH SAMPLE」（3 機）。

## Gotchas

- 「Haneda サンプル / Haneda sample」は経路なし、「経路付きサンプル / Sample with routes」は経路あり。経路を確かめるのは後者。
- 開始すると `/operator` へ遷移する。
- 初回描画は常に `ja`。ボタンは ja/en 両方の名前で探す。
