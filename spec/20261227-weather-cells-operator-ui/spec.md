# Operator ライブ気象セルパネル（Frontend）— ロードマップ 6-3（spec-115 / weather-cells-operator-ui）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、セル置換 API [20261227-weather-update-api](../20261227-weather-update-api/spec.md)（spec-107）、セル API [20261227-weather-cells-api](../20261227-weather-cells-api/spec.md)（spec-86）、気象リフレッシュ [20261227-weather-refresh](../20261227-weather-refresh/spec.md)（spec-90）
- **リポジトリ配置**: `spec/20261227-weather-cells-operator-ui/spec.md`
- **前提 main**: `695b439f2910a6a42fb0e4a6a4d9f7e0814a920e`
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator 右パネルにライブ気象セル編集 UI を追加する。既存の `PUT /api/scenario/weather`（spec-107）でセルを置換し、`GET` で初期読込・手動 REFRESH する。RadarCanvas は既存の 1 秒 `startWeatherPoll` で追従する（本 PR で RadarCanvas 非変更）。

## 背景・課題

### 現状

- セルはシナリオ load または `PUT /api/scenario/weather` で設定できる。
- Frontend は `GET` ポーリングでレーダーに描画するが、セッション中にセルを編集する Operator UI がない。

### 課題（Problem Statement）

- 訓練中に気象セルだけを触るには JSON load か外部クライアントが必要。

### なぜ今か（Motivation）

PUT API（spec-107）とレーダーポーリング（spec-90）が揃い、Frontend だけで Operator 操作面を閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API client**: `Frontend/utility/api/weather.ts` に `updateWeather(cells, externalSignal?)`。`PUT /api/scenario/weather`、ボディ `{ cells }`（`baseAltitudeFt` / `topAltitudeFt` は null/undefined のときキー省略）。`WEATHER_TIMEOUT_MS`・abort・`parseWeatherResponse` を再利用。非 2xx は JSON の `message` または `detail`（なければ `HTTP <status>`）。
2. **D2 Draft validation**: `Frontend/utility/weather/weatherCellDraft.ts` が Backend 制約をミラー（緯度 -90..90・経度 -180..180・半径 0.5..200 NM・強度 4 値・任意高度 0..60000 int・base≤top・最大 20）。`<input type="number">` 禁止。不正は `role="alert"` で送信ブロック。20 件で ADD 無効＋上限通知。
3. **D3 Operator UI**: `WeatherCellsPanel` を Operator Settings Area の `SessionRecordingPanel` 直後に配置。英語のみ。Controller に import しない。マウントで `fetchWeather`、一覧・REMOVE・REFRESH・CLEAR ALL・ADD CELL。変異は `updateWeather` 成功応答で一覧を更新し、失敗時は一覧を変えない。
4. **D4 Tests**: `weather.test.ts` / `weatherCellDraft.test.ts` / `weatherCellsPanel.test.tsx` / `operatorControlPanel.layout.test.ts`。コメント・lint 抑止なし。`npm test` / `lint` / `build` / Stryker（touched utility は Survived/NoCoverage 0）。
5. **D5 Docs**: 本 child spec、`spec/spec.md`（6-3・changelog）、`Frontend/README.md`・ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **Controller にも出す**: i18n 方針と操作権限の切り分けのため Operator のみ。
- **RadarCanvas を即時 invalidate**: 既存 1s ポールで足りる。

### トレードオフ（Trade-offs）

- **メリット**: セッションを壊さずセル編集。既存 PUT / ポールを再利用。
- **デメリット**: レーダー反映は最大約 1 秒遅延。

### 非目標（Non-goals）

- Backend / OpenAPI 変更、風プロファイル編集 UI、機体運動への気象影響

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Operator のみ配置・Controller 非 import
- [x] ADD / REMOVE / CLEAR ALL / REFRESH / 検証 / 20 件上限 / API エラー時一覧不変
- [x] Frontend `npm test` / `lint` / `build` / `test:mutation:changed`
- [x] 1440×900 の `/operator` スクリーンショット（パネル一覧とレーダー上のセル）

---

## 影響範囲

- **Frontend**: `weather.ts`、`weatherCellDraft.ts`、`weatherCellsPanel.tsx`、`app/operator/page.tsx`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: Backend、OpenAPI、`RadarCanvas`、`scenario.ts`（spec-116 並行）、Controller

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] Backend 非変更のため `./gradlew test` は回帰確認のみ（任意）
