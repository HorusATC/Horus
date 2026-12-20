# Mach 数指示 API — ロードマップ 3-5 Backend（spec-57）

## メタデータ

- **Status**: Done（Backend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-5（[#59](https://github.com/Futty93/Horus/issues/59)）、[spec/20261017-indicated-airspeed-instruction](../20261017-indicated-airspeed-instruction/spec.md)（IAS 先行）
- **リポジトリ配置**: `spec/20261220-mach-speed-instruction-api/spec.md`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。Frontend UI は次スライス。

## 概要

管制指示の速度を地速（GS）・指示対気速度（IAS）に加え、Mach 数としても出せるようにする。ISA 標準大気で高度ごとの音速から TAS を求め、既存の風トライアングルと同一経路で運動する。

## 背景・課題

### 現状

- `ControlAircraftDto` は GS（必須）と任意 IAS のみ。高高度巡航の Mach 指示ができない。

### 課題（Problem Statement）

- レーダー訓練で「Mach 0.78 を維持せよ」などの指示をシミュレーションできない。

### なぜ今か（Motivation）

IAS（Phase 1-1）と一様風（6-1）が入り、ロードマップ 3-5 の次スライスとして Mach API を追加する。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 API**: `POST /api/aircraft/control/{callsign}` に任意 nullable `instructedMach`（`Double`、`@DecimalMin("0.40")` / `@DecimalMax("0.99")`）。IAS との同時指定・範囲外・非有限・非数値は 400（状態不変）。省略/`null` は既存 GS/IAS を 100% 維持。404 / 409（タワー移管）は従来どおり。
2. **D2 物理**: `MachNumberConverter`（ISA: `T(h)=max(216.65, 288.15-0.0019812*max(0,h))`、`a=38.967854*sqrt(T)` kt）。`AircraftBase.instructedMach` を IAS と相互排他で保持。`usesInstructedIndicatedAirspeed()` と同じ横モードで `KinematicStep.Targets`（本 tick・タワー移管予測）と `resolveEffectiveTargetTrueAirspeedKnots` に適用。高度変化で毎 tick TAS 再計算。位置 API の `instructedVector.mach`。
3. **D3 互換**: 既存 `ScenarioService.instructAircraft` オーバーロードは委譲でコンパイル維持。セッション記録・レポート・`IndicatedAirspeedConverter` は触らない。
4. **D4 テスト**: 変換・運動・HTTP 統合・OpenAPI / 生成型。
5. **D5 Docs**: Backend README・本 spec・roadmap 3-5 を Backend Done / Frontend UI next に更新。

### 検討した他案（Alternatives Considered）

- **案 A**: IAS コンバータへ Mach を押し込む — IAS 契約を壊すため不採用。
- **案 B**: 別エンドポイント — 既存 control 契約の拡張で足りるため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 既存 GS/IAS クライアントは無変更。風モデルと同一境界。
- **デメリット / 受容する制約**: 訓練用 ISA 近似。実運用の温度偏差・圧縮性補正は未実装。

---

## 完了条件（Success Criteria）

- [x] `instructedMach` 0.40–0.99 が受理され `instructedVector.mach` に出る
- [x] IAS 同時指定・範囲外・非数値が 400 で状態不変
- [x] GS/IAS 後続指示で Mach がクリアされる
- [x] ISA 変換・高度追随・横モード適用/無視・風トライアングルの単体テスト
- [x] OpenAPI / 生成型加算、README / roadmap / 本 spec、Backend `./gradlew test` 緑

---

## 影響範囲

- **Backend**: `MachNumberConverter`、`ControlAircraftDto`、`AircraftBase`、`KinematicStep`、`ScenarioService`、`ControlAircraftService`、`AircraftLocationDto`、`GetAllAircraftLocationsWithRiskUseCase`
- **契約**: `openapi.json`、`Frontend/types/api.generated.ts`（加算のみ）
- **ドキュメント**: Backend README、`spec/spec.md` 3-5、本 spec
- **非対象**: Frontend UI、`IndicatedAirspeedConverter`、セッション記録/レポート、`.cursor/**`、`.github/**`、`docker-compose.yml`

---

## 実装計画

### Phase 1（本スライス）

- 変換器・DTO・運動学・API・テスト・契約スナップショット・docs

### Phase 2（次）

- Frontend UI（Mach / IAS / GS 切替）

---

## 検証

- [x] `./gradlew test`（Backend）
- [x] `npm run api:check` / `npm run typecheck`（Frontend）
- [x] OpenAPI スナップショット再生成

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で確定）。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 3-5
- [spec/20261017-indicated-airspeed-instruction](../20261017-indicated-airspeed-instruction/spec.md)
- Issue [#59](https://github.com/Futty93/Horus/issues/59)
