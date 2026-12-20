# データブロック ETA UTC / JST 表示切替 — Issue #91（spec-68）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連 Issue**: [#91](https://github.com/HorusATC/Horus/issues/91)
- **親 / 関連**: [spec/20260318-data-block-display-items](../20260318-data-block-display-items/spec.md)、ロードマップ [spec/spec.md](../spec.md) Phase 2-3
- **リポジトリ配置**: `spec/20261220-eta-timezone-toggle/spec.md`
- **スロット**: Frontend のみ（`DataBlockDisplaySetting`・フォーマッタ・設定 UI・レーダー描画）。`Backend/**` は触らない。

## 概要

レーダーデータブロックの ETA（`HH:mm`）表示基準を、データブロック設定パネルで **UTC** と **JST（固定 UTC+9）** に切り替えられるようにする。既定は UTC のままなので既存表示は変わらない。

## 背景・課題

### 現状

- ETA は `formatEtaToUtcHhMm` により常に UTC の `HH:mm`。
- [Issue #91](https://github.com/HorusATC/Horus/issues/91) と親 spec で UTC/JST 切替が予告されていたが未実装。

### 課題（Problem Statement）

- 訓練・デモで日本標準時の ETA を見たい場面がある。
- ブラウザのローカル TZ に依存させず、明示トグルで切り替える必要がある。

### なぜ今か（Motivation）

動的 ETA API（spec-67）が位置ポーリングで UTC インスタントを供給済み。表示層だけの薄いスライスで #91 を閉じられる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Type & Context**: `export type EtaTimeZone = "UTC" | "JST"` と `etaTimeZone: EtaTimeZone` を `DataBlockDisplaySetting` に追加。Context 既定は `etaTimeZone: "UTC"`（メモリのみ、localStorage なし）。
2. **D2 Formatter**: `formatEtaHhMm(eta, timeZone = "UTC")` を追加。JST は `(getUTCHours() + 9) % 24`（DST なし）。`formatEtaToUtcHhMm` は `formatEtaHhMm(eta, "UTC")` に委譲。
3. **D3 UI & Draw**: ETA チェック直下に `role="radiogroup"`（`aria-label="ETA タイムゾーン"`）の UTC/JST ボタン（`eta` OFF 時は disabled）。折りたたみサマリは `ETA (UTC)` / `ETA (JST)`。`drawAircraft` は `formatEtaHhMm(..., setting.etaTimeZone)`。Backend 非変更。
4. **D4 Tests**: Jest 単体（formatter / 設定パネル / drawAircraft）+ lint/build + `test:mutation:changed`（utility 0 Survived / 0 NoCoverage）。1440×900 スクリーンショット。
5. **D5 Docs**: 本 spec・親 data-block spec・`spec/spec.md`・Frontend/root README・session wiki・PR 本文ゲート。

### 検討した他案（Alternatives Considered）

- **案 A**: `Intl.DateTimeFormat("Asia/Tokyo")` — DST や環境差を避けるため固定 +9 を採用。
- **案 B**: localStorage 永続化 — 既定 UTC を崩さない・スコープ最小のためメモリのみ。

### トレードオフ（Trade-offs）

- **メリット**: 既存 UTC 表示を壊さず、Operator / Controller 両方で即時切替。
- **デメリット / 受容する制約**: 日付は出さない（親 spec どおり）。JST は暦日跨ぎで `HH:mm` のみ。

---

## 完了条件（Success Criteria）

- [x] 既定は UTC。JST 選択で `14:30Z` → `23:30`、日跨ぎ `16:05Z` → `01:05`
- [x] ETA OFF 時はラジオ無効、サマリから ETA 行が消える
- [x] `formatEtaToUtcHhMm` の後方互換を維持
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `types/dataBlockDisplaySetting.ts`、`dataBlockDisplaySettingContext.tsx`、`dataBlockDisplaySetting.tsx`、`formatEtaUtc.ts`、`drawAircraft.ts`、関連テスト
- **ドキュメント**: 本 spec、親 data-block spec、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、localStorage、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-68）

- 型・Context・フォーマッタ・設定 UI・描画・テスト・文書・視覚確認

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build` / `npm run test:mutation:changed`
- [x] 1440×900: 展開したデータブロックで JST 選択、ラベルに JST `HH:mm`

---

## 関連ドキュメント

- [Issue #91](https://github.com/HorusATC/Horus/issues/91)
- [spec/20260318-data-block-display-items](../20260318-data-block-display-items/spec.md)
- [spec/20261220-dynamic-eta-api](../20261220-dynamic-eta-api/spec.md)
