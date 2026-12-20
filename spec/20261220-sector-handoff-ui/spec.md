# セクターハンドオフ UI（Sector Handoff UI & Radar Label）— ロードマップ 3-4 Frontend（spec-64）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-4（[#58](https://github.com/HorusATC/Horus/issues/58)）、Backend API [20261220-sector-handoff-api](../20261220-sector-handoff-api/spec.md)（spec-63）、緊急事態フラグ UI パターン [20261220-emergency-flag-ui](../20261220-emergency-flag-ui/spec.md)（spec-62）
- **リポジトリ配置**: `spec/20261220-sector-handoff-ui/spec.md`
- **スロット**: Frontend UI（ポーリング写像・データブロック・Operator 操作パネル）。Backend は触らない。

## 概要

位置 API の `sectorHandoff`（boolean）を `Aircraft` に写像し、レーダーデータブロックへ `H/O` 行を描画する。Operator のみ `POST /api/aircraft/{callsign}/sector-handoff` で手動設定・解除できる。Controller は表示のみ。`towerHandoff` / `emergency` とは独立。

## 背景・課題

### 現状

- Backend（spec-63）は `sectorHandoff` を位置 DTO に載せ、`POST .../sector-handoff` と `HANDOFF` ウェイポイントトリガを提供済み。Frontend は `polledDeferred` のまま未写像。
- タワー移管（`TWR`）表示はあるが、セクター間移管のレーダー表示・操作 UI は無い。

### 課題（Problem Statement）

- 管制訓練でセクター移管を立ててもレーダーに反映されない。
- Operator が手動でハンドオフ／クリアする手段が無い。

### なぜ今か（Motivation）

ロードマップ 3-4。Backend 契約が固定され、Frontend UI（spec-64）に着手できる。Emergency Flag UI（spec-62）の加算フラグ＋Operator パネル型を踏襲できる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 モデル**: `Aircraft.sectorHandoff`（trailing コンストラクタ引数・既定 `false`）。`AIRCRAFT_FIELD_PARTITION` / `POLLED_AIRCRAFT_SERVER_FIELD_KEYS` / `applyPolledFields` に `sectorHandoff`。`location.ts` は `polledMapped` + `Boolean(dto.sectorHandoff)`。`towerHandoff` / `emergency` と非連動。
2. **D2 表示**: データブロックに `H/O`（スカイシアン `#38bdf8`）。`countDataBlockLines` / `labelHitBottomOffsetPx` を同期。マーカーリング優先度は変更しない。
3. **D3 操作**: Operator のみ `SectorHandoffControl`（`EmergencyControl` の直後）。`HAND OFF TO SECTOR` / `CLEAR HANDOFF`。現状バッジ（`HANDED OFF` / `IN SECTOR`）。`towerHandoff` 時は両ボタン無効＋説明。Controller は表示のみ。
4. **D4 エラー**: `409` / `404` / 汎用を `role="alert"`。コールサイン切替でフィードバックリセット。楽観的レーダー更新なし（位置ポーリングで同期）。
5. **D5 検証**: Jest・変異ゲート（utility 0 Survived / 0 NoCoverage）・lint/build・文書・1440×900 スクリーンショット。Backend 非変更。

### 検討した他案（Alternatives Considered）

- **案 A**: `TWR` 行を流用する — タワー移管と意味が違うため不採用。
- **案 B**: Controller にも操作パネル — 役割分担（Operator=操作）に反するため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存タワー移管・緊急フラグを壊さず、セクター移管を独立表示・操作できる。
- **デメリット / 受容する制約**: v1 は表示／調整フラグのみ（音声・自動経路変更なし）。

---

## 完了条件（Success Criteria）

- [x] `Aircraft.sectorHandoff` がポーリングで同期される
- [x] `/operator`・`/controller` のデータブロックに `H/O` 行が出る（false は非表示）
- [x] `countDataBlockLines` とヒットボックスが一致する
- [x] Operator のみ設定・解除でき、409/404 をアラート表示する。`towerHandoff` 時は操作不能ヒント
- [x] Frontend テスト・lint・build・変異ゲートが緑。Backend 非変更

---

## 影響範囲

- **Frontend**: `aircraftClass`、`location.ts`、`drawAircraft.ts`、`sectorHandoff.ts`、`sectorHandoffControl.tsx`、`operator/page.tsx`、関連テスト
- **ドキュメント**: 本 spec、`spec/spec.md`、Frontend/root README
- **非対象**: `Backend/**`、シンボルリング優先度、Controller 操作 UI、`.github/**`、`scripts/**`

---

## 実装計画

### Phase 1（本スライス / spec-64）

- モデル写像・データブロック・Operator パネル・テスト・文書・視覚確認

---

## 検証

- [x] `npm test` / `npm run lint` / `npm run build`（Frontend）
- [x] `node scripts/mutation-changed.mjs --base origin/main`（utility 0 Survived / 0 NoCoverage）
- [x] PR 本文 `check_pr_body.py --diff`
- [x] 1440×900 Operator スクリーンショット（SECTOR HANDOFF パネル + H/O ラベル）

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。
