# Holding Pattern EAT Time API — ロードマップ 3-2 Backend（spec-69）

## メタデータ

- **Status**: Done（Backend / OpenAPI 契約）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-2（[#56](https://github.com/HorusATC/Horus/issues/56)）、EFC API [20261220-hold-efc-api](../20261220-hold-efc-api/spec.md)（spec-65）、待機指示 [20261122-hold-inbound-leg-turns](../20261122-hold-inbound-leg-turns/spec.md)
- **リポジトリ配置**: `spec/20261220-hold-eat-api/spec.md`
- **スロット**: Backend + OpenAPI / 生成型。Frontend EAT UI・レーダー表示は次スライス（spec-70）。

## 概要

待機指示 `POST /api/aircraft/{callsign}/hold` に任意の Expected Approach Time 時刻 `eatTime`（厳密 4 桁 `HHMM`）を加算する。`efcTime` と独立（両方・片方・どちらもなし可）。省略時は既存挙動を 100% 維持し、位置 API の `holding.eatTime` も省略する。

## 背景・課題

### 現状

- Hold は EFC（`efcTime`）まで契約済みだが、EAT（Expected Approach Time）を保持・配信する契約が無い。

### 課題（Problem Statement）

- 訓練で「EAT 1445」のような時刻を指示・確認できない。
- Frontend UI（spec-70）の前に API・OpenAPI・生成型を固定する必要がある。

### なぜ今か（Motivation）

ロードマップ 3-2 の残課題のうち EAT を Backend 契約スライスとして切り出す（EFC の spec-65 と同型）。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 要求**: `HoldRequestDto` に任意 nullable `String eatTime`（`@JsonInclude(NON_NULL)`）。`null` / blank は省略（`resolvedEatTime()` → `null`）。非 blank は trim 後 `^([01][0-9]|2[0-3])[0-5][0-9]$` のみ許可（不正は `validationMessage()` → HTTP 400 `"eatTime must be HHMM (0000–2359)"`）。`efcTime` と独立。既存 5 引数・6 引数コンビニエンスコンストラクタを維持。
2. **D2 ドメイン**: `HoldInstruction.eatTime`（正規化 HHMM または null）。`AircraftBase.holdEatTime` を `setHoldAtFix` で設定、`clearHoldingState()` で必ず `null`（RESUME / DIRECT / 着陸 / 退出で自動クリア）。`getHoldEatTime()` を公開。表示用メタデータのみ（自動解除・時計ロジックなし）。
3. **D3 応答・契約**: Hold POST 応答に非 null のときだけ `eatTime`。`AircraftLocationDto.HoldingDto.eatTime`（`@JsonInclude(NON_NULL)`、OpenAPI pattern HHMM、example `"1445"`）を `toHoldingDto` から埋める。`openapi.json` / `api.generated.ts` 再生成。`HOLDING_PATTERN_DTO_FIELD_PARTITION` に `eatTime: "optional"`（UI 描画は変更しない）。
4. **D4 テスト**: 妥当値エコー・省略互換・不正 400・RESUME/DIRECT クリア・`efcTime` 併用・OpenAPI スナップショット。Frontend utility 変更行は変異 0 Survived / 0 NoCoverage。抑制コメント禁止。
5. **D5 文書**: 本 spec・`spec/spec.md` 3-2・Backend / root README。Frontend EAT UI は spec-70。

### 検討した他案（Alternatives Considered）

- **案 A**: シミュレーション時刻からの相対分 — 訓練の「時計 HHMM」とズレるため不採用。
- **案 B**: 別エンドポイント — 既存 hold 契約の加算で足りるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存 Hold クライアントは無変更。契約が UI より先に固定される。EFC と同型で学習コストが低い。
- **デメリット / 受容する制約**: EAT は表示用文字列。時計シミュレーションや自動解除は未実装。

---

## 完了条件（Success Criteria）

- [x] 妥当 `eatTime`（`0000` / `1445` / `2359`）が Hold 応答と `holding.eatTime` に出る
- [x] 省略 / blank は従来どおりで `eatTime` キーを省略
- [x] 不正値（`2400` / `1460` / `14:45` / `945` / `abcd`）は 400
- [x] `efcTime` と併用できる
- [x] RESUME / DIRECT で `holdEatTime` がクリアされる
- [x] OpenAPI / 生成型加算、`HOLDING_PATTERN_DTO_FIELD_PARTITION` 更新
- [x] Backend `./gradlew test`・Frontend 品質ゲート緑

---

## 影響範囲

- **Backend**: `HoldRequestDto`、`HoldInstruction`、`AircraftBase`、`FlightPlanController`、`AircraftLocationDto.HoldingDto`、`GetAllAircraftLocationsWithRiskUseCase`、統合／単体テスト
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`、`holdingPattern.ts`（partition のみ）
- **ドキュメント**: Backend README、root README、`spec/spec.md`、本 spec
- **非対象**: Frontend EAT UI / レーダーラベル、`.cursor/**`、`.github/**`、`scripts/**`、SessionRecorder

---

## 実装計画

### Phase 1（本スライス / spec-69）

- DTO・ドメイン・API・契約・テスト・文書

### Phase 2（spec-70）

- Frontend EAT 入力 UI とレーダー表示

---

## 検証

- [x] `./gradlew test`（Backend、OpenApiSnapshot 含む）
- [x] Frontend `npm test` / `lint` / `build` / `test:mutation:changed`
- [x] PR 本文 `check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（PdM D1–D5 で固定）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 3-2
- [20261220-hold-efc-api](../20261220-hold-efc-api/spec.md)
- [20261122-hold-inbound-leg-turns](../20261122-hold-inbound-leg-turns/spec.md)
- Issue [#56](https://github.com/HorusATC/Horus/issues/56)
