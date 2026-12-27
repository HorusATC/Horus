# Controller / Operator 表示設定ラベル英語化 — spec-123

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) Phase 2（表示設定 UI）、i18n 方針 [20261227-i18n-usage-guide](../20261227-i18n-usage-guide/spec.md) / [20261227-i18n-flight-plan-setup](../20261227-i18n-flight-plan-setup/spec.md)
- **リポジトリ配置**: `spec/20261227-controller-operator-english-labels/spec.md`
- **前提 main**: `dd538908cf7605dee2b9b38e6506dbfc1865537f` 以降（実装ブランチは当時の `origin/main`）
- **スロット**: Frontend のみ。Backend / OpenAPI / `api.generated.ts` は非変更。並行レーン `weatherCellsPanel.tsx`（spec-122）は非接触。

## 概要

Controller / Operator のレーダー表示設定・データブロック設定・位置途絶バナー・RECORD ボタンに残っていたハードコード日本語 UI ラベルを、既存コンソール英語スタイルへ置換する。テキストのみ。i18n 辞書は使わない。

## 背景・課題

### 現状

- トップ・`/help`・Flight Plan Setup は ja/en。Controller / Operator は英語コンソール方針だが、右パネル設定に日本語が残っていた（例: `レーダー表示`、`データブロック`、`気象セル`）。

### 課題（Problem Statement）

- 実 ATC コンソールに寄せた英語 UI と混在し、訓練画面の一貫性が落ちる。

### なぜ今か（Motivation）

- PdM が 2026-12-27 に Controller / Operator を英語固定と決定。気象アラートバナー（spec-120）後も設定パネルに日本語が残っていた。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 言語境界**: Controller / Operator（レーダーと全パネル）は英語のまま。ローカライズ対象はトップ・`/help`・Flight Plan Setup のみ。
2. **D2 置換範囲**: 設定パネル・要約・バナー副文・`RECORD (記録)` などハードコード日本語 UI 文字列を簡潔な英語へ。隣ラベルが大文字なら大文字（例: `RADAR DISPLAY`、`DATA BLOCK`、`RANGE RINGS`、`TRACK HISTORY`、`VELOCITY VECTOR LOOKAHEAD`、`WEATHER CELLS`、`POSITION DATA LOST · SHOWING LAST RECEIVED`）。挙動・レイアウトは文言幅以外変更しない。i18n 辞書は追加しない。
3. **D3 MSAW 維持**: MSAW バナーの日本語通報用語行（`utility/aircraft/msawAlert.ts` / `msawAlertBanner.tsx`）は変更しない。
4. **D4 ヘルプ引用**: `Frontend/utility/i18n/messages.ts` の日本語 `/help` 文面は、改名ラベルを引用している箇所のみ英語ラベルに合わせる（例: `レーダー表示` / `「気象セル」`）。それ以外の messages.ts は触らない。
5. **D5 品質・文書**: 新規コメント禁止。eslint / Stryker disable / allow-list 禁止。`<input type="number">` 禁止。当該文字列を断言する Jest を更新。子 spec・`spec/spec.md`・README。`weatherCellsPanel.tsx` と Backend / OpenAPI は非接触。

### 検討した他案（Alternatives Considered）

- **Controller / Operator も i18n**: PdM 否（実コンソール英語固定）。
- **ヘルプ引用を #3 に委譲**: 並行時の衝突を避けるため本チケットで引用だけ更新。

### トレードオフ（Trade-offs）

- **メリット**: 管制画面の英語が一貫する。
- **デメリット**: 日本語話者は設定ラベルが英語のみ（方針どおり）。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型、気象セルパネル（spec-122）、MSAW 通報用語、トップ / Flight Plan Setup の翻訳拡充、`/help` 気象セクションの新規段落（spec-124）

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] 対象コンポーネントの日本語 UI ラベルが英語化され、関連 Jest が更新されている
- [x] `messages.ts` の改名ラベル引用のみ更新
- [x] Frontend `npm test` / `npm run lint` / `npm run build`
- [x] 変更行変異 0 Survived / 0 NoCoverage（該当時）
- [x] 本 spec / `spec/spec.md` / README
- [x] Controller 1440×900・右設定展開のスクリーンショット

---

## 影響範囲

- **Frontend**: `radarViewSetting` / `dataBlockDisplaySetting` / `routeInfoDisplaySetting` / `rangeRingsSetting` / `trackHistoryDisplaySetting` / `compassRoseSetting` / `rblToolSetting` / `sectorSelector` / `displayRangeSetting` / `weatherDisplaySetting` / `velocityVectorLookaheadSetting` / `positionDataLostBanner` / `instructionMemo`、関連テスト、`messages.ts`（引用のみ）
- **ドキュメント**: 本 spec、`spec/spec.md`、ルート / Frontend README
- **触れない**: `Backend/**`、OpenAPI、`api.generated.ts`、`weatherCellsPanel.tsx`、MSAW 通報用語

---

## 検証

- [x] `cd Frontend && npm test && npm run lint && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed -- --base origin/main`（該当時）
- [x] 1440×900 `/controller`（右設定展開・英語ラベル）
