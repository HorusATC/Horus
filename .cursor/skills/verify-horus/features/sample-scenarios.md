---
code:
  - Frontend/app/page.tsx
  - Frontend/utility/scenario/sampleScenarios.ts
  - Frontend/data/quickstartArrivalSample.ts
  - Frontend/utility/api/backendRewrites.mjs
  - Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/ScenarioController.java
tests:
  - Frontend/app/homePage.test.tsx
  - Frontend/utility/scenario/sampleScenarios.test.ts
  - Frontend/data/quickstartArrivalSample.test.ts
spec:
  - spec/20261206-sample-scenario-catalog/spec.md
  - spec/20261122-local-quickstart/spec.md
  - spec/20261123-star-quickstart-scenario/spec.md
drive: .cursor/skills/verify-horus/drive/sample-scenarios.mjs
---

# サンプルシナリオの開始

トップページのボタンまたは JSON ファイルでシナリオを読み込み、Backend に航空機が入って動き出す。

## Sub-features

- `samples-listed` START ボタンが 5 つと JSON ファイル入力が 1 つある。
- `sample-count-matches-label` 各ボタン横の「N aircraft」/「N 機」と、押した後の位置 API の機数が一致する。
- `arrival-atis-runway` 既定サンプルの RJTT 使用滑走路が 34L。
- `positions-move` 既定サンプルの開始後、機の位置が動く。
- `json-upload` `LOAD SCENARIO JSON FILE` で出発サンプル JSON を読み込むと 1 機になる。

## How to get to it (user POV)

- トップ `/` の「START …」ボタンを押す（押すと `/controller` へ遷移）。
- トップ `/` の「LOAD SCENARIO JSON FILE」でファイルを選ぶ。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive sample-scenarios`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/sample-scenarios/` に残る。
- 証拠: `home.png`（ボタン一覧）、`arrival-controller.png`、`after-upload.png`。

## Gotchas

- ボタンは hydration 後でないと反応しない。`networkidle` を待ってから押す。
- 読み込みは前のシナリオを置き換える。他機能の drive は、必ず自分の先頭でシナリオを読み込む。
