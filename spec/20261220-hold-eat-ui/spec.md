# Holding Pattern EAT Input & Radar Display — ロードマップ 3-2 Frontend（spec-70）

## メタデータ

- **Status**: Done（Frontend UI）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-2（[#56](https://github.com/HorusATC/Horus/issues/56)）、Backend EAT API [20261220-hold-eat-api](../20261220-hold-eat-api/spec.md)（spec-69）、EFC UI [20261220-hold-efc-ui](../20261220-hold-efc-ui/spec.md)（spec-66）
- **リポジトリ配置**: `spec/20261220-hold-eat-ui/spec.md`
- **スロット**: Frontend（SelectFixMode EAT 入力・Hold クライアント・レーダー `HLD ... EAT HHMM`）。Backend は触らない。

## 概要

Operator の HOLD フォームに任意の Expected Approach Time（`EAT (HHMM)`）入力を追加し、`holdAtFix` 経由で Backend へ送る。位置ポーリングの `holding.eatTime` をレーダーデータブロックの既存待機行に `HLD ... EAT HHMM`（EFC があるときは `EFC` の後）として描画する。

## 背景・課題

### 現状

- Backend（spec-69）は `POST .../hold` の任意 `eatTime` と位置 API `holding.eatTime` を提供済み。
- Frontend は HOLD フォームに EFC のみがあり、データブロックは `HLD` / `HLD DIR EFC 1430` 等まで。

### 課題（Problem Statement）

- 訓練で EAT 時刻を指示・確認できない。
- API 契約はあるが Operator 入力とレーダー表示が無い。

### なぜ今か（Motivation）

ロードマップ 3-2 の EAT を Frontend スライスとして完了させる（API は spec-69 済み）。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 ヘルパー & HOLD 入力**: `parseHoldEatTimeDraft`（EFC と同じ厳密 HHMM）と `formatHoldDataBlockLine(..., eatTime?)` を `holdingPattern.ts` に追加。`SelectFixMode` の HOLD フォームに任意 `EAT (HHMM)`（`type="text"` `inputMode="numeric"` `maxLength={4}`）。CONFIRM 時に EFC/EAT を両方検証し、不正なら `role="alert"` で止めて `holdAtFix` を呼ばない。
2. **D2 Hold クライアント**: `HoldAtFixParams.eatTime?`。`holdAtFix` は trim 後非空のときだけ `body.eatTime` を付与。
3. **D3 レーダー**: 既存琥珀色 1 行を `formatHoldDataBlockLine(entryProcedure, efcTime, eatTime)` で描画。`countDataBlockLines` / `labelHitBottomOffsetPx` は不変。`/operator`・`/controller` 共通。Backend 非変更。
4. **D4 テスト**: Jest 単体（helpers / holdAtFix / drawAircraft / SelectFixMode）+ lint/build + mutation（utility 0 Survived / 0 NoCoverage）。1440×900 Operator スクリーンショット。
5. **D5 文書**: 本 spec・`spec/spec.md` 3-2・Frontend / root README・session wiki。

### 検討した他案（Alternatives Considered）

- **案 A**: `<input type="number">` — 先頭 0（`0930`）が壊れるため不採用（リポジトリ規則でも禁止）。
- **案 B**: EAT 専用データブロック行 — 行数が増えヒットボックスが変わるため、既存待機行へ連結する方針を採用。

### トレードオフ（Trade-offs）

- **メリット**: Backend 契約を変えず、省略時は従来 Hold と同一。EFC と同型で学習コストが低い。
- **デメリット / 受容する制約**: EAT は表示用文字列。時計シミュレーション・自動解除・公示パターン・風修正は未実装。

---

## 完了条件（Success Criteria）

- [x] HOLD フォームで妥当 HHMM を送れる／空欄は省略／不正は alert で拒否
- [x] EFC と EAT を同時に検証・送信できる
- [x] レーダーに `HLD DIR EFC 1430 EAT 1445` / `HLD DIR EAT 1445` / `HLD EAT 1445` が出る
- [x] `labelHitBottomOffsetPx` は EAT 有無で変わらない
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `holdingPattern.ts`、`flightPlan.ts`、`selectFixMode.tsx`、`drawAircraft.ts`、関連テスト
- **ドキュメント**: 本 spec、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、公示パターン、風修正、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-70）

- ヘルパー・HOLD 入力・Hold クライアント・レーダー描画・テスト・文書・視覚確認

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build`（Frontend）
- [x] `npm run test:mutation:changed -- --base origin/main`（utility 0 Survived / 0 NoCoverage）
- [x] PR 本文 `check_pr_body.py --diff`
- [x] 1440×900 Operator スクリーンショット（HOLD EFC+EAT 入力 + `HLD ... EFC 1430 EAT 1445`）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 3-2
- [20261220-hold-eat-api](../20261220-hold-eat-api/spec.md)
- [20261220-hold-efc-ui](../20261220-hold-efc-ui/spec.md)
- Issue [#56](https://github.com/HorusATC/Horus/issues/56)
