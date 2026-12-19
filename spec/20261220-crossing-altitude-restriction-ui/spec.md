# 通過高度制限 UI（Operator）— ロードマップ 3-3 Frontend（spec-53）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-3（[#57](https://github.com/HorusATC/Horus/issues/57)）、Backend API [20261220-crossing-altitude-restriction-api](../20261220-crossing-altitude-restriction-api/spec.md)（spec-52）、[20261129-altitude-input-100ft](../20261129-altitude-input-100ft/spec.md)
- **リポジトリ配置**: `spec/20261220-crossing-altitude-restriction-ui/spec.md`
- **スロット**: Frontend のみ。`Backend/` と `Frontend/types/api.generated.ts` は触らない。

## 概要

Operator がライブセッション中に、残ウェイポイントへの通過高度制限（`AT` / `AT_OR_ABOVE` / `AT_OR_BELOW`）を表示・設定・解除（`NONE`）できる UI を追加する。`POST /api/aircraft/{callsign}/altitude-constraint` を Next.js rewrite 経由で呼び、飛行計画パネルと同期する。

## 背景・課題

### 現状

- Backend API（spec-52）は main にある。
- Operator から通過高度制限を付ける UI / BFF rewrite が無い。

### 課題（Problem Statement）

- 訓練で「〇〇を 9000 以上で通過せよ」をシミュレータ上で入力できない。

### なぜ今か（Motivation）

Backend が Ready になったため、ロードマップ 3-3 の Frontend スライスを閉じる。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Placement**: `AltitudeConstraintControl`（`CollapsiblePanel`・既定閉じ）を Operator のみ、`FlightPlanDisplay` と `FlightPlanControl` の間に置く。Controller / `FlightPlanDisplay` は触らない。
2. **D2 Form**: `crossingAltitudeFt`（100–45000・100 ft 刻み）+ fix / constraint セレクタ。SET は `{ fix, constraint, altitudeFt }`、CLEAR は `{ fix, constraint: "NONE" }`（`altitudeFt` 無し）。
3. **D3 Sync**: パネル開時・callsign 変更（開いているとき）・`horus:flight-plan-changed`・成功 POST 後に GET flightplan。`requestIdRef` + `AbortController` で競合排除。成功時 `notifyFlightPlanChanged`、`UNABLE ALT`、HEADING/DIRECT_TO/HOLDING ヒント。
4. **D4 Rewrite & API**: `altitude-constraint` を `AIRCRAFT_ACTIONS` に追加。`utility/api/altitudeConstraint.ts` + 徹底テスト（Stryker utility 0 Survived）。
5. **D5 Docs**: 本 spec、`spec/spec.md`、Frontend/root README、PR 本文、スクリーンショット、wiki ハンドオフ。

### 検討した他案（Alternatives Considered）

- Controller にも置く — Controller は航空機コマンドを送らないため不採用。
- `FlightPlanDisplay` に埋め込む — 表示と操作の責務分離のため別パネル。

### トレードオフ（Trade-offs）

- **メリット**: Backend 契約をそのまま使い、既存飛行計画表示とイベント同期できる。
- **デメリット / 受容する制約**: 同名 fix が残経路に複数ある場合は Backend が先頭一致。UI は注記のみ。

---

## 完了条件（Success Criteria）

- [x] Operator で制約の表示・SET・CLEAR ができる
- [x] rewrite / API helper / `crossingAltitudeFt` / コンポーネントテスト
- [x] Stryker（変更行）で `utility/**` が 0 Survived / 0 NoCoverage
- [x] README / spec / verify 緑

---

## 影響範囲

- **Frontend**: `altitudeConstraintControl`、`backendRewrites.mjs`、`altitudeConstraint.ts`、`numericFieldRules`、Operator page、README
- **非対象**: Backend、`api.generated.ts`、Controller、`FlightPlanDisplay`

---

## 実装計画

### Phase 1（本スライス）

- UI・rewrite・API helper・テスト・docs

---

## 検証

- [x] `cd Frontend && npm test && npm run build`
- [x] `node scripts/verify/verify.mjs run`
- [x] PR 本文 `check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 確定）。
