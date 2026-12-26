# Hold AS PUBLISHED API（opt-in）— ロードマップ 3-2 Backend（spec-81）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-2（[#56](https://github.com/HorusATC/Horus/issues/56)）、待機指示 [20261122-hold-inbound-leg-turns](../20261122-hold-inbound-leg-turns/spec.md)、EFC [20261220-hold-efc-api](../20261220-hold-efc-api/spec.md)、EAT [20261220-hold-eat-api](../20261220-hold-eat-api/spec.md)
- **リポジトリ配置**: `spec/20261227-hold-as-published-api/spec.md`
- **スロット**: Backend + OpenAPI / 生成型。Frontend Operator パネルは別 PR。

## 概要

既存の待機指示 `POST /api/aircraft/{callsign}/hold` に任意のオプトイン `asPublished` を追加する。`true` のとき、管制官が省略した入方向・旋回・レグだけを AIP 公示ホールディング（STAR の `holds`）から埋める。省略 / null / false は現行と同一。公示ホールディングはこれまでどおりカタログのみで、手続き航法では自動飛行しない。

## 背景・課題

### 現状

- 公示ホールディングは `aip/*-20261101.json` の各 STAR `holds` に 113 件あるが、`ProcedureCatalog.parseProcedure` は読まず、コントローラ待機もハッシュ入方向 / RIGHT / 4.0 NM 既定のまま。

### 課題（Problem Statement）

- 訓練で「AS PUBLISHED」と指示しても、公示の真方位・左右・時間レグを API から使えない。

### なぜ今か（Motivation）

ロードマップ 3-2 の残課題「公示パターン（AS PUBLISHED）」を Backend 契約スライスとして切り出す。Frontend は別 PR。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 挙動**: `HoldRequestDto` に任意 `Boolean asPublished`。`true` かつ `fixName` に公示があるとき、省略フィールドのみ埋める（入方向 = `inboundCourseTrueDeg`、旋回 R/L → RIGHT/LEFT、レグ = 公示 `outboundTimeMin`。`AT_OR_BELOW` 上限以下ならその帯、それより上は `AT_OR_ABOVE` 帯。14000 超 14001 未満の隙間は作らない）。明示フィールドは常に勝つ。速度制限・最低高度は適用しない。公示なしは現行既定。
2. **D2 互換**: 欠落 / null / false は同一挙動。応答 shape 不変。`turnDirection` が与えられたときはその検証を `validationMessage()` より先に行う（不正 turn とその他不正の同時指定は従来どおり `"turnDirection must be LEFT or RIGHT"`）。位置 API の `holding` が実使用値。時間レグで対地速度 < 1 kt は従来どおり 400。同一 fix の複数 STAR はパターン一致をカタログ試験で断言し、決定的に 1 件を選ぶ。
3. **D3 範囲**: DTO・`FlightPlanController` hold のみ・`ProcedureCatalog` の holds 読込と fix 照会・`PublishedHold`・OpenAPI / 生成型・契約件数・README。`ProcedureFlightPlanMapper` / `AircraftBase` / `InstrumentProcedure` / Frontend 本体は触らない（生成型のみ可）。
4. **D4 試験**: カタログ 113 / 31 fix / 83R / 30L・一貫性。API: 省略 / false / null 互換・ELGAR・左旋回（WEDGE）・14001 ft 以上と 14000.5 ft で 1.5 分・明示勝ち・未公示フォールバック・不正 turnDirection の先行 400。既存 hold/EFC/EAT 不変。
5. **D5 文書**: 本 spec（implemented）、`spec/spec.md` 3-2、Backend / root README。wiki は bot store のみ。

### 検討した他案（Alternatives Considered）

- **案 A**: 手続き航法に公示 hold を自動挿入 — 過去仕様がカタログ専用を意図しているため不採用。
- **案 B**: 別エンドポイント — 既存 hold のオプトイン加算で足りるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存クライアント無変更。Frontend と独立に契約固定。
- **デメリット / 受容する制約**: 速度制限・最低高度は未適用。公示はコントローラ指示時のみ。

---

## 完了条件（Success Criteria）

- [x] `asPublished` 省略 / null / false は現行と同一
- [x] ELGAR で右旋回・真方位 215.7・≤14000 ft で 1.0 分
- [x] WEDGE で左旋回
- [x] ≥14001 ft および 14000 超 14001 未満で 1.5 分（公示帯、隙間なし）
- [x] 不正 `turnDirection` とその他不正の同時指定は turnDirection メッセージ
- [x] 明示フィールドが公示より優先
- [x] 未公示 fix はハッシュ / RIGHT / 4.0 NM
- [x] カタログ 113 holds・31 fix・一貫性
- [x] OpenAPI / 生成型加算、Backend・Frontend 品質ゲート緑

---

## 影響範囲

- **Backend**: `HoldRequestDto`、`FlightPlanController`（hold）、`ProcedureCatalog`、`PublishedHold`、統合／カタログ試験
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`
- **ドキュメント**: Backend README、root README、`spec/spec.md`、本 spec
- **非対象**: Frontend UI、`ProcedureFlightPlanMapper`、`AircraftBase`、`InstrumentProcedure`、手続き自動飛行

---

## 実装計画

### Phase 1（本スライス / spec-81）

- カタログ holds 読込・DTO・API・契約・試験・文書

---

## 検証

- [x] `./gradlew spotlessCheck test`（JDK 21）
- [x] `UPDATE_OPENAPI=1` で OpenAPI 再生成
- [x] Frontend `npm ci && npm run api:generate && npm run api:check && npm run typecheck && npm run lint && npm run knip && npm test`

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）。
