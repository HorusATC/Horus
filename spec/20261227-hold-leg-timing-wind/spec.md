# Hold outbound leg timing wind correction — ロードマップ 3-2 残り（spec-96）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 3-2（[#56](https://github.com/HorusATC/Horus/issues/56)）、一様風の延期項目 [20261122-uniform-wind](../20261122-uniform-wind/spec.md) item 5、待機レーストラック [20261122-hold-racetrack-overlay](../20261122-hold-racetrack-overlay/spec.md)、風下 Hold [20261123-hold-handoff-wind](../20261123-hold-handoff-wind/spec.md)
- **リポジトリ配置**: `spec/20261227-hold-leg-timing-wind/spec.md`
- **スロット**: Backend only（API / OpenAPI / Frontend 非変更）

## 概要

時間レグ（`HoldLeg.TimedMinutes`）の待機で、機体位置の風が非静穏のとき、AIM 5-3-8 に従いアウトバウンド計時を直接フィードバックで補正する。初回アウトバウンドは指示分のまま。インバウンド実測時間との差を次のアウトバウンドへ足し、目標の 0.25〜3 倍にクランプする。無風・CALM・距離レグ・進入レグは現行と同一。

## 背景・課題

### 現状

- `AircraftBase.outboundLegComplete()` は `holdOutboundLegElapsedSec >= minutes*60` でアウトバウンドを終える。
- オーバーレイ出方向長は `HoldingPatternGeometry.outboundDistanceNm`（GS × 指示分）をフィックス到着時に凍結する。
- [20261122-uniform-wind](../20261122-uniform-wind/spec.md) item 5 はアウトバウンド時間の風補正を非目標として延期していた。

### 課題（Problem Statement）

- 向かい風インバウンドでは指示どおりのアウトバウンドだとインバウンドが目標より長くなり、追い風では短くなる。訓練で「インバウンドを目標時間に揃える」操作を再現できない。

### なぜ今か（Motivation）

3-2 の残り（待機レグ時間の公式風補正）を閉じる。公式の数値式は無いため AIM の直接フィードバックとして実装する。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 挙動**: `TimedMinutes` のみ、かつ `windAtAircraft()` が運動に効くときだけ補正する（高度別風プロファイルは自動で乗る）。初回アウトバウンド = 指示分。レーストラックのアウトバウンド完了後の各インバウンドについて、`INBOUND_LEG` 開始（翼水平）からフィックス通過までの実測秒を測る。次アウトバウンド秒 = `clamp(previousOutbound + (target - measuredInbound), 0.25*target, 3*target)`（`target` = 指示分×60）。新しい Hold 指示／フィックス／レグ、または待機終了で補正をリセットする。
2. **D2 互換**: 無風 / CALM、`DistanceNm`、進入レグ（teardrop/parallel）は今日と同一。風ありのオーバーレイ出方向長は補正後アウトバウンド時間 × GS に追従（無風オーバーレイは不変）。
3. **D3 範囲**: Backend only。API / OpenAPI / Frontend 非変更。`MsawDetector` / `AtisService` / `MsaCatalog` / `RunwayCatalog` / `AirportCatalog` / `ArchitectureRulesTest` は触れない。計時補正は `HoldOutboundTimingCorrection` に切り出し、`AircraftBase` の追加は小さく保つ。
4. **D4 試験**: 向かい風・追い風インバウンドで 3 周目までにインバウンド ≈ 目標（±5 s）。無風 timed は現行同一（`NoWindKinematicsGoldenTest` 不変）。風下 `DistanceNm` 不変。クランプ上下限。新指示でリセット。既存 `HoldWindRegressionTest` / `HoldCombinationRegressionTest` は断言を緩めずに合格。
5. **D5 文書**: 本 spec（AIM 5-3-8 URL を引用。クランプ係数は PdM 選択である旨を明記）、[20261122-uniform-wind](../20261122-uniform-wind/spec.md) item 5 注記更新、`spec/spec.md` 3-2 → ✅、changelog、Backend / Frontend README の Hold 残課題。

**出典**: [FAA AIM 5-3-8](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap5_section_3.html) — "The initial outbound leg should be flown for 1 minute or 1 1/2 minutes (appropriate to altitude). Timing for subsequent outbound legs should be adjusted, as necessary, to achieve proper inbound leg time." 公式の秒／ノット換算式は無い。クランプ `0.25×`〜`3×` はシミュレータ訓練用の PdM 選択であり、公式基準ではない。

### 検討した他案（Alternatives Considered）

- **案 A: ノットあたり秒の経験則**: 一次資料に無いため不採用。
- **案 B: API で補正秒を公開**: 契約不変のため不採用。

### トレードオフ（Trade-offs）

- **メリット**: 無風シナリオはバイト同等。風ありではインバウンドが目標へ収束する。
- **デメリット / 受容する制約**: クランプは訓練用近似。進入中の初回インバウンドでは補正しない（初回レーストラック・アウトバウンドを指示分に保つ）。

### 非目標（Non-goals）

- Frontend / OpenAPI 変更
- 距離レグの時間化、公示 EAT/EFC との連動
- 秒／ノットの経験則表

---

## 完了条件（Success Criteria）

- [x] `HoldOutboundTimingCorrection` がフィードバックとクランプを担う
- [x] 風あり timed: 3 周目インバウンドが目標 ±5 s
- [x] 無風 / CALM / DistanceNm / 進入レグは現行と同一
- [x] 新指示・RESUME で補正リセット
- [x] 既存 Hold 風回帰テストが断言を緩めずに合格
- [x] `./gradlew spotlessCheck test`（JDK 21）
- [x] 本 spec・roadmap・README 更新

---

## 影響範囲

- **Backend**: `HoldOutboundTimingCorrection`、`AircraftBase`（計時・凍結幾何）、新規試験
- **ドキュメント**: 本 spec、`spec/spec.md`、`20261122-uniform-wind`、Backend / Frontend README
- **非対象**: API、OpenAPI、Frontend、MSAW/ATIS/カタログ、ArchUnit

---

## 実装計画

### Phase 1（本スライス / spec-96）

- 補正クラス + `AircraftBase` 配線 + 試験 + 文書

---

## 検証

- [x] 単体: クランプ・初回非補正・フィードバック
- [x] 統合: headwind / tailwind 収束、無風、DistanceNm、リセット
- [x] 回帰: `HoldWindRegressionTest` / `HoldCombinationRegressionTest` / `NoWindKinematicsGoldenTest`

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）。
