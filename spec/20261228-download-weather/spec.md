# Operator 現行気象の JSON ダウンロード（Frontend）— ロードマップ 6-3（spec-132 / download-weather）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-28
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、Operator WEATHER CELLS [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）、ドリフト一貫性 [20261227-weather-cells-drift-consistency](../20261227-weather-cells-drift-consistency/spec.md)（spec-122）、FPS WEATHER [20261227-fps-weather-authoring](../20261227-fps-weather-authoring/spec.md)（spec-126）、ライブ風 [20261228-live-wind-profile](../20261228-live-wind-profile/spec.md)（spec-127）
- **リポジトリ配置**: `spec/20261228-download-weather/spec.md`
- **前提 main**: `f180f234c0a18e8469fab8ac9ac7de614143d6ba`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型非変更。

## 概要

Operator の WEATHER CELLS パネルに `DOWNLOAD WEATHER` を追加し、クリック時点の現行気象（移流後セル座標＋風プロファイル）をシナリオ `weather` ブロックと同形の JSON として保存する。教官がセッション中に整えた気象をシナリオへ再利用できる。

## 背景・課題

### 現状

- Operator は WEATHER CELLS / WIND PROFILE でライブ気象を変えられる。
- `GET /api/scenario/weather` は移流後セルと風プロファイルを返す。
- 結果をシナリオ JSON として保存する UI がない。

### 課題（Problem Statement）

- セッション中に整えた気象を、シナリオへ戻す手段がない。

### なぜ今か（Motivation）

セル編集・ドリフト・ライブ風・FPS `weather` オーサリングが揃い、Frontend だけで「現行状態の export」を閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API & data**: Backend / OpenAPI 非変更。クリック時に既存 `fetchWeather` で fresh GET（ポールキャッシュ不可）。出力は `{ "weather": { "cells": [...], "windProfile": [...] } }`。`weather` のキー名・形は Flight Plan Setup export / `POST /api/scenario/load` が受け入れるシナリオ JSON の `weather` ブロックと同一。セルは `weatherCellRequestBody` でシリアライズ（欠如ドリフト・高度はキー省略）。`windProfile` は空／欠如ならキー省略。セルは現行（移流後）座標。空気象は `{ "weather": { "cells": [] } }`（FPS はシナリオ全体から `weather` キー自体を落とすが、本ダウンロードは常に `weather` ラッパを出す）。ファイル名はセッションダウンロードと同じ壁時計 UTC スタンプ形式: `horus-weather-yyyyMMddTHHmmssZ.json`（sim 時刻は使わない。セッション `startedAtFilenameStamp` と揃える）。
2. **D2 UI**: WEATHER CELLS ヘッダに英語 `DOWNLOAD WEATHER`（REFRESH と同系の secondary）。フライト中は disabled。失敗は既存 `actionError` 表示（`weatherCellsLoadErrorMessage`）。`app/operator/page.tsx` は変更しない。
3. **D3 Edge**: 気象なし → `{ "weather": { "cells": [] } }`。GET 失敗 → エラー表示・ダウンロードなし。非有限値の追加防御はしない（`parseWeatherResponse` 済み）。
4. **D4 Tests & style**: 純シリアライザの Jest（ドリフト有無・空プロファイル省略・順序保持）。パネルのクリックで `downloadBlob`・ファイル名・JSON・in-flight disabled・エラー経路。シリアライズ結果を `assertWeather` で round-trip。新規コメント禁止。Frontend ゲート一式。ローカル Stryker は回さない。スクリーンショット `spec132-download-weather.png`（1440×900、tokyo-weather 読込後の Operator）。
5. **D5 Docs**: 本 child spec、`spec/spec.md` 6-3 行＋changelog、`Frontend/README.md` Operator weather 段落、ルート `README.md`。`/help` は本 PR 対象外。

### 検討した他案（Alternatives Considered）

- **sim 時刻 HHMMSS をファイル名に使う**: セッション summary 追加取得が要るため不採用。壁時計 UTC をセッションダウンロードと揃える。
- **Backend 専用 export API**: 既存 GET で足りるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 教官がライブ気象をシナリオへ再利用できる。Backend 非変更。
- **デメリット**: ダウンロード単体は機体・ATIS を含まない（`weather` だけ）。シナリオへ載せるには FPS Import か手結合が必要。

### 非目標（Non-goals）

- Backend / OpenAPI、`/help`、SESSION RECORDING 周辺、シナリオ全体の一括 export

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Frontend `npm test` / lint / typecheck / knip / format:check / build
- [x] Backend `./gradlew test`（回帰・非変更）
- [x] スクリーンショット artifacts（`/opt/cursor/artifacts/` と `/cursor/stores/bot/artifacts/`）

---

## 影響範囲

- **Frontend**: `utility/weather/weatherDownload.ts`（新規）、`weatherCellsPanel.tsx`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: `Backend/**`、OpenAPI、生成型、`app/operator/page.tsx`、SESSION RECORDING 系、`/help`

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run format:check && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] Operator 1440×900 で WEATHER CELLS ヘッダに `DOWNLOAD WEATHER` が見えること（`spec132-download-weather.png`）
