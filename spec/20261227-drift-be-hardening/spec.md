# 気象セル・ドリフト Backend 硬化（spec-118）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent
- **Date**: 2026-12-27
- **関連**: 親 [20261227-weather-cell-drift-api](../20261227-weather-cell-drift-api/spec.md)（spec-117a / [#247](https://github.com/HorusATC/Horus/pull/247)）、ロードマップ [spec/spec.md](../spec.md) 6-3（[#70](https://github.com/HorusATC/Horus/issues/70)）
- **リポジトリ配置**: `spec/20261227-drift-be-hardening/spec.md`
- **前提 main**: `599e4ea473517532cedd55629e04f6ad0770084c`
- **スロット**: Backend のみ（Frontend / OpenAPI 非変更）

## 概要

気象セル・ドリフト導入後の Backend を小さく硬化する。sim tick 内で機体と気象が同じ `simDeltaSeconds` を共有すること、極付近の sinLat clamp が有限な緯度経度を保つこと、PUT の `driftHeadingDeg` 範囲外が load と同形の `VALIDATION_ERROR` になることをテストで固定する。

## 背景・課題

### 現状

- `SimulationTickScheduler.tick()` が `getSimDeltaSeconds()` を `nextStep` と `advance` でそれぞれ呼ぶ。
- `GeodeticUtils.offsetPointNm` は sinLat clamp と経度 wrap を持つが、極付近の長時間移流を直接測るテストがない。
- load は `driftHeadingDeg` 範囲外を `VALIDATION_ERROR` にするが、PUT 側の同境界テストが薄い。

### 課題（Problem Statement）

- tick 中に sim 速度が変わると機体と気象のデルタが食い違う可能性がある。
- 極付近で NaN / 範囲外座標が出ると警報・描画が壊れる。
- PUT と load の検証エラー形状の差は契約ドリフトになる。

### なぜ今か（Motivation）

Frontend ドリフト UI（spec-117b）と並行するため、Backend のみ・OpenAPI 非変更で硬化を先に固める。

---

## 方針

### 決定方針（Decision）

1. `tick()` で `simDeltaSeconds` を一度読み、`nextStep` と `advance` に同じ値を渡す。
2. 極ちょうどに着地する poleward 移流（例: lat ±89.89006・約 6.61 NM）を `ScenarioWeatherStoreTest` で固定（有限・lat ≈ ±90・lon ∈ [-180,180)）。sinLat clamp 除去で NaN になることまで局所確認。
3. PUT の `driftHeadingDeg` 範囲外（例: 360.5 / -0.1）が load と同形の `VALIDATION_ERROR`（`errors` キー `weather.cells[0].driftHeadingDeg`）であることを統合テストで固定。

### 検討した他案（Alternatives Considered）

- **OpenAPI / DTO 変更**: 不要。既存制約のテスト追加のみ。
- **Frontend 同期**: 並行 PR のため本スロットでは触れない。

### トレードオフ（Trade-offs）

- **メリット**: 挙動はほぼ不変で契約と数値安定だけを固定。
- **デメリット**: 極クランプ自体の実装変更はなし（既存 clamp の回帰のみ）。

### 非目標（Non-goals）

- Frontend / OpenAPI / 生成型
- ドリフト速度・方位の意味変更、新 API フィールド

---

## 完了条件（Success Criteria）

- [x] `tick()` が同一 `simDeltaSeconds` を機体と気象に渡す（速度が mid-tick で変わっても）
- [x] 極付近 poleward 移流が有限かつ lat/lon 範囲内
- [x] PUT `driftHeadingDeg` 範囲外が load と同形 `VALIDATION_ERROR`
- [x] Backend `./gradlew test` 緑。Frontend / OpenAPI 非変更

---

## 影響範囲

- **Backend**: `SimulationTickScheduler`、関連テスト
- **ドキュメント**: 本 spec、`spec/spec.md`
- **触れない**: `Frontend/`、OpenAPI、README（ユーザー可視変更なし）

---

## 検証

- `cd Backend && ./gradlew test`
