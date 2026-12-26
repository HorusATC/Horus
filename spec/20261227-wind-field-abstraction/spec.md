# 風場抽象（WindField）— 一様風の差し替え口（spec-84）

## メタデータ

- **Status**: Done（Backend）
- **Author**: Cursor Agent（PdM 決定 D1–D5）
- **Date**: 2026-12-27
- **親 / 関連**: [20261122-uniform-wind](../20261122-uniform-wind/spec.md)、[20261123-hold-handoff-wind](../20261123-hold-handoff-wind/spec.md)、ロードマップ [spec/spec.md](../spec.md) フェーズ 6-1
- **リポジトリ配置**: `spec/20261227-wind-field-abstraction/spec.md`
- **スロット**: Backend のみ（運動・ATIS 配線のリファクタ）。Frontend / OpenAPI / `api.generated.ts` は触らない。

## 概要

セッション一様風（`UniformWind`）のまま動きを変えず、機体が「位置・高度で風を問い合わせる」`WindField` 口を入れる。将来の高度別・シナリオ定義の合成気象（局所の通過不能セルなど）や、その先の実データ差し替えの下地にする。本スライスにリアルタイム気象データは含めない。挙動・API は今日と同一。

## 背景・課題

### 現状

- 風はセッション全体で 1 組の `UniformWind`。`AtisService` が保持し、`AircraftRepositoryInMemory` が毎ティック `AircraftBase.setAmbientWind` する。
- GS／トラック／WCA／最終進入／待機は `WindTriangle` と `KinematicStep` が `UniformWind` を直接読む。
- ATIS 本文・パネル・API も同じ `UniformWind` を報告する。

### 課題（Problem Statement）

- 高度や位置で風が変わるモデルやシナリオ定義の風場を足すとき、機体・誘導・ATIS が `UniformWind` に密結合していると差し替え口が無い。
- 挙動を変えずに口だけ先に切り、後続の合成気象・実データ接続を安全に積めるようにしたい。

### なぜ今か（Motivation）

6-1 の一様風が安定している。気象レーダー（6-3）や高度別風の前に、運動側だけを場クエリへ寄せる純粋リファクタが最小のリスクで効く。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Domain abstraction**: `WindField` に `windAt(latitudeDeg, longitudeDeg, altitudeFt)` を置き、その点の水平風 `HorizontalWind` を返す。実装 `UniformWindField` は今日の `UniformWind` を包み、どこでも同じ風を返す（ビット同一）。
2. **D2 Aircraft wind consumers**: 運動・誘導（GS／トラック、最終進入・待機の WCA、`KinematicStep`、`FighterJet` 等）は機体の現在位置・高度で場を問い合わせる。`UniformWind` を運動が直接読まない。
3. **D3 ATIS**: ATIS 本文・パネル・API は従来どおり地表／セッション風（`UniformWind` / `AtisService.getSessionWind`）。`UniformWindField.reportedSurfaceWind()` で一様場から同じ観測を取り出せる。
4. **D4 Compatibility**: API / DTO / OpenAPI / Frontend 不変。風更新フロー・ロック順・並行性は不変。既存テストは原則無修正（シグネチャ強制時のみ触り、アサーションは同一）。
5. **D5 Tests and docs**: 一様場の位置・高度不変と欠測／CALM、旧式で計算した GS／トラックとの一致、テスト専用の非一様場で高度クエリのシーム確認。本 spec・`spec/spec.md`・Backend README・wiki。

### 検討した他案（Alternatives Considered）

- **案 A**: 機体に高度別テーブルを直接持たせる — シナリオ／実データ差し替えが散るため不採用。
- **案 B**: ATIS も `WindField` だけにする — 地表報告と運動場を混ぜると契約が曖昧になるため、ATIS は `UniformWind` のまま。

### トレードオフ（Trade-offs）

- **メリット**: 後続の高度別・シナリオ風場・実データを同じ口に差し込める。本スライスは挙動ゼロ差分。
- **デメリット / 受容する制約**: 本番の場はまだ一様のみ。リアルタイム気象・レーダータイルは非目標。

### 非目標（Non-goals）

- 高度別風・シアー・シナリオ JSON の風場定義・通過不能セルの本番実装
- リアルタイム気象データ・気象レーダー（6-3）
- Frontend / OpenAPI / ATIS 契約の変更

### 後続（Follow-up）

- リポジトリは毎ティック、一様風を各機へ `setAmbientWind` で押し込む。将来の非一様場では、この押し込みを場そのものへ置き換え、機ごとの値が上書きされないようにする。

---

## 完了条件（Success Criteria）

- [x] `WindField` / `UniformWindField` / `HorizontalWind` があり、一様場は位置・高度によらず同じ水平風を返す
- [x] 機体運動・誘導が場クエリ経由（既存無風・一様風の結果と一致）
- [x] ATIS は `UniformWind` のまま
- [x] API / Frontend / OpenAPI 非変更
- [x] 一様場・GS／トラック旧式一致・非一様シームの単体テスト
- [x] `./gradlew spotlessCheck test` および Frontend 品質ゲートが緑

---

## 影響範囲

- **Backend**: `WindField` / `UniformWindField` / `HorizontalWind`、`WindTriangle` 過負荷、`KinematicStep`、`AircraftBase`、`FighterJet`
- **ドキュメント**: 本 spec、`spec/spec.md`、`Backend/README.md`
- **非対象**: `Frontend/**`、`openapi.json`、`api.generated.ts`、ATIS API 形、風 PUT セマンティクス

---

## 実装計画

### Phase 1（本スライス / spec-84）

- 場抽象と一様実装、運動配線、テスト、文書

---

## 検証

- [x] `UniformWindFieldTest`（位置・高度不変、missing / calm）
- [x] `WindFieldGroundVelocityParityTest`（旧風三角形式との GS／トラック一致）
- [x] `WindFieldAltitudeSeamTest`（テスト専用非一様場で高度クエリ）
- [x] 既存 Backend / Frontend ゲート

---

## 関連ドキュメント

- [20261122-uniform-wind](../20261122-uniform-wind/spec.md)
- [20261123-hold-handoff-wind](../20261123-hold-handoff-wind/spec.md)
- [Backend/README.md](../../Backend/README.md)
