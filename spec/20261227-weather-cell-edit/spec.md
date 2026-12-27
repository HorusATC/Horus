# Operator WEATHER CELLS 行安定化とインプレース EDIT（Frontend）— ロードマップ 6-3（spec-125 / weather-cell-edit）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）、ドリフト一貫性 [20261227-weather-cells-drift-consistency](../20261227-weather-cells-drift-consistency/spec.md)（spec-122）、Operator パネル [20261227-weather-cells-operator-ui](../20261227-weather-cells-operator-ui/spec.md)（spec-115）
- **リポジトリ配置**: `spec/20261227-weather-cell-edit/spec.md`
- **前提 main**: `e3ba5e8f1f967b06845d9737e10364993e5b3d60`（spec-122 / #254）
- **スロット**: Frontend のみ。Backend / OpenAPI 非変更。

## 概要

Operator の WEATHER CELLS 一覧が 1 秒ポールで移流座標を取り込むと、行 `key` に緯度経度が含まれているためドリフト中セルの行と REMOVE が毎秒アンマウントされ、フォーカス喪失とクリック取りこぼしが起きる。行キーを list index のみにし、既存セルを巻き戻さずその場で直す EDIT（SAVE / CANCEL）を追加する。

## 背景・課題

### 現状

- 行 `key` が `latitude,longitude,radius,intensity,index` で、ポール更新のたびにドリフト中セルのキーが変わる。
- 変更手段は REMOVE 後の ADD のみで、移流後座標の手入力とリスト末尾への再追加が必要。

### 課題（Problem Statement）

- ドリフト中セルの REMOVE / EDIT フォーカスが 1 秒以上保てない。ポールをまたぐクリックが失われる。
- 強度・半径・高度帯・ドリフトだけ変えたいときも座標を巻き戻しやすい。

### なぜ今か（Motivation）

spec-122 の 1 s ポール導入後に顕在化した回帰。Frontend のみで閉じられ、OpenAPI レーンと独立。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API / identity**: 既存 `fetchWeather` / `updateWeather` のみ。セル ID なし。行 `key` は list index（`weather-cells-row-${index}`）。Operator のみ。
2. **D2 EDIT**: 行ごとに EDIT。同一の 8 フィールドを prefills（座標は `String(value)`）。同時編集は 1 行。ポールは一覧テキストのみ更新し editor を上書きしない。SAVE は検証 → GET fresh → 座標テキスト未変更なら fresh 座標を採用 → 当該 index を置換して PUT。CANCEL は無通信。REMOVE（編集中行）/ CLEAR ALL で editor を閉じる。
3. **D3 Edge**: ポール中も editor は維持。ロック中ポールは既存 generation ガード。キーボードの REMOVE / EDIT フォーカスはポール後も同一 DOM。
4. **D4 Tests / style**: コメント・lint 抑止なし。Jest fake timers。Stryker 変更行 0 Survived / 0 NoCoverage。スクリーンショット 1440×900。
5. **D5 Docs**: 本 child spec、`spec/spec.md`、`Frontend/README.md`、ルート `README.md`。

### 検討した他案（Alternatives Considered）

- **Backend セル ID / 部分更新**: OpenAPI レーンが必要で過剰。index 安定で足りる。
- **EDIT なしで key のみ修正**: フォーカス問題は直るが、ドリフト中セルの属性変更 UX が残る。

### トレードオフ（Trade-offs）

- **メリット**: ドリフト中でも REMOVE クリックとフォーカスが安定。EDIT で移流座標を維持したまま属性変更。
- **デメリット**: パネル状態（editor）が増える。SAVE は ADD/REMOVE と同様に GET+PUT。

### 非目標（Non-goals）

- Backend / OpenAPI、風プロファイル live 編集、Flight Plan Setup 気象オーサリング、help / サンプル / i18n（並行 lane）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] ドリフトポール後も REMOVE / EDIT が同一 DOM・フォーカス維持
- [x] EDIT SAVE が fresh 座標を保持（座標テキスト未変更時）し index を維持
- [x] 既存 #254 ポール / race テストが継続 PASS
- [x] Frontend `npm test` / `lint` / `typecheck` / `knip` / `build` / `format:check` / `test:mutation:changed`
- [x] 1440×900 `/operator` スクリーンショット

---

## 影響範囲

- **Frontend**: `weatherCellsPanel.tsx`、`weatherCellDraft.ts`、`weatherCellMutation.ts`、関連テスト、README
- **spec**: 本ファイル、`spec/spec.md`（6-3・changelog）
- **触れない**: Backend、OpenAPI、`api.generated.ts`、`utility/i18n/messages.ts`、`helpSections.ts`、helpGuide テスト、tokyo-weather-scenario、sampleScenarios テスト（spec-124）

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run typecheck && npm run knip && npm run build && npm run format:check`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`
- [x] Backend / OpenAPI 非変更
