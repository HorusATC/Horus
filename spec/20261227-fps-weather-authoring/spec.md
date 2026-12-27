# Flight Plan Setup 気象オーサリング（Frontend）— ロードマップ 6-3（spec-126 / fps-weather-authoring）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、Import 検証 [20261227-scenario-weather-autospawn-validation](../20261227-scenario-weather-autospawn-validation/spec.md)、Operator セルパネル [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md) / ドリフト UI [20261227-weather-cell-drift-ui](../20261227-weather-cell-drift-ui/spec.md)（並行 spec-125 とファイル分離）
- **リポジトリ配置**: `spec/20261227-fps-weather-authoring/spec.md`
- **前提 main**: `16df974d8c90dd02f14c2b1b93acb7d207cfec11`
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。既存 `POST /api/scenario/load` で送る。

## 概要

Flight Plan Setup（`/flight-plan-setup`）に WEATHER セクションを追加し、`scenario.weather`（cells・任意 drift・windProfile）を GUI で編集できるようにする。手書き JSON なしで import / export / load に載せる。

## 背景・課題

### 現状

- FPS は import/export で `weather` を `...prev` 経由で保持できるが、編集 UI がない。
- Import 検証は `utility/api/scenario.ts` の `assertWeather` が境界を持つ。

### 課題（Problem Statement）

- 教官がセル・ドリフト・風プロファイルをシナリオに載せるには JSON 手書きが必要。

### なぜ今か（Motivation）

Backend の weather / windProfile / drift 契約と Import 検証が揃っている。Frontend だけでオーサリング面を閉じられる。

---

## 方針

### 決定方針（Decision）

1. **UI（D1）**: FPS に WEATHER セクション。サブリスト (a) WEATHER CELLS（ADD / EDIT インライン / REMOVE。緯度・経度・半径 NM・強度・base/top ft・任意 drift speed/heading）(b) WIND PROFILE（高度・方位・速度。ADD/EDIT/REMOVE。高度昇順ソート）。行 React key は安定 ID（編集値から導出しない）。
2. **検証（D2）**: 不正入力は行コミット不可・インライン localized エラー。`scenario.ts` の既存限界を共有する純関数を使い、limits を二重定義しない。export/import は正確に往復。
3. **互換（D3）**: weather 無しシナリオは今日と同じバイト列（空の `weather` キーを足さない）。最後の cell と level を消すと、他フィールドが無い限り `weather` キーも消える。import した weather は他の FPS 編集でも保持。
4. **範囲（D4）**: プレビュー地図へのセル描画なし。`weatherCellDraft.ts` / `weatherCellsPanel.tsx` は触らない（spec-125）。新規は `WeatherEditor.tsx` と `scenarioWeatherDraft.ts`。入力は `type="text"` + `inputMode`。
5. **i18n / docs（D5）**: 新文字列は `fps.*`。本 spec・`spec/spec.md`・README 追記。スクリーンショット 1440×900。

### 検討した他案（Alternatives Considered）

- **Operator パネル流用**: FPS のシナリオ編集モデルと合わず、並行 PR と衝突する。
- **type="number"**: リポジトリ方針で禁止。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ JSON を触らずに気象付き訓練を組み立てられる。
- **デメリット**: 地図プレビューは後続。

### 非目標（Non-goals）

- Backend / OpenAPI 変更、レーダープレビュー描画、Operator パネル改修

---

## 完了条件（Success Criteria）

- [x] WEATHER CELLS / WIND PROFILE の ADD・EDIT・REMOVE と検証
- [x] weather 無しは byte-for-byte、空除去、import 保持
- [x] Jest（editor / draft / page）と mutation CI
- [x] Frontend format/lint/typecheck/knip/test/build、Backend `./gradlew test`
- [x] 1440×900 スクリーンショット（2 cells・1 drift・2 wind levels）

---

## 影響範囲

- **Frontend**: `flight-plan-setup/page.tsx`、`WeatherEditor.tsx`、`scenarioWeatherDraft.ts`、`scenario.ts`（共有検証の抽出）、`messages.ts`、テスト
- **spec / README**: 本ファイル、`spec/spec.md`、`README.md`、`Frontend/README.md`
- **触れない**: Backend、OpenAPI、`weatherCellDraft.ts`、`weatherCellsPanel.tsx`

---

## 検証

- [x] `cd Frontend && npm run format:check && npm run lint && npm run typecheck && npm run knip && npm test && npm run build`
- [x] `cd Backend && ./gradlew test`
- [x] スクリーンショット目視
