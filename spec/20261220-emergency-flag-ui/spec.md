# 緊急事態フラグ UI（Aircraft Emergency Flag）— ロードマップ 5-5 Frontend（spec-62）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-5（[#68](https://github.com/HorusATC/Horus/issues/68)）、Backend API [20261220-emergency-flag-api](../20261220-emergency-flag-api/spec.md)（spec-61）、緊急スコーク表示 [20261121-emergency-squawk](../20261121-emergency-squawk/spec.md)（#119・独立）
- **リポジトリ配置**: `spec/20261220-emergency-flag-ui/spec.md`
- **スロット**: Frontend UI（ポーリング写像・データブロック・Operator 操作パネル）。Backend は触らない。

## 概要

位置 API の `emergency`（`NONE` / `MAYDAY` / `PAN_PAN`）を `Aircraft` に写像し、レーダーデータブロックへ独立行として描画する。Operator のみ `POST /api/aircraft/{callsign}/emergency` で宣言・クリアできる。SSR スコーク（HIJK/RDOF/EMRG）とは完全に独立する。

## 背景・課題

### 現状

- Backend（spec-61）は `emergency` を位置 DTO に載せ、`POST .../emergency` を提供済み。Frontend は `polledDeferred` のまま未写像。
- 緊急スコーク表示（#119）はあるが、メーデー／パンパン訓練フラグの UI は無い。

### 課題（Problem Statement）

- 管制訓練で「スコーク 7700」と「メーデー宣言」を別概念として扱えない。
- Operator がフラグを立ててもレーダーに反映されない。

### なぜ今か（Motivation）

ロードマップ 5-5。Backend 契約が固定され、Frontend UI（spec-62）に着手できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 モデル**: `EmergencyStatus` を `Aircraft` に追加（trailing コンストラクタ引数・既定 `"NONE"`）。`AIRCRAFT_FIELD_PARTITION` / `POLLED_AIRCRAFT_SERVER_FIELD_KEYS` / `applyPolledFields` に `emergency`。`location.ts` は `polledMapped` + `POLLED_AIRCRAFT_DTO_SOURCE`。未知値は `"NONE"`。`squawk` と相互導出・相互書換なし。
2. **D2 表示**: `emergencyFlag.ts` で `MAYDAY`→`#ec4899` / `PAN_PAN`→`#c084fc "PAN PAN"`。データブロックで緊急スコーク行の直前に描画。`countDataBlockLines` / `labelHitBottomOffsetPx` を同期。マーカーリング優先度は変更しない。
3. **D3 操作**: Operator のみ `EmergencyControl`（`SquawkControl` の直後）。`MAYDAY` / `PAN PAN` / `CLEAR`（`NONE`）。Controller は表示のみ。
4. **D4 エラー**: `altitudeConstraint` と同型の結果。`409` / `404` / 汎用を `role="alert"`。コールサイン切替でフィードバックリセット。楽観的レーダー更新なし。
5. **D5 検証**: Jest・変異ゲート（utility 0 Survived / 0 NoCoverage）・lint/build・文書・1440×900 スクリーンショット。

### 検討した他案（Alternatives Considered）

- **案 A**: 緊急フラグをスコークから導出する — #119 と結合し訓練上の独立性を失うため不採用。
- **案 B**: Controller にも操作パネル — 役割分担（Operator=操作）に反するため不採用。

### トレードオフ（Trade-offs）

- **メリット**: スコーク強調を壊さず、宣言フラグを独立表示できる。
- **デメリット / 受容する制約**: v1 はフラグ表示・操作のみ（理由文・挙動変化・シナリオシードなし）。

---

## 完了条件（Success Criteria）

- [x] `Aircraft.emergency` がポーリングで同期され、未知値は `"NONE"`
- [x] `/operator`・`/controller` のデータブロックに `MAYDAY` / `PAN PAN` 行が出る（`NONE` は非表示）
- [x] 緊急スコーク行・MSAW と共存し、行数ヒットボックスが一致する
- [x] Operator のみ宣言・クリアでき、409/404 をアラート表示する
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `aircraftClass`、`location.ts`、`emergencyFlag.ts`、`drawAircraft.ts`、`emergency.ts`、`emergencyControl.tsx`、`operator/page.tsx`、関連テスト
- **ドキュメント**: 本 spec、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、シンボルリング優先度、`SquawkControl` 本体、Controller 操作 UI

---

## 実装計画

### Phase 1（本スライス / spec-62）

- モデル写像・データブロック・Operator パネル・テスト・文書・視覚確認

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build`（Frontend）
- [x] `node scripts/mutation-changed.mjs --base origin/main`（utility 0 Survived / 0 NoCoverage）
- [x] PR 本文 `check_pr_body.py --diff`
- [x] 1440×900 Operator スクリーンショット（EMERGENCY パネル + MAYDAY ラベル）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。
