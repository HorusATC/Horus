# Phase 3 — 特定 Squawk 強調表示（3-1b）

## メタデータ

- **Status**: Done
- **Date**: 2026-05-09（実装反映追記: 2026-12-27 / spec-75 ロードマップ整合）
- **実装コミット**: `c4c2b30`（`feat(squawk): add assignment display and highlight filter`）

## 概要

レーダー画面で指定した4桁 Squawk の航空機を強調表示する。緊急コード（7600/7700 など）や特定便の追跡を迅速化し、通常監視からの視認性を高める。

## 背景・課題

### 現状（実装後）

- RadarCanvas 上部に **SQUAWK** フィルタ入力（4桁・`inputMode="numeric"`）と **7600 / 7700** プリセットがある。
- `drawAircraft.ts` の `isSquawkMatched` が完全一致で判定し、ラベル背景・シンボルリングを強調する。
- 未割当（`squawk == null` / 表示 `---`）は一致対象外。STCA（リスク表示）が有効な機体では STCA 側が優先される。

### 課題（Problem Statement）— 当時

- 特定 Squawk（例: 7600/7700）を即時に視認できない。
- 任意コード追跡のための操作がなく、運用負荷が高い。

### なぜ今か（Motivation）

3-1 で Squawk 実値の配信が揃った直後に視認性強化を追加した（`c4c2b30`）。

---

## 方針

### 決定方針（Decision）

1. レーダーUIに `Squawk filter` 入力を追加（空欄は無効）。
2. 完全一致（4桁）で対象機を判定し、ラベル背景色とシンボルリングを強調する。
3. STCA等の安全系強調を最優先し、Squawk強調はその下位優先で重畳する。
4. `---`（未割当）は一致対象外にする。
5. 7600/7700 をワンクリックで指定できるプリセットボタンを追加する。

### 検討した他案（Alternatives Considered）

- **案 A**: 部分一致検索（`76` で一致）。採用しなかった理由: 誤検出が増え運用上ノイズになる。
- **案 B**: 専用APIでフィルタ済み機体だけ取得。採用しなかった理由: ポーリング経路を増やし複雑化する。

### トレードオフ（Trade-offs）

- **メリット**: 実装が軽量で、既存データ取得経路を維持できる。
- **デメリット / 受容する制約**: 画面上の強調ルールが増えるため、優先順位の明文化が必要。

---

## 完了条件（Success Criteria）

- [x] `controller` / `operator` 画面で指定Squawk機のみ強調表示される（`radarCanvas.tsx` の共通フィルタ）。
- [x] 一致条件は完全一致のみで、部分一致はヒットしない（入力 trim 長が 4 のときだけ `squawkHighlight` を渡す）。
- [x] STCA強調が有効な機体では、Squawk強調よりSTCA表示が優先される（`drawAircraft.ts`）。
- [x] フィルタ空欄時は通常表示に戻る。
- [x] `npm run lint` / `npm test` / `npm run build` が通る（実装時ゲート。本追記は docs）。

---

## 影響範囲

- **Frontend/components/radarCanvas.tsx**: SQUAWK 入力・7600/7700・Reset label offsets
- **Frontend/utility/aircraft/drawAircraft.ts**: `isSquawkMatched` と優先順位
- **Frontend/README.md**: SQUAWK 強調フィルタの操作説明

---

## 実装計画

### Phase 1 — Done（`c4c2b30`）

1. フィルタ入力UIと状態を追加。
2. `drawAircraft.ts` に Squawk強調ロジックを追加（完全一致）。
3. STCAとの優先順位を実装し、回帰確認。
4. README と spec を更新。

---

## 検証

- [x] テストが通る（実装時）
- [x] ビルドが通る（実装時）
- [x] 手動動作確認（実装時）
- [x] 2026-12-27: コード照合（`radarCanvas.tsx` SQUAWK UI、`drawAircraft.ts` `isSquawkMatched`、`c4c2b30`）で Done を確認

---

## 未解決事項（Unresolved Questions）

- なし（強調スタイルは既存 STCA / 緊急スコーク配色と整合済み）。

---

## 関連ドキュメント

- [spec/20260509-phase3-squawk-assignment-display/spec.md](../20260509-phase3-squawk-assignment-display/spec.md)
- [spec/spec.md](../spec.md)
