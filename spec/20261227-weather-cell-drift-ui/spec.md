# Operator 気象セル・ドリフト UI（Frontend）— ロードマップ 6-3（spec-117b / weather-cell-drift-ui）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、ドリフト API [20261227-weather-cell-drift-api](../20261227-weather-cell-drift-api/spec.md)（spec-117a）、Operator セルパネル [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）、Import 検証 [20261227-scenario-weather-autospawn-validation](../20261227-scenario-weather-autospawn-validation/spec.md)（spec-116）
- **リポジトリ配置**: `spec/20261227-weather-cell-drift-ui/spec.md`
- **前提 main**: `599e4ea473517532cedd55629e04f6ad0770084c`
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator の WEATHER CELLS パネルに任意のドリフト入力（速度 kt・真方位進行方向）を追加する。シナリオ Import の `assertWeather` も同じ境界・ペアリング規則を受け入れる。既存の静止セルはキー省略のまま互換。

## 背景・課題

### 現状

- Backend は `driftSpeedKt` / `driftHeadingDeg` を load / PUT / GET で扱える（spec-117a）。
- Operator パネルと `assertWeather` はドリフト欄を知らない。

### 課題（Problem Statement）

- セッション中にドリフト付きセルを UI から追加・維持できない。
- Import がドリフト付きシナリオ JSON を拒否する。

### なぜ今か（Motivation）

ドリフト API と生成型が main に入った。Frontend だけで操作面と Import を閉じられる。

---

## 方針

### 決定方針（Decision）

1. **Draft / Panel**: `weatherCellDraft` と `WeatherCellsPanel` に任意 `DRIFT SPEED (KT)` / `DRIFT HDG (DEG)`（`type="text"` `inputMode="decimal"`）。範囲 0..150 / 0..360。speed>0 なら heading 必須、heading ありなら speed 必須、speed 0＋heading は許可。両方空欄はキー省略。一覧は例 `drift 25 kt / 090`。REMOVE / ADD の PUT は既存セルのドリフトを保持。
2. **API client**: `WeatherCell` / `weatherCellRequestBody` / `parseWeatherResponse` がドリフトを往復。null/省略はキー省略。
3. **Import**: `assertWeather` が同じ範囲・ペアリングをミラーし、Backend より厳しくしない。
4. **Panel nits**: ヘッダ `flex-wrap` で CLEAR ALL のはみ出し防止、`mutationEpochRef` 削除、`operatorWeatherErrorText` 削除、読込失敗の HTTP 0 フォールバックを `Failed to load weather cells` に置換。
5. **Tests / Docs**: Jest（境界・整形・保持・表示・Import・nit 回帰）、本 spec、`spec/spec.md`、README。

### 検討した他案（Alternatives Considered）

- **Backend 再検証のみ**: Import / 下書きで先に止めないと操作体験が悪い。
- **type="number"**: リポジトリ方針で禁止。

### トレードオフ（Trade-offs）

- **メリット**: 静止シナリオ互換のままドリフト訓練が可能。
- **デメリット**: レーダー反映は既存 1s ポール遅延のまま。

### 非目標（Non-goals）

- Backend / OpenAPI 変更、風プロファイル編集、セルの機体力学影響

---

## 完了条件（Success Criteria）

- [x] ドリフト入力・検証・PUT 往復・一覧表示・Import 検証
- [x] Panel nits a–d
- [x] Frontend `npm test` / `lint` / `build`
- [x] 1440×900 `/operator` スクリーンショット（ドリフト入力と CLEAR ALL が枠内、セル移流が見える）

---

## 影響範囲

- **Frontend**: `weather.ts`、`weatherCellDraft.ts`、`weatherCellsPanel.tsx`、`scenario.ts`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: Backend、OpenAPI、`RadarCanvas`、サンプルシナリオ本文

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run build`
- [x] Backend 非変更のため `./gradlew test` は回帰確認
