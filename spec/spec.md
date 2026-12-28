# Horus 実装計画

- **Date**: 2026-05-09
- **Status**: Planning（ロードマップ継続更新）

**関連**: バックエンド再設計の詳細は [spec/20260308-backend-redesign/spec.md](20260308-backend-redesign/spec.md)。フライトプラン機能の分解は [spec/20260308-flight-plan/spec.md](20260308-flight-plan/spec.md)。ターミナルレーダーとして不足している能力の台帳は [spec/20261017-terminal-radar-gaps/spec.md](20261017-terminal-radar-gaps/spec.md)。

---

## 凡例

- **優先度**: 🔴 高 / 🟡 中 / 🟢 低
- **難易度**: ★☆☆ 低 / ★★☆ 中 / ★★★ 高
- **実装状況（短縮）**: ✅ おおむね満たす / 🔄 一部・仕上げあり / ⬜ 未着手

---

## コードベース・マップ（2026-05-09 時点）

計画をファイル名に落とすための索引。リネームされた場合は本節を更新する。

### Backend（Spring Boot）

| 層 | 代表パス | 内容 |
|----|-----------|------|
| API（`*Controller`） | `.../interfaces/api/ScenarioController.java` | `POST /api/scenario/load` |
| | `.../interfaces/api/FlightPlanController.java` | spawn-with-flightplan, direct-to, resume-navigation, flightplan CRUD |
| | `.../interfaces/api/ConflictAlertController.java` | コンフリクト・統計 JSON API |
| | `.../interfaces/api/AtcClearanceController.java` | 管制メモ（クリアランス） |
| | `.../interfaces/api/LocationController.java` | 位置一覧（Use Case 経由） |
| | `.../interfaces/api/ControlAircraftController.java` | 管制指示 POST |
| | `.../interfaces/api/CreateAircraftController.java` | 航空機生成 |
| | `.../interfaces/api/SimulationController.java` | シミュレーション開始/停止等 |
| | `.../interfaces/api/AtsRouteController.java` | ATS ルート参照 |
| Application | `.../application/ScenarioServiceImpl.java` | スポーン・Direct To・フライトプラン操作の中核 |
| | `.../application/ConflictAlertService.java` | 検出結果 → DTO |
| 定数 | `.../shared/constants/AtcSimulatorConstants.java` | `REFRESH_RATE`（現状 1Hz 相当）、`TICK_INTERVAL_MS` |
| OpenAPI | `Backend/openapi.json` | springdoc `/v3/api-docs` のスナップショット（`OpenApiSnapshotTest`） |

フロントの `/api/*` は Next.js の `rewrites`（`Frontend/utility/api/backendRewrites.mjs`）が Java バックエンドへ転送する。Route Handler が残るのは `squawk` と `simulation/[action]` のみ。

### Frontend（Next.js）

| 領域 | 代表パス | 内容 |
|------|-----------|------|
| レーダー | `Frontend/components/radarCanvas.tsx` | ポーリング、`drawRangeRings`、方位目盛、速度ベクトル、`DrawAircraft` |
| 軌跡ドット | `aircraftClass.ts`（`positionHistory`）、`drawAircraft.ts`、`trackHistoryDisplaySamples.ts`、`trackHistoryDisplaySettingContext` | クライアント記録・間引き表示（点数・間隔は「RADAR DISPLAY」で変更、既定 3 点・10 秒） |
| レンジリング | `rangeRingsSettingContext.tsx`、`rangeRingsSetting.tsx`、`routeRenderer.ts`（`drawRangeRings`） | 有効化・間隔 NM、`radarCanvas` から描画。ラベルは東側／方位目盛 ON 時は北東 |
| 方位目盛 | `compassRoseSettingContext.tsx`、`compassRoseSetting.tsx`、`compassRose/compassRose.ts` | 真方位ティック／ラベル（north-up）、`radarCanvas` から描画 |
| 速度ベクトル時間 | `velocityVectorLookaheadContext.tsx`、`radarCanvas.tsx` | 先読み時間（分）をベクトル長に反映 |
| データブロック項目 | `dataBlockDisplaySettingContext.tsx`、`drawAircraft.ts` | squawk / type / ETA / メモ行の表示トグル、ETA の UTC/JST（`etaTimeZone`、既定 UTC。squawk 未割当は `---`、割当後は `POST .../squawk` の実値） |
| 位置・リスク | `Frontend/utility/api/location.ts` | `AircraftLocationDto` → `Aircraft`、`riskLevel` をラベルに反映 |
| フライトプラン設定 | `app/flight-plan-setup/page.tsx` ほか | `page.tsx`（state・Suggest・Import/Export・開始）、`AircraftTable`（選択・削除）、`AddAircraftForm`、`InitialPositionEditor`、`utility/api/scenario.ts`（`loadScenarioAndStart` と `parseJsonMessage`） |
| オペレーター操作 | `Frontend/components/flightPlanControl.tsx` | Direct To / Resume 等 |
| トップ | `Frontend/app/page.tsx` | Controller / Operator / Flight Plan Setup へのリンク。JSON アップロード起動あり（PR [#118](https://github.com/HorusATC/Horus/pull/118) / 1-5） |

---

## 現状認識とギャップ（コードベース照合）

| 観点 | コード上の事実 | 計画への反映 |
|------|----------------|-------------|
| **Phase 1（入口）** | 上記フローは実装済み。 | 1-1〜1-5 は**コア Done**（1-5 は PR [#118](https://github.com/HorusATC/Horus/pull/118) / Issue [#48](https://github.com/HorusATC/Horus/issues/48)）。**残り**: Optional・手動 E2E・Issue #45–#47 の Close 運用。 |
| **Phase 2（レーダー）** | 履歴ドット・レンジリング・真方位目盛・速度ベクトル時間は **Canvas ＋ Context で動作**。データブロックは **表示トグルと描画**あり。スクオークは **`POST /api/aircraft/{callsign}/squawk` → `AircraftLocationDto.squawk` → `drawAircraft.ts`（未割当 `---`）**。指示メモ行は Controller レーダーで `atcClearance` 描画。InstructionMemo の Recorded memo は機体切替時に `atcClearance` から再水和。pending RECORD の A→B→A 復帰は選択コールサインで適用。履歴ドットの点数・間隔設定 UI は Done（spec-78）。 | **残り**: 2-5（Deferred）、2-6 の後回し／任意（POST 認証・不一致ハイライト・日本語ロケール）。 |
| **Phase 4（安全 UI）** | `riskLevel` は API → `Aircraft` → ラベル色（赤/黄）と `R` 行表示。**BFF・ストリップ・シンボル**は [20260509-phase4-conflict-bff-ui](20260509-phase4-conflict-bff-ui/spec.md)。**選択機ペア数値**（`selectedAircraftConflictsPanel.tsx`）と **違反バナー**（`separationViolationAlerts.tsx`）は [20260509-phase4-conflict-pair-ui-alerts](20260509-phase4-conflict-pair-ui-alerts/spec.md) Done。加えて 2026-05 に **片側不足のみで赤張り付きしないよう H/V 同時性を反映したリスク合成へ調整**。 | **残り**: シンボル/閾値 UI の仕上げ（4-1）など。 |
| **シミュレーション速度（5-1）** | `SimulationTiming`＋`SimulationTickScheduler`＋`GET`/`PUT /simulation/speed`（プリセット）。Frontend: `utility/api/simulation.ts`・`simulationControlButtons.tsx`。 | 子 spec [20260509-phase5-simulation-speed](20260509-phase5-simulation-speed/spec.md) Done。**残り（Should）**: 高倍率時の位置ポーリング間引き、手動 1x/2x 確認。 |
| **命名負債（T-2）** | ✅ Done（[20261226-t2-controller-rename](20261226-t2-controller-rename/spec.md)）。`interfaces/api` の 5 クラスを `*Controller` に統一。BFF パスは URL 凍結のため対象外。 | OpenAPI タグのみ追従。パス・operationId・FE 生成型は不変。 |

---

## 実装方針（共通）

1. **子 spec を正**: タスクの完了条件・調査結果は各 `spec/YYYYMMDD-*/spec.md` に書き、本ファイルはロードマップと優先度の索引に留める。コードが先行している項目は **子 spec の Status / 調査節を Done / 実装済みに更新**する。
2. **API 契約を先に**: Backend の DTO / OpenAPI（`openapi.json`）と Frontend の生成型・`rewrites` を同じ PR か直近で揃える。
3. **統合テストで入口を守る**: `FlightPlanApiIntegrationTest`（`scenario/load` 等）、`BackendRedesignIntegrationTest` 等で退行を検知する。
4. **レーダー変更は描画と状態を分離**: Canvas パフォーマンス（T-9）は「データ取得・状態」と「描画ループ」を分けてから最適化すると効く。

---

## フェーズ 1 — シナリオ作成・開始フロー（最重要基盤）

| # | タスク | 状態 | 優先度 | 難易度 | Issue | 実装の所在 / 次の具体タスク |
|---|--------|------|--------|--------|-------|---------------------------|
| 1-1 | `POST /api/scenario/load` | ✅ | 🔴 | ★★☆ | [#44](https://github.com/Futty93/Horus/issues/44) | `ScenarioController` + `FlightPlanApiIntegrationTest`。子 spec [20260315-scenario-load-api](20260315-scenario-load-api/spec.md)。 |
| 1-2 | JSON エクスポート/インポート | ✅ | 🔴 | ★☆☆ | [#45](https://github.com/Futty93/Horus/issues/45) / [#83](https://github.com/HorusATC/Horus/issues/83) | コア Done（[20260308-json-export-import](20260308-json-export-import/spec.md)）。`initialPosition` Done（[20261220-scenario-initial-position-validation](20261220-scenario-initial-position-validation/spec.md)、spec-71）。`flightPlan` + int32 Done（[20261226-scenario-flight-plan-validation](20261226-scenario-flight-plan-validation/spec.md)、spec-72）。任意 `depart` / `atis` / 手続き ID Done（[20261227-scenario-optional-fields-validation](20261227-scenario-optional-fields-validation/spec.md)、spec-73）。任意 `weather` / `autoSpawn` Done（[20261227-scenario-weather-autospawn-validation](20261227-scenario-weather-autospawn-validation/spec.md)、spec-116）。**残り**: Optional（トースト）、`exportScenario` の直接テスト。 |
| 1-3 | 「これで始める」 | ✅ | 🔴 | ★★☆ | [#46](https://github.com/Futty93/Horus/issues/46) | Must/Should 完了（[20260315-start-with-this-button](20260315-start-with-this-button/spec.md)、`scenario.test.ts`）。**残り**: 手動 E2E、ネットワーク文言 Optional。 |
| 1-4 | 航空機テーブル編集 | ✅ | 🔴 | ★★☆ | [#47](https://github.com/Futty93/Horus/issues/47) | コア Done（[20260315-aircraft-table-edit](20260315-aircraft-table-edit/spec.md)）。**残り**: 手動 E2E、行内 FP 編集は Optional。 |
| 1-5 | トップ等から JSON アップロード起動 | ✅ | 🟡 | ★☆☆ | [#48](https://github.com/HorusATC/Horus/issues/48) | Done（PR [#118](https://github.com/HorusATC/Horus/pull/118)）。`app/page.tsx` でファイル選択 → `parseScenarioJson` → `loadScenarioAndStart`。 |

---

## フェーズ 2 — レーダー表示の強化

| # | タスク | 状況 | 優先度 | 難易度 | Issue | 実装の所在 / 次の具体タスク |
|---|--------|------|--------|--------|-------|---------------------------|
| 2-1 | 履歴ドット（軌跡） | ✅ | 🔴 | ★☆☆ | [#49](https://github.com/Futty93/Horus/issues/49) | `aircraftClass.ts`（最大 120 点）、`trackHistoryDisplaySamples.ts`（表示点数・間隔）、`drawAircraft.ts`。**拡張 Done**: 点数/間隔の設定 UI（[20261227-radar-ring-label-and-track-history-setting](20261227-radar-ring-label-and-track-history-setting/spec.md)、spec-78）。位置ポーリングは `applyPolledFields` でサーバ所有フィールド（`instructedVector` 含む）を同期（[20261122-controller-stale-target-altitude](20261122-controller-stale-target-altitude/spec.md)）。 |
| 2-2 | レンジリング | ✅ | 🔴 | ★☆☆ | [#50](https://github.com/Futty93/Horus/issues/50) | `rangeRingsSettingContext` + `rangeRingsSetting.tsx` + `radarCanvas.tsx` の `drawRangeRings`。子 spec [20260318-range-rings-display](20260318-range-rings-display/spec.md)。距離ラベルは東側既定、方位目盛 ON 時は北東（[20261227-radar-ring-label-and-track-history-setting](20261227-radar-ring-label-and-track-history-setting/spec.md)）。 |
| 2-3 | データブロック項目追加 | ✅ | 🟡 | ★☆☆ | [#51](https://github.com/Futty93/Horus/issues/51) / [#43](https://github.com/HorusATC/Horus/issues/43) / [#91](https://github.com/HorusATC/Horus/issues/91) | `dataBlockDisplaySettingContext` + `drawAircraft.ts`。**ETA は Backend 動的計算**（[20261220-dynamic-eta-api](20261220-dynamic-eta-api/spec.md)、spec-67 / PR [#197](https://github.com/HorusATC/Horus/pull/197)）。**UTC/JST 切替** Done（[20261220-eta-timezone-toggle](20261220-eta-timezone-toggle/spec.md)、spec-68 / PR [#198](https://github.com/HorusATC/Horus/pull/198)）。**スクオーク実値**は 3-1 Done（未割当のみ `---`）。 |
| 2-4 | 速度ベクトル線の時間 | ✅ | 🟡 | ★☆☆ | [#52](https://github.com/Futty93/Horus/issues/52) | `velocityVectorLookaheadContext` + `radarCanvas.tsx`。子 spec [20260404-velocity-vector-line-duration](20260404-velocity-vector-line-duration/spec.md) と突合。 |
| 2-5 | セクター境界線 | ⬜ | 🟡 | ★★☆ | [#53](https://github.com/Futty93/Horus/issues/53) | 着手用子 spec [20260509-phase2-sector-boundary-lines](20260509-phase2-sector-boundary-lines/spec.md)。**現時点は後回し（公式データ整備コストのため Deferred）**。 |
| 2-6 | 指示メモをラベル隣 | ✅ | 🟡 | ★★☆ | [#54](https://github.com/Futty93/Horus/issues/54) | Done: `POST /api/aircraft/{callsign}/atc-clearance`、`atcClearanceMemoLine.ts`、`drawAircraft.ts`（Controller のみ）、許容内で行消去、InstructionMemo の Recorded memo が機体切替時に `loc.atcClearance` から再水和（[20261227-instruction-memo-rehydration](20261227-instruction-memo-rehydration/spec.md) / spec-75）。pending RECORD の A→B→A 復帰は選択コールサインで適用（[20261227-instruction-memo-pending-record-return](20261227-instruction-memo-pending-record-return/spec.md) / spec-76）。子 spec [20260326-instruction-memo-radar-label](20260326-instruction-memo-radar-label/spec.md)。**後回し／任意**: POST 認証・BFF；管制メモ vs `instructedVector` 不一致ハイライト；日本語ロケール。 |

---

## フェーズ 3 — 管制指示の拡充

| # | タスク | 優先度 | 難易度 | Issue | 実装方針のフック |
|---|--------|--------|--------|-------|------------------|
| 3-1 | スクオーク割当・表示 | ✅ | ★☆☆ | [#55](https://github.com/Futty93/Horus/issues/55) | Done: `POST /api/aircraft/{callsign}/squawk`、`AircraftLocationDto.squawk`（未割当 null → 表示 `---`）、`drawAircraft.ts`、Operator `SquawkControl`（`squawkControl.tsx`）。子 spec [20260509-phase3-squawk-assignment-display](20260509-phase3-squawk-assignment-display/spec.md)。緊急スコーク表示は #119 系と独立。強調フィルタは 3-1b。 |
| 3-1b | 特定 Squawk 強調表示 | ✅ | ★☆☆ | - | Done: RadarCanvas の SQUAWK フィルタ入力＋7600/7700 プリセット、`drawAircraft.ts` の `isSquawkMatched`（完全一致・未割当除外・STCA 優先）。子 spec [20260509-phase3-squawk-highlight-filter](20260509-phase3-squawk-highlight-filter/spec.md)。実装コミット `c4c2b30`。 |
| 3-2 | ホールディング（`HOLD`） | ✅ | ★★★ | [#56](https://github.com/Futty93/Horus/issues/56) | 指示要素は [20261122-hold-inbound-leg-turns](20261122-hold-inbound-leg-turns/spec.md)。標準率レーストラック飛行＋レーダー経路オーバーレイは [20261122-hold-racetrack-overlay](20261122-hold-racetrack-overlay/spec.md)。進入セクター（DIRECT／TEARDROP／PARALLEL）は [20261122-hold-entry-sectors](20261122-hold-entry-sectors/spec.md)。Hold EFC（API + UI）は [20261220-hold-efc-api](20261220-hold-efc-api/spec.md)（spec-65）+ [20261220-hold-efc-ui](20261220-hold-efc-ui/spec.md)（spec-66）。Hold EAT（API + UI）は [20261220-hold-eat-api](20261220-hold-eat-api/spec.md)（spec-69）+ [20261220-hold-eat-ui](20261220-hold-eat-ui/spec.md)（spec-70）。Hold AS PUBLISHED（API opt-in）は [20261227-hold-as-published-api](20261227-hold-as-published-api/spec.md)（spec-81）。Hold AS PUBLISHED UI は [20261227-hold-as-published-ui](20261227-hold-as-published-ui/spec.md)（spec-93）。時間レグのアウトバウンド風補正（AIM 5-3-8 直接フィードバック）は [20261227-hold-leg-timing-wind](20261227-hold-leg-timing-wind/spec.md)（spec-96）。着手用子 [20260509-phase3-holding-pattern](20260509-phase3-holding-pattern/spec.md)。 |
| 3-3 | 高度制限の指示 | ✅ | ★★☆ | [#57](https://github.com/HorusATC/Horus/issues/57) | Done: Backend [20261220-crossing-altitude-restriction-api](20261220-crossing-altitude-restriction-api/spec.md) + Frontend [20261220-crossing-altitude-restriction-ui](20261220-crossing-altitude-restriction-ui/spec.md)（Operator `AltitudeConstraintControl` / rewrite）。 |
| 3-4 | ハンドオフ（`HANDOFF`） | ✅ | ★★★ | [#58](https://github.com/HorusATC/Horus/issues/58) | Done end-to-end: Backend [20261220-sector-handoff-api](20261220-sector-handoff-api/spec.md)（spec-63）+ Frontend UI [20261220-sector-handoff-ui](20261220-sector-handoff-ui/spec.md)（spec-64。`Aircraft.sectorHandoff`・データブロック `H/O`・Operator `SECTOR HANDOFF` パネル）。 |
| 3-5 | Mach 数指示 | ✅ | ★☆☆ | [#59](https://github.com/HorusATC/Horus/issues/59) | Backend: [20261220-mach-speed-instruction-api](20261220-mach-speed-instruction-api/spec.md)。Frontend: [20261220-mach-speed-instruction-ui](20261220-mach-speed-instruction-ui/spec.md)（GS/IAS/MACH 切替・`instructedMach`・データブロック `Mxx`）。 |

---

## フェーズ 4 — コンフリクト検出・安全機能の UI 強化

| # | タスク | 状況 | 優先度 | 難易度 | Issue | 実装の所在 / 次の具体タスク |
|---|--------|------|--------|--------|-------|---------------------------|
| 4-1 | STCA 視覚強調 | 🔄 | 🟢 | ★☆☆ | [#60](https://github.com/Futty93/Horus/issues/60) | `riskLevel` によるラベル色・`R` 表示に加え、**シンボルリング強調・赤レベル時の点滅**（[20260509-phase4-conflict-bff-ui](20260509-phase4-conflict-bff-ui/spec.md)）。**残り**: 閾値の設定 UI、ペア連動強調。**現時点では優先度を下げ、当面は後回し**。 |
| 4-2 | ペア間隔の数値表示 | ✅ | 🟡 | ★★☆ | [#61](https://github.com/Futty93/Horus/issues/61) | Done: `selectedAircraftConflictsPanel.tsx`（選択機の H/V・相手識別）。子 spec [20260509-phase4-conflict-pair-ui-alerts](20260509-phase4-conflict-pair-ui-alerts/spec.md) Done。Canvas ラベル横（option A）は未採用。 |
| 4-3 | 間隔違反の明示通知 | ✅ | 🟡 | ★★☆ | [#62](https://github.com/Futty93/Horus/issues/62) | Done: ストリップ（[20260509-phase4-conflict-bff-ui](20260509-phase4-conflict-bff-ui/spec.md)）＋強通知バナー `separationViolationAlerts.tsx`（[20260509-phase4-conflict-pair-ui-alerts](20260509-phase4-conflict-pair-ui-alerts/spec.md)）。 |
| 4-4 | MSAW 簡易版 | ✅ | 🟢 | ★★☆ | [#63](https://github.com/HorusATC/Horus/issues/63) | Done: [20261122-msaw](20261122-msaw/spec.md)。境界固定: [20261206-msaw-boundary-tests](20261206-msaw-boundary-tests/spec.md)（8/10/5 NM inclusive・廊抜け予測・指示解除）。交差廊は対地トラック 30° 優先: [20261206-msaw-heading-aligned-corridor](20261206-msaw-heading-aligned-corridor/spec.md)。訓練用 MSA カタログ + `MsawDetector` + `AircraftLocationDto.msawAlert`（MSA/LOW）。公式 MVA ではない。 |

---

## フェーズ 5 — 訓練・評価機能

| # | タスク | 優先度 | 難易度 | Issue | 実装方針のフック |
|---|--------|--------|--------|-------|------------------|
| 5-1 | シミュレーション速度変更 | ✅ | ★★☆ | [#64](https://github.com/Futty93/Horus/issues/64) | Done: `SimulationTiming`、`GET`/`PUT /simulation/speed`、`Frontend/utility/api/simulation.ts`、`simulationControlButtons.tsx`。子 spec [20260509-phase5-simulation-speed](20260509-phase5-simulation-speed/spec.md)。**残り（Should）**: 高倍率時ポーリング間引き、手動 1x/2x 確認。 |
| 5-2 | セッション記録 | ✅ | ★★☆ | [#65](https://github.com/Futty93/Horus/issues/65) | Done: Application 層でイベント追記、永続は後から DB に差し替え可能な設計。v1（[20261206-session-recording](20261206-session-recording/spec.md)、PR [#169](https://github.com/HorusATC/Horus/pull/169)）。メモリのみ・CSV/JSONL。UI Done（[20261206-session-download-ui](20261206-session-download-ui/spec.md)、PR [#179](https://github.com/HorusATC/Horus/pull/179)）。気象アラート差分 `WEATHER_ALERT_CHANGE` は [20261227-session-weather-alert-recording](20261227-session-weather-alert-recording/spec.md)（spec-106 / 6-3 follow-up。採点対象外。レポート集計は [20261227-session-report-weather](20261227-session-report-weather/spec.md)）。指示・STCA/MSAW 時系列 UI: [20261228-session-action-timeline](20261228-session-action-timeline/spec.md)（spec-134）。 |
| 5-3 | 採点・レポート | ✅ | ★★★ | [#66](https://github.com/HorusATC/Horus/issues/66) | 5-2 の集計。v1 API: [20261220-session-report-api](20261220-session-report-api/spec.md)（PR [#180](https://github.com/HorusATC/Horus/pull/180)）。v1 UI: [20261220-session-report-ui](20261220-session-report-ui/spec.md)（PR [#181](https://github.com/HorusATC/Horus/pull/181)）。v2 API: [20261220-session-scoring-api](20261220-session-scoring-api/spec.md)（PR [#189](https://github.com/HorusATC/Horus/pull/189)）。v2 UI: [20261220-session-scoring-ui](20261220-session-scoring-ui/spec.md)（PR [#190](https://github.com/HorusATC/Horus/pull/190)）。気象サマリ加算: [20261227-session-report-weather](20261227-session-report-weather/spec.md)（spec-121。`weather` オブジェクト・採点非連動）。教官向け指示・警報タイムライン（REPORT 非変更）: [20261228-session-action-timeline](20261228-session-action-timeline/spec.md)（spec-134）。 |
| 5-4 | 難易度設定（段階スポーン） | ✅ | ★★☆ | [#67](https://github.com/HorusATC/Horus/issues/67) | **段階スポーン（`spawnTime`）Done**: [20261220-scheduled-scenario-spawn-api](20261220-scheduled-scenario-spawn-api/spec.md) / [20261220-scheduled-scenario-spawn-ui](20261220-scheduled-scenario-spawn-ui/spec.md) / [20261220-flight-plan-setup-spawn-time](20261220-flight-plan-setup-spawn-time/spec.md)。**定期自動スポーン API + Operator UI + シナリオ `autoSpawn` ブロック + 難易度プリセット Done**: [20261227-auto-spawn-api](20261227-auto-spawn-api/spec.md) / [20261227-auto-spawn-operator-ui](20261227-auto-spawn-operator-ui/spec.md) / [20261227-scenario-auto-spawn-block](20261227-scenario-auto-spawn-block/spec.md) / [20261227-auto-spawn-difficulty-presets](20261227-auto-spawn-difficulty-presets/spec.md)。**加重交通ミックス Backend + Operator UI Done**: [20261227-weighted-traffic-mix-backend](20261227-weighted-traffic-mix-backend/spec.md) / [20261227-weighted-traffic-mix-ui](20261227-weighted-traffic-mix-ui/spec.md)（任意 `templateWeights` 1..10）。**FPS AUTO SPAWN オーサリング Done**: [20261228-fps-auto-spawn](20261228-fps-auto-spawn/spec.md)（spec-135。難易度・テンプレート・加重・seed を GUI 編集。Backend / OpenAPI 非変更）。 |
| 5-5 | 緊急事態フラグ | ✅ | ★★★ | [#68](https://github.com/HorusATC/Horus/issues/68) | Done end-to-end: Backend [20261220-emergency-flag-api](20261220-emergency-flag-api/spec.md) + Frontend UI [20261220-emergency-flag-ui](20261220-emergency-flag-ui/spec.md)（`Aircraft.emergency`・データブロック・Operator `EMERGENCY` パネル。スコーク表示 #119 とは独立）。 |

---

## フェーズ 6 — 気象・環境

| # | タスク | 優先度 | 難易度 | Issue | 実装方針のフック |
|---|--------|--------|--------|-------|------------------|
| 6-1 | 風と対地速度 | ✅ | ★★☆ | [#69](https://github.com/Futty93/Horus/issues/69) | 一様水平風・GS／トラック・ATIS 風欄・最終進入／待機レグ WCA。[20261122-uniform-wind](20261122-uniform-wind/spec.md)。風下 Hold 維持と移管予測の共有運動は [20261123-hold-handoff-wind](20261123-hold-handoff-wind/spec.md)。運動側の差し替え口 `WindField`（一様実装・挙動不変）は [20261227-wind-field-abstraction](20261227-wind-field-abstraction/spec.md)（spec-84）。シナリオ高度別風 `weather.windProfile` は [20261227-wind-profile](20261227-wind-profile/spec.md)（spec-89）。読取専用 Frontend 表示は [20261227-wind-profile-readout](20261227-wind-profile-readout/spec.md)（spec-100）。セッション中のプロファイル置換 `GET`/`PUT /api/scenario/wind-profile` と Operator WIND PROFILE パネルは [20261228-live-wind-profile](20261228-live-wind-profile/spec.md)（spec-127）。待機時間レグのアウトバウンド風補正は [20261227-hold-leg-timing-wind](20261227-hold-leg-timing-wind/spec.md)（spec-96）。**残り**: シアー・磁方位表示。 |
| 6-2 | ATIS 表示 | ✅ | ★☆☆ | [#71](https://github.com/Futty93/Horus/issues/71) | 使用滑走路 + 一様風 + 空港ごと QNH（hPa）を ATIS 本文・パネルに載せる。[20261122-atis-runway-in-use](20261122-atis-runway-in-use/spec.md)、[20261122-uniform-wind](20261122-uniform-wind/spec.md)、[20261122-atis-qnh](20261122-atis-qnh/spec.md)。**Deferred（スコープ外）**: 高度換算（移行高度／FL・指示高度と真高度）、視程・雲・inHg 併記。 |
| 6-3 | 気象レーダー | 🟡 | ★★★ | [#70](https://github.com/HorusATC/Horus/issues/70) | **合成・シナリオ設定の気象**（リアルタイムフィードなし。実データは後で差し込み可）。セル円の load / `GET /api/scenario/weather` は [20261227-weather-cells-api](20261227-weather-cells-api/spec.md)（spec-86）。高度別風プロファイルは [20261227-wind-profile](20261227-wind-profile/spec.md)（spec-89）。**進捗**: Frontend スライス 1（レイヤー・トグル）[20261227-weather-radar-layer](20261227-weather-radar-layer/spec.md)（spec-87）。マウント取得＋`LOCATION_UPDATE_INTERVAL` ポーリングは [20261227-weather-refresh](20261227-weather-refresh/spec.md)（spec-90）。位置応答のセル進入警報 `weatherAlert` は [20261227-weather-alert](20261227-weather-alert/spec.md)（spec-91）。レーダー表示（`WX` / `WX?`・強度色リング）は [20261227-weather-alert-display](20261227-weather-alert-display/spec.md)（spec-92）。Controller / Operator 左上の気象進入バナー（最大 5 行・MSAW と縦積み）は [20261227-weather-alert-banner](20261227-weather-alert-banner/spec.md)（spec-120）。高度別風プロファイルの読取専用表示は [20261227-wind-profile-readout](20261227-wind-profile-readout/spec.md)（spec-100）。同梱気象サンプルシナリオ（`tokyo-weather-scenario.json`）は [20261227-sample-weather-scenario](20261227-sample-weather-scenario/spec.md)（spec-103）。Home カタログ 6 本目化と `/help` 気象追記（EDIT・FPS WEATHER・WIND PROFILE）は [20261228-home-weather-sample](20261228-home-weather-sample/spec.md)（spec-129）。HEAVY セルのドリフト付きデモと `/help` 気象追記は [20261227-help-weather-drift-docs](20261227-help-weather-drift-docs/spec.md)（spec-124）。セッション `events.jsonl` への気象アラート差分記録は [20261227-session-weather-alert-recording](20261227-session-weather-alert-recording/spec.md)（spec-106）。セッション中のセル置換 `PUT /api/scenario/weather`（`{ cells }`・風プロファイル非変更）は [20261227-weather-update-api](20261227-weather-update-api/spec.md)（spec-107）。セッション中の高度別風置換 `GET`/`PUT /api/scenario/wind-profile` と Operator WIND PROFILE パネルは [20261228-live-wind-profile](20261228-live-wind-profile/spec.md)（spec-127）。Operator ライブ気象セルパネル（ADD/REMOVE/CLEAR・`updateWeather`）は [20261227-weather-cells-operator-ui](20261227-weather-cells-operator-ui/spec.md)（spec-115）。気象セルの高度帯表示フィルタ（レーダー表示の高度帯セレクト、既定 ALL・表示のみ）は [20261227-weather-altitude-band-filter](20261227-weather-altitude-band-filter/spec.md)（spec-105）。任意ドリフト（`driftSpeedKt` / `driftHeadingDeg`・sim 時刻移流・相対速度警報）は [20261227-weather-cell-drift-api](20261227-weather-cell-drift-api/spec.md)（spec-117a）。Operator ドリフト入力 UI と Import 検証は [20261227-weather-cell-drift-ui](20261227-weather-cell-drift-ui/spec.md)（spec-117b）。ドリフト Backend 硬化（同一 simDelta・極 clamp 回帰・PUT heading 検証）は [20261227-drift-be-hardening](20261227-drift-be-hardening/spec.md)（spec-118）。レーダー 5 分予報ベクター（破線予報円・矢印・`HHH/SS`）は [20261227-weather-drift-radar-vector](20261227-weather-drift-radar-vector/spec.md)（spec-119）。レポート気象サマリ（`GET /api/session/report` の加算 `weather`・Operator REPORT）は [20261227-session-report-weather](20261227-session-report-weather/spec.md)（spec-121）。Operator WEATHER CELLS のドリフト一貫性（ADD/REMOVE 前の再 GET・1 s 一覧ポール）は [20261227-weather-cells-drift-consistency](20261227-weather-cells-drift-consistency/spec.md)（spec-122）。行 identity 安定化とインプレース EDIT（[20261227-weather-cell-edit](20261227-weather-cell-edit/spec.md)、spec-125）。Flight Plan Setup の WEATHER オーサリング（cells・drift・windProfile）は [20261227-fps-weather-authoring](20261227-fps-weather-authoring/spec.md)（spec-126）。FPS 経路プレビューへの保存済みセル描画（レーダー色・ドリフト矢印）は [20261228-fps-weather-preview](20261228-fps-weather-preview/spec.md)（spec-128）。FPS プレビュー地図でのセル中心配置（PLACE ON MAP・クリック／ドラッグ）は [20261228-fps-weather-place](20261228-fps-weather-place/spec.md)（spec-133）。Operator 現行気象 JSON ダウンロード（`DOWNLOAD WEATHER`）は [20261228-download-weather](20261228-download-weather/spec.md)（spec-132）。Operator SESSION RECORDING の WEATHER CHANGES（成功した weather / wind-profile / load の `OPERATOR_INPUT` タイムライン）は [20261228-weather-change-timeline](20261228-weather-change-timeline/spec.md)（spec-131）。**残り**: セルの機体運動への影響。 |
---

## フェーズ 7 — マルチユーザー・リアルタイム通信

| # | タスク | 優先度 | 難易度 | Issue | 実装方針のフック |
|---|--------|--------|--------|-------|------------------|
| 7-1 | WebSocket 位置配信 | 🟡 | ★★★ | [#73](https://github.com/Futty93/Horus/issues/73) | 現状 `fetch` ポーリング（`location.ts`）で **約 1/s で足りる**。マルチセクターで遅延・負荷が出たときだけ見直し。 |
| 7-2 | マルチセクター | 🟢 | ★★★ | [#72](https://github.com/Futty93/Horus/issues/72) | 7-1 後。 |

---

## 技術的負債（並行・スロット化）

| # | タスク | 優先度 | 難易度 | Issue | 状態 | コード上のフック |
|---|--------|--------|--------|-------|------|------------------|
| T-1 | ConflictAlert DTO 化 | 🟡 | ★☆☆ | [#74](https://github.com/Futty93/Horus/issues/74) | ✅ | `ConflictAlertDto` / `ConflictStatisticsDto` / `ConflictAlertController` |
| T-2 | `*Service` → `*Controller` 統一 | 🟢 | ★★☆ | [#75](https://github.com/HorusATC/Horus/issues/75) | ✅ | Done [20261226-t2-controller-rename](20261226-t2-controller-rename/spec.md)。`LocationController` ほか 5。BFF パスは URL 凍結のため除外 |
| T-3 | テスト・サンプル・README | 🟡 | ★★☆ | [#76](https://github.com/HorusATC/Horus/issues/76) | ✅ | **Done** [20260509-t3-flight-plan-tests-docs](20260509-t3-flight-plan-tests-docs/spec.md)。マトリクス・`scenario-load-minimal.json`・MANUAL_TEST・Backend/Frontend README |
| T-4 | API 応答時間 | 🟡 | ★★☆ | - | - | 位置一覧のペイロード・シリアライズ・キャッシュ |
| T-5 | テスタビリティ | 🟡 | ★★☆ | - | ✅ | [20260317-backend-testability](20260317-backend-testability/spec.md)。スライス 1 Done: [20261227-backend-testability-slice1](20261227-backend-testability-slice1/spec.md)（`RouteDataRepository`・`TestFixtures`）。スライス 2 Done: [20261227-backend-testability-slice2](20261227-backend-testability-slice2/spec.md)（`MsaDataSource` / `RunwayDataSource` / `AirportDirectory`）。スライス 3 Done: [20261227-backend-testability-slice3](20261227-backend-testability-slice3/spec.md)（`shared/dto` 移動・`ProcedureDirectory`・`LAYER_ALLOW_LIST` 空）。スライス 4 Done: [20261227-backend-testability-slice4](20261227-backend-testability-slice4/spec.md)（`SimulationState`・`GlobalVariables` 削除）。スライス 5 Done: [20261227-backend-testability-slice5](20261227-backend-testability-slice5/spec.md)（`ConflictDetector` / `ConflictAlertService` interface + Impl）。任意残り: `AircraftTestHelper` |
| T-6 | DDD 徹底 | 🟡 | ★★★ | - | - | 集約境界・ドメインイベント |
| T-7 | 設定外部化 | 🟢 | ★☆☆ | - | - | `application.yml` / env |
| T-8 | シナリオ DSL 等 | 🟢 | ★★☆ | - | ⏸ | Deferred（未定義。現状の JSON load / import / export / `autoSpawn` で現行ニーズをカバー） |
| T-9 | RadarCanvas 最適化 | 🟡 | ★★☆ | - | 🔄 | レイヤー分割 Done（[20261227-radar-canvas-layers](20261227-radar-canvas-layers/spec.md)）。見た目不変の描画レジストリ化。気象セル等の次オーバーレイは後続。rAF 依存・poll 間隔は維持。 |
| T-10 | FE 状態管理 | 🟡 | ★★☆ | - | ✅ | 監査: Context 12 分割。`no-explicit-any` error・`strict` + `noUncheckedIndexedAccess`。`any` なし |
| T-11 | Next dev キャッシュ復旧導線 | 🟡 | ★☆☆ | - | ✅ | [20260509-nextjs-dev-cache-recovery](20260509-nextjs-dev-cache-recovery/spec.md) |

---

## 推奨着手順序（コードベース反映版）

1. **Phase 1 の「ドキュメントと DoD の整合」** — ✅ **完了**（[20260509-phase1-flight-plan-setup-spec-alignment](20260509-phase1-flight-plan-setup-spec-alignment/spec.md)）。Issue #45–#47 へコメント・Close は人手。次は **T-3** または **Phase 4** へ。

2. **（並行）T-3** — ✅ **完了**（[20260509-t3-flight-plan-tests-docs](20260509-t3-flight-plan-tests-docs/spec.md)）。次は **Phase 4**（Conflict UI）または Phase 2 残り。

3. **Phase 4 のフロント接続（4-1 強化 → 4-2 / 4-3）** — ✅ **スライス 1・2 完了**  
   BFF・統計ストリップ・シンボル強調（[20260509-phase4-conflict-bff-ui](20260509-phase4-conflict-bff-ui/spec.md)）。ペア数値・強通知（[20260509-phase4-conflict-pair-ui-alerts](20260509-phase4-conflict-pair-ui-alerts/spec.md)）。**残り**: 4-1 の閾値 UI・ペア連動強調（優先度低）。

4. **Phase 2 の残り（2-5 Deferred、2-6 後回し／任意）**  
   2-1・2-2・2-3・2-4・2-6（コア＋Recorded memo 再水和）と 3-1（スクオーク）は実装済み。**新規は主に 2-5（Deferred）。2-6 の POST 認証・任意拡張は後回し**。

5. **Phase 3**  
   3-1 / 3-1b / 3-2 / 3-3 / 3-4 / 3-5 は Done。

6. **Phase 5 → 6 ∥ 7**  
   5-1・5-2・5-3・5-4・5-5 は Done。**5-4** は段階スポーン・定期自動スポーン（API + Operator UI + シナリオ `autoSpawn` ブロック）・難易度プリセット・加重交通ミックス（Backend + Operator UI）・FPS AUTO SPAWN オーサリングまで Done。

```text
Phase 1 spec/Issue 整合 ──→ T-3（並行）
       │
       ├─→ Phase 4（BFF + Conflict UI スライス 1・2）✅
       │
       ├─→ Phase 2 残り（2-5 Deferred; 2-6 後回し／任意）＋ 3-1 / 3-1b ✅
       │
       └─→ Phase 3 ✅ → Phase 5-4（#67）→ Phase 6 ∥ Phase 7
```

---

## 変更履歴

| 日付 | 内容 |
|------|------|
| 2026-12-28 | Flight Plan Setup AUTO SPAWN オーサリング（[20261228-fps-auto-spawn](20261228-fps-auto-spawn/spec.md)、spec-135 / 5-4 / #67）。FPS に AUTO SPAWN（難易度・間隔・上限・テンプレートセット・加重・任意 seed）編集。オフなら `autoSpawn` キーなし。Backend / OpenAPI 非変更。 |
| 2026-12-28 | Operator SESSION RECORDING の WEATHER CHANGES タイムライン（[20261228-weather-change-timeline](20261228-weather-change-timeline/spec.md)、spec-131 / 6-3・5-2 / #70）。成功 2xx の `PUT /api/scenario/weather`・`PUT /api/scenario/wind-profile`・`POST /api/scenario/load` を `OPERATOR_INPUT` から一覧。WEATHER ALERTS と events 取得を共有。Backend / OpenAPI 非変更。 |
| 2026-12-28 | Flight Plan Setup 気象セル地図配置（[20261228-fps-weather-place](20261228-fps-weather-place/spec.md)、spec-133 / 6-3 / #70）。WEATHER の PLACE ON MAP で選択し、経路プレビューのクリック／円内ドラッグで中心緯度・経度を更新（4 小数）。Backend / OpenAPI 非変更。 |
| 2026-12-28 | CI 変更行変異の高速化（[20261228-ci-mutation-speed](20261228-ci-mutation-speed/spec.md)、**Done**）。required は `utility/**` のみ（3 shard 集約、境界またぎ変異は開始側 shard が含む）、non-utility は並列 report-only。incremental cache と明示 concurrency。ゲート意味は不変。 |
| 2026-12-28 | Operator SESSION RECORDING の指示・警報タイムライン（[20261228-session-action-timeline](20261228-session-action-timeline/spec.md)、spec-134 / 5-2・5-3）。折りたたみ INSTRUCTIONS & ALERTS で `OPERATOR_INPUT`（気象除外）と STCA/MSAW 変化を一覧。Backend / OpenAPI 非変更。 |
| 2026-12-28 | Operator 現行気象 JSON ダウンロード（[20261228-download-weather](20261228-download-weather/spec.md)、spec-132 / 6-3 / #70）。WEATHER CELLS に `DOWNLOAD WEATHER`。fresh GET の移流後 cells＋windProfile をシナリオ `weather` 同形で保存。Backend / OpenAPI 非変更。 |
| 2026-12-28 | Home 気象サンプルボタンと `/help` 気象追記（[20261228-home-weather-sample](20261228-home-weather-sample/spec.md)、spec-129 / 6-3 / #70）。`tokyo-weather` を `SAMPLE_SCENARIO_IDS` 末尾（secondary）。`help.weather` p4/p5/p7 と `help.start.li3` を ja/en 更新。Backend / OpenAPI / サンプル JSON 非変更。 |
| 2026-12-28 | Flight Plan Setup 経路プレビュー気象セル描画（[20261228-fps-weather-preview](20261228-fps-weather-preview/spec.md)、spec-128 / 6-3 / #70）。保存済み `weather.cells` をプレビュー地図にレーダー同色で重ね描き。ドリフトは 5 分予報矢印。Backend / OpenAPI 非変更。 |
| 2026-12-28 | セッション中の高度別風プロファイル置換（[20261228-live-wind-profile](20261228-live-wind-profile/spec.md)、spec-127 / 6-1・6-3 / #70）。`GET`/`PUT /api/scenario/wind-profile`（`{ levels }`・空でクリア）。次 tick から GS／トラックに効く。Operator WIND PROFILE（ADD/EDIT/REMOVE/APPLY。未適用のローカル編集は APPLY までポールで保持）。weather PUT / load 非破壊。 |
| 2026-12-27 | Flight Plan Setup 気象オーサリング（[20261227-fps-weather-authoring](20261227-fps-weather-authoring/spec.md)、spec-126 / 6-3 / #70）。FPS に WEATHER（cells・任意 drift・windProfile）編集。空なら `weather` キーなし。Backend / OpenAPI 非変更。 |
| 2026-12-27 | Operator WEATHER CELLS 行安定化とインプレース EDIT（[20261227-weather-cell-edit](20261227-weather-cell-edit/spec.md)、spec-125 / 6-3 / #70）。行 key を index のみにし、EDIT で移流座標を維持したまま属性変更。Backend / OpenAPI 非変更。 |
| 2026-12-27 | `/help` 気象ドキュメントとドリフト付きサンプル（[20261227-help-weather-drift-docs](20261227-help-weather-drift-docs/spec.md)、spec-124 / 6-3 / #70）。WEATHER CELLS・ドリフト予報・WX バナー・REPORT 気象 KPI を ja/en 追記。`tokyo-weather-scenario.json` の HEAVY セルにドリフト。Backend / OpenAPI 非変更。 |
| 2026-12-27 | Operator WEATHER CELLS ドリフト一貫性（[20261227-weather-cells-drift-consistency](20261227-weather-cells-drift-consistency/spec.md)、spec-122 / 6-3 / #70）。ADD/REMOVE 前に現行セルを再 GET して PUT。一覧は `LOCATION_UPDATE_INTERVAL` でポール。静止シナリオ非変更。Backend / OpenAPI 非変更。 |
| 2026-12-27 | Controller / Operator 表示設定・バナーの残日本語ラベルを英語化（[20261227-controller-operator-english-labels](20261227-controller-operator-english-labels/spec.md)、spec-123）。`RADAR DISPLAY` / `DATA BLOCK` ほか。MSAW 通報用語は維持。Backend / OpenAPI 非変更。 |
| 2026-12-27 | セッションレポート気象サマリ（[20261227-session-report-weather](20261227-session-report-weather/spec.md)、spec-121 / 5-3・6-3）。`GET /api/session/report` に加算 `weather`（エピソード・INSIDE/PRED 秒・peakIntensity）。Operator REPORT に WEATHER ALERTS KPI / WEATHER AIRCRAFT。採点非連動。 |
| 2026-12-27 | 気象セル・レーダー 5 分予報ベクター（[20261227-weather-drift-radar-vector](20261227-weather-drift-radar-vector/spec.md)、spec-119 / 6-3 / #70）。ドリフト中セルに破線予報円・矢印・`HHH/SS`。静止パス非変更。Backend / OpenAPI 非変更。 |
| 2026-12-27 | Operator 気象セル・ドリフト UI（[20261227-weather-cell-drift-ui](20261227-weather-cell-drift-ui/spec.md)、spec-117b / 6-3 / #70）。WEATHER CELLS に任意 DRIFT SPEED / HDG。Import `assertWeather` 同境界。REMOVE/ADD でドリフト保持。Backend / OpenAPI 非変更。 |
| 2026-12-27 | 気象セル・ドリフト Backend 硬化（[20261227-drift-be-hardening](20261227-drift-be-hardening/spec.md)、spec-118 / 6-3 / #70）。tick 内同一 `simDeltaSeconds`、極付近 clamp 回帰、PUT `driftHeadingDeg` 範囲外の VALIDATION_ERROR。OpenAPI / Frontend 非変更。 |
| 2026-12-27 | 気象セルのドリフト API（[20261227-weather-cell-drift-api](20261227-weather-cell-drift-api/spec.md)、spec-117a / 6-3 / #70）。任意 `driftSpeedKt` / `driftHeadingDeg`。sim tick で中心移流。警報は相対速度。静止シナリオは互換。Operator UI は後続。 |
| 2026-12-27 | シナリオ Import の任意 `weather` / `autoSpawn` 検証（[20261227-scenario-weather-autospawn-validation](20261227-scenario-weather-autospawn-validation/spec.md)、spec-116 / 1-2）。`parseScenarioJson` が Backend と同境界で cells・windProfile・templateWeights 等を拒否。Backend / OpenAPI 非変更。 |
| 2026-12-27 | Operator ライブ気象セルパネル（[20261227-weather-cells-operator-ui](20261227-weather-cells-operator-ui/spec.md)、spec-115 / 6-3 / #70）。`PUT /api/scenario/weather` を Operator UI から呼び出し（ADD/REMOVE/CLEAR ALL・最大 20）。RadarCanvas は既存 1s ポールで追従。Backend / OpenAPI 非変更。 |
| 2026-12-27 | テスト信頼性（[20261227-test-reliability](20261227-test-reliability/spec.md)、spec-114）。`SimulationSpeedIntegrationTest` の壁時計 sleep を手動 `tick()`＋背景隔離へ置換。`/help` キャプチャ script の重複・`_probe` 掃除と locale 別寸法。本番・OpenAPI 非変更。 |
| 2026-12-27 | `/help` 使い方ガイドへのスクリーンショット埋め込み（[20261227-help-screenshots](20261227-help-screenshots/spec.md)、spec-113）。`npm run help:screenshots` で Playwright 再生成、`public/help/*.webp`、ロケール別（トップ / Flight Plan Setup）と共有画像。Backend / OpenAPI 非変更。 |
| 2026-12-27 | 日本海岸線の詳細化（[20261227-japan-coastline-detail](20261227-japan-coastline-detail/spec.md)、spec-112）。`japan-outline.json` を Natural Earth 1:10m land（public domain）由来の均一簡略化へ差し替え（API 形不変）。鬱陵島・バタン諸島側を除外。チャート海岸線コントラストを上げる。再生成は `Backend/scripts/generate_japan_outline.py`。 |
| 2026-12-27 | Flight Plan Setup の i18n（ja/en）（[20261227-i18n-flight-plan-setup](20261227-i18n-flight-plan-setup/spec.md)、spec-111）。`fps.*` 辞書・ページ上部の言語切替・メッセージキーで保持するステータス（ロケール切替で再描画）。Controller / Operator と共有 `NumericTextInput` は意図的に英語のまま。`/help` に言語方針と WEATHER ALERTS の説明を追加。Backend 非変更。 |
| 2026-12-27 | 研究・実験向け改変歓迎の明示（[20261227-open-modification-notice](20261227-open-modification-notice/spec.md)、spec-110）。ルート／Frontend／Backend README のライセンス節と `/help` 最終セクション（ja/en・TOC 9）。`LICENSE` 本文不変。 |
| 2026-12-27 | Frontend i18n 基盤（ja/en）とアプリ内使い方ガイド `/help`（[20261227-i18n-usage-guide](20261227-i18n-usage-guide/spec.md)、spec-109 / PR [#239](https://github.com/HorusATC/Horus/pull/239)）。型付き辞書・LocaleProvider・言語切替。Controller / Operator / Flight Plan Setup 本文は後続。 |
| 2026-12-27 | セッション気象アラート・タイムライン（[20261227-session-weather-alert-timeline](20261227-session-weather-alert-timeline/spec.md)、spec-108 / 6-3・5-2 / PR [#238](https://github.com/HorusATC/Horus/pull/238)）。Operator SESSION RECORDING に折りたたみ WEATHER ALERTS。`events.jsonl` の `WEATHER_ALERT_CHANGE` を一覧。REPORT・採点・Backend 非変更。 |
| 2026-12-27 | セッション中の気象セル置換 API（[20261227-weather-update-api](20261227-weather-update-api/spec.md)、spec-107 / 6-3 / #70）。`PUT /api/scenario/weather` で cells を置換（空配列でクリア・風プロファイル非変更）。GET 同形応答。Frontend UI なし。 |
| 2026-12-27 | 気象セルの高度帯表示フィルタ（[20261227-weather-altitude-band-filter](20261227-weather-altitude-band-filter/spec.md)、spec-105 / 6-3 / #70 / #236）。レーダー表示の「気象セル」直下に高度帯 `<select>`（ALL / SFC–10000 / 10000–FL200 / FL200–FL300 / FL300–FL400 / FL400+、既定 ALL）を追加し、帯に重なるセル塗り／輪郭だけを描画。ALL・トグル OFF・高度なしセルは従来どおり。Backend / API 非変更。 |
| 2026-12-27 | セッション気象アラート記録（[20261227-session-weather-alert-recording](20261227-session-weather-alert-recording/spec.md)、spec-106 / 6-3・5-2）。`WEATHER_ALERT_CHANGE` を events.jsonl に加算。レポート・採点・OpenAPI・Frontend 非変更。 |
| 2026-12-27 | Backend テスタビリティ T-5 スライス 5（[20261227-backend-testability-slice5](20261227-backend-testability-slice5/spec.md)）。`ConflictDetector` / `ConflictAlertService` を interface + Impl に分離。T-5 ✅。API 不変。 |
| 2026-12-27 | 同梱気象サンプルシナリオ（[20261227-sample-weather-scenario](20261227-sample-weather-scenario/spec.md)、spec-103 / 6-3 / #70 / #232）。`tokyo-weather-scenario.json`（東京アプローチ 3 機・気象セル HEAVY/MODERATE/LIGHT・windProfile 0/10000/30000/40000 ft）を Home カタログ外に同梱。Backend / API 非変更。 |
| 2026-12-27 | Backend テスタビリティ T-5 スライス 4（[20261227-backend-testability-slice4](20261227-backend-testability-slice4/spec.md)）。`GlobalVariables` → 注入可能 `SimulationState`。残りは ConflictDetector / ConflictAlertService の interface 化。API 不変。 |
| 2026-12-27 | auto-spawn / 段階スポーン統合テストの背景 tick フレーク解消（[20261227-deflake-tick-scheduler-tests](20261227-deflake-tick-scheduler-tests/spec.md)、spec-101）。テスト側で `SimulationTickScheduler` を shutdown＋drainし、AfterEach で reschedule。本番・API 非変更。 |
| 2026-12-27 | 高度別風プロファイルの Frontend 読取専用表示（[20261227-wind-profile-readout](20261227-wind-profile-readout/spec.md)、spec-100 / 6-3 / #70 / #229）。既存の気象ポーリングで任意 windProfile を読み、レーダー表示の気象セル設定直下に高度昇順で表示。プロファイル無しは従来表示。Backend / API 非変更。 |
| 2026-12-27 | Backend テスタビリティ T-5 スライス 3（[20261227-backend-testability-slice3](20261227-backend-testability-slice3/spec.md)）。DTO を `shared/dto` へ純移動・`ProcedureDirectory` 依存逆転。`LAYER_ALLOW_LIST` 5→0。残りは `GlobalVariables` / `SimulationStateProvider`。6-2 の残り表記を Deferred に整理。API 不変。 |
| 2026-12-27 | 加重交通ミックス Operator UI（[20261227-weighted-traffic-mix-ui](20261227-weighted-traffic-mix-ui/spec.md)、spec-98 / 5-4 / #67）。テンプレごと WEIGHT select・全 1 でキー省略・status MIX 表示。5-4 ✅。 |
| 2026-12-27 | 加重交通ミックス Backend（[20261227-weighted-traffic-mix-backend](20261227-weighted-traffic-mix-backend/spec.md)、spec-97 / 5-4 / #67）。任意 `templateWeights`（1..10）。省略時は従来シーケンス。Operator UI は後続。 |
| 2026-12-27 | Backend テスタビリティ T-5 スライス 2（[20261227-backend-testability-slice2](20261227-backend-testability-slice2/spec.md)）。`MsaDataSource` / `RunwayDataSource` / `AirportDirectory` 依存逆転。`LAYER_ALLOW_LIST` 7→5。T-10 ✅・T-8 ⏸・5-4 残りを加重交通ミックス Deferred。API 不変。 |
| 2026-12-27 | Hold 時間レグのアウトバウンド風補正（[20261227-hold-leg-timing-wind](20261227-hold-leg-timing-wind/spec.md)、3-2 / spec-96）。AIM 5-3-8 直接フィードバック。API 非変更。3-2 を ✅。 |
| 2026-12-27 | Backend テスタビリティ T-5 スライス 1（[20261227-backend-testability-slice1](20261227-backend-testability-slice1/spec.md)）。`RouteDataRepository` 依存逆転・`TestFixtures`。API 不変。 |
| 2026-12-27 | 気象進入アラート・バナー（[20261227-weather-alert-banner](20261227-weather-alert-banner/spec.md)、spec-120 / 6-3 / #70）。Controller / Operator 左上に英語 WX バナー（最大 5 行・MSAW と縦積み）。API 非変更。 |
| 2026-12-27 | 気象セル進入アラート表示（[20261227-weather-alert-display](20261227-weather-alert-display/spec.md)、spec-92 / 6-3 / #70）。`weatherAlert` を polledMapped し `WX`/`WX?` と強度色リング。バナー・追加ポールなし。 |
| 2026-12-27 | 気象セル進入アラート（[20261227-weather-alert](20261227-weather-alert/spec.md)、spec-91 / 6-3 / #70）。`AircraftLocationDto.weatherAlert`（INSIDE/PREDICTED・120 s）。セッション記録なし。気象トグルは描画のみ。 |
| 2026-12-27 | シナリオ高度別風プロファイル（[20261227-wind-profile](20261227-wind-profile/spec.md)、spec-89 / 6-1・6-3）。`weather.windProfile` on load、`AltitudeWindProfileField`、プロファイル中は ATIS 風と独立。 |
| 2026-12-27 | 気象セル取得のポーリング（[20261227-weather-refresh](20261227-weather-refresh/spec.md)、spec-90 / 6-3 / #70）。マウント一回取得を維持し、`LOCATION_UPDATE_INTERVAL` で再取得。失敗時は前回セル保持。 |
| 2026-12-27 | 気象レーダー Frontend スライス 1（[20261227-weather-radar-layer](20261227-weather-radar-layer/spec.md)、spec-87 / 6-3 / #70）。`weather` レイヤー・マウント時一回取得・表示トグル。 |
| 2026-12-27 | シナリオ合成気象セル API（[20261227-weather-cells-api](20261227-weather-cells-api/spec.md)、spec-86 / 6-3 / #70）。`weather.cells` on load + `GET /api/scenario/weather`。機体影響なし。実データ差し替え口 `WeatherCellProvider`。 |
| 2026-12-27 | RadarCanvas レイヤー分割（[20261227-radar-canvas-layers](20261227-radar-canvas-layers/spec.md)、T-9 / spec-85）。描画を順序付きレイヤーレジストリへ。見た目・ポーリング挙動は不変。気象セルは後続。 |
| 2026-12-27 | AUTO SPAWN 難易度プリセット（[20261227-auto-spawn-difficulty-presets](20261227-auto-spawn-difficulty-presets/spec.md)、spec-83 / #67）。DIFFICULTY select（EASY/NORMAL/HARD/CUSTOM）で interval/cap を一括設定。 |
| 2026-12-27 | シナリオ load の任意 `autoSpawn` ブロック（[20261227-scenario-auto-spawn-block](20261227-scenario-auto-spawn-block/spec.md)、spec-82 / #67）。load 成功時に `/start` と同ルールで ON。 |
| 2026-12-27 | 風場抽象 `WindField`（[20261227-wind-field-abstraction](20261227-wind-field-abstraction/spec.md)、spec-84 / 6-1）。一様実装で挙動・API 不変。高度別・シナリオ風場・実データの下地。Frontend 非変更。 |
| 2026-12-27 | Operator AUTO SPAWN パネル（[20261227-auto-spawn-operator-ui](20261227-auto-spawn-operator-ui/spec.md)、spec-80 / #67 第2スライス）。API + UI を 5-4 に反映。 |
| 2026-12-27 | オプトイン定期自動スポーン API（既定 OFF）（[20261227-auto-spawn-api](20261227-auto-spawn-api/spec.md)、spec-79 / #67 第1スライス）。 |
| 2026-12-27 | レンジリング距離ラベルを方位目盛 ON 時に北東へ移し、履歴ドットの点数・間隔 UI を追加（[20261227-radar-ring-label-and-track-history-setting](20261227-radar-ring-label-and-track-history-setting/spec.md)、spec-78）。2-1 拡張 Done。 |
| 2026-12-27 | 真方位コンパスローズ（方位目盛）をレーダーに追加（[20261227-compass-rose-true-bearing](20261227-compass-rose-true-bearing/spec.md)、spec-77）。 |
| 2026-12-27 | Hold AS PUBLISHED UI（[20261227-hold-as-published-ui](20261227-hold-as-published-ui/spec.md)、3-2 Frontend / spec-93）。SelectFixMode `AS PUBLISHED` チェックボックス。オン時は明示入方向・旋回・レグを省略。待機レグ時間の公式風補正は [20261227-hold-leg-timing-wind](20261227-hold-leg-timing-wind/spec.md)。 |
| 2026-12-27 | Hold AS PUBLISHED API（[20261227-hold-as-published-api](20261227-hold-as-published-api/spec.md)、3-2 Backend / spec-81）。`HoldRequestDto.asPublished` オプトインで省略フィールドのみ公示ホールディングから埋める。手続き自動飛行はしない。Frontend UI は [20261227-hold-as-published-ui](20261227-hold-as-published-ui/spec.md)。 |
| 2026-12-27 | InstructionMemo pending RECORD の A→B→A 復帰で成功結果を捨てないよう、適用判定を選択コールサインへ（[20261227-instruction-memo-pending-record-return](20261227-instruction-memo-pending-record-return/spec.md)、spec-76）。 |
| 2026-12-27 | InstructionMemo の Recorded memo を機体切替時に `atcClearance` から再水和（[20261227-instruction-memo-rehydration](20261227-instruction-memo-rehydration/spec.md)、spec-75）。2-6 を ✅（後回し／任意のみ残す）。3-1b を実装済みに更新（`c4c2b30`）。 |
| 2026-12-27 | ロードマップ／子 spec の実装状況整合（[20261227-roadmap-reconciliation](20261227-roadmap-reconciliation/spec.md)、spec-74）。4-2/4-3/3-1/5-1/5-2 を実装済みに更新、2-6 は残りを明記、5-4 は #67 残りを明記。製品コード非変更。 |
| 2026-12-27 | シナリオ任意フィールド検証（[20261227-scenario-optional-fields-validation](20261227-scenario-optional-fields-validation/spec.md)、1-2 / spec-73）。`assertDepart` / `assertProcedureRefs` / `assertAtisSeeds`。Backend 非変更。 |
| 2026-12-26 | シナリオ `flightPlan` 詳細バリデーション + int32（[20261226-scenario-flight-plan-validation](20261226-scenario-flight-plan-validation/spec.md)、1-2 / spec-72）。`assertFlightPlan`・共有 int32・重複 callsign。Backend 非変更。 |
| 2026-12-20 | シナリオ `initialPosition` 詳細バリデーション（[20261220-scenario-initial-position-validation](20261220-scenario-initial-position-validation/spec.md)、1-2 / spec-71 / #83）。`assertInitialPosition`・6 フィールド検証。Backend 非変更。 |
| 2026-12-20 | Holding EAT UI（[20261220-hold-eat-ui](20261220-hold-eat-ui/spec.md)、3-2 Frontend / spec-70）。SelectFixMode `EAT (HHMM)` 入力とレーダー `HLD ... EAT HHMM`。Hold EAT（API + UI）完了。 |
| 2026-12-20 | Holding EAT API（[20261220-hold-eat-api](20261220-hold-eat-api/spec.md)、3-2 Backend / spec-69）。`HoldRequestDto.eatTime`（HHMM）と位置 API `holding.eatTime`。`efcTime` と独立。Frontend EAT UI は spec-70。 |
| 2026-12-20 | データブロック ETA の UTC/JST 切替（[20261220-eta-timezone-toggle](20261220-eta-timezone-toggle/spec.md)、2-3 / spec-68 / #91）。`etaTimeZone`・設定ラジオ・`formatEtaHhMm`。Backend 非変更。 |
| 2026-12-20 | 動的 ETA API（[20261220-dynamic-eta-api](20261220-dynamic-eta-api/spec.md)、Issue #43 / spec-67）。位置ポーリングで残ルート距離÷対地速度の ISO-8601 UTC ETA。`SessionRecorder` シミュレーション時刻。Frontend 不変。 |
| 2026-12-20 | セクターハンドオフ UI（[20261220-sector-handoff-ui](20261220-sector-handoff-ui/spec.md)、3-4 Frontend / spec-64）。`Aircraft.sectorHandoff` 写像・データブロック `H/O`・Operator `SECTOR HANDOFF` パネル。Roadmap 3-4 / #58 完了。 |
| 2026-12-20 | セクターハンドオフ API（[20261220-sector-handoff-api](20261220-sector-handoff-api/spec.md)、3-4 Backend / spec-63）。`POST /api/aircraft/{callsign}/sector-handoff` と `WaypointAction.HANDOFF` 通過トリガ、位置 DTO `sectorHandoff`。Frontend UI（spec-64）は後続。 |
| 2026-12-20 | 緊急事態フラグ API（[20261220-emergency-flag-api](20261220-emergency-flag-api/spec.md)、5-5 Backend / spec-61）。`POST /api/aircraft/{callsign}/emergency` と位置 DTO `emergency`。スコーク表示とは独立。Frontend UI（spec-62）は後続。 |
| 2026-12-20 | 緊急事態フラグ UI（[20261220-emergency-flag-ui](20261220-emergency-flag-ui/spec.md)、5-5 Frontend / spec-62）。`Aircraft.emergency` 写像・データブロック `MAYDAY`/`PAN PAN`・Operator `EMERGENCY` パネル。Roadmap 5-5 / #68 完了。 |
| 2026-12-20 | Holding EFC UI（[20261220-hold-efc-ui](20261220-hold-efc-ui/spec.md)、3-2 Frontend / spec-66）。SelectFixMode `EFC (HHMM)` 入力とレーダー `HLD ... EFC HHMM`。Hold EFC（API + UI）完了。 |
| 2026-12-20 | Holding EFC API（[20261220-hold-efc-api](20261220-hold-efc-api/spec.md)、3-2 Backend / spec-65）。`HoldRequestDto.efcTime`（HHMM）と位置 API `holding.efcTime`。Frontend EFC UI は spec-66。 |
| 2026-12-20 | セッション採点 UI（[20261220-session-scoring-ui](20261220-session-scoring-ui/spec.md)、5-3 v2 Frontend / spec-60）。Operator REPORT に SCORING / DEDUCTIONS を表示。5-3 完了。 |
| 2026-12-20 | セッション採点 API（[20261220-session-scoring-api](20261220-session-scoring-api/spec.md)、5-3 v2 Backend / spec-59）。`GET /api/session/report` に `scoring` を加算。Frontend 採点 UI（spec-60）は後続。 |
| 2026-12-20 | 通過高度制限 UI（[20261220-crossing-altitude-restriction-ui](20261220-crossing-altitude-restriction-ui/spec.md)、3-3 Frontend / spec-53）。Operator `CROSSING ALTITUDE` パネルと BFF rewrite。 |
| 2026-12-20 | 通過高度制限 API（[20261220-crossing-altitude-restriction-api](20261220-crossing-altitude-restriction-api/spec.md)、3-3 Backend / spec-52）。`POST /api/aircraft/{callsign}/altitude-constraint`。Frontend UI は未着手。 |
| 2026-12-20 | セッション集計レポート UI（[20261220-session-report-ui](20261220-session-report-ui/spec.md)、5-3 v1 Frontend）。SESSION RECORDING 内 REPORT 節でオンデマンド集計表示と JSON ダウンロード。 |
| 2026-12-20 | セッション集計レポート API（[20261220-session-report-api](20261220-session-report-api/spec.md)、5-3 v1）。`GET /api/session/report` が操作・STCA/MSAW の件数と継続秒を返す。採点 UI・重みは範囲外。 |
| 2026-12-20 | API 契約を `openapi.json` 1 本にし Frontend 型を生成、素通し BFF を `rewrites` に置換（[20261220-api-contract-types](20261220-api-contract-types/spec.md)、G7）。`middleware` で Origin を落とす。 |
| 2026-12-13 | verify-horus スキルと機能マップ（[20261213-verify-skill](20261213-verify-skill/spec.md)）。`verify.mjs run` で 22 チェック、`check-doc-facts` の FEATURE 節、常時読み込み文書の削減。Backend / `.github` は不変。 |
| 2026-12-13 | 空港を型にする: AirportIcao / AirportIata / Airport / AirportCatalog、ARP の AIP 照合（[20261213-airport-type](20261213-airport-type/spec.md)） |
| 2026-12-13 | Frontend のレイヤー境界（ESLint）と距離・方位の単一定義源、context 型の types 移設、resetButton 削除（[20261213-frontend-boundaries](20261213-frontend-boundaries/spec.md)） |
| 2026-12-13 | Backend の重複統合: 機体ごとの最大危険度、距離の平面近似、死んだ距離キャッシュ、地球半径と距離実装の規則（[20261213-backend-dedupe](20261213-backend-dedupe/spec.md)） |
| 2026-12-13 | Backend の死コードとルートの残骸の削除、未参照クラス規則、405（[20261213-backend-dead-code](20261213-backend-dead-code/spec.md)） |
| 2026-12-20 | セッション記録の Operator ダウンロード UI（[20261206-session-download-ui](20261206-session-download-ui/spec.md)）。`rewrites` で `/api/session/*` を転送し、SESSION RECORDING パネルから CSV / JSONL を保存。 |
| 2026-12-06 | セッション記録 v1（[20261206-session-recording](20261206-session-recording/spec.md)）。航跡 CSV・操作/警報 JSONL・summary をメモリから GET。シナリオ load でリセット。Frontend / BFF は範囲外。 |
| 2026-12-06 | エージェント向け文書の整理と事実 lint（[20261206-doc-prune-and-fact-lint](20261206-doc-prune-and-fact-lint/spec.md)）。常時注入の削減、`check-doc-facts`、PR 本文の差分ゲート。製品コード不変。 |
| 2026-12-06 | コード規約のうち機械検査できるものをテストと lint に移す（[20261206-code-rule-checks](20261206-code-rule-checks/spec.md)）。ArchitectureRules・README API 表・`type="number"` 禁止・STCA 見出しスクロール・WAKE 360°ラップ。製品挙動は不変。 |
| 2026-12-06 | 検出器と conflict API の適用間隔一致をテストで固定し、WAKE H-M 再現 JSON を追加（[20261206-wake-detector-api-agreement](20261206-wake-detector-api-agreement/spec.md)）。表・Frontend・既定サンプルは不変。 |
| 2026-12-06 | MSAW 交差進入廊で対地トラック 30° 以内の末端を優先（[20261206-msaw-heading-aligned-corridor](20261206-msaw-heading-aligned-corridor/spec.md)）。16L 平行偏位の誤った RWY 22 選択と廊抜け誤警報を解消。Frontend 進入端距離は位置のみのまま。API・カタログ値不変。 |
| 2026-12-06 | MSAW 境界テストと inclusive 半径・廊抜け予測の修正（[20261206-msaw-boundary-tests](20261206-msaw-boundary-tests/spec.md)）。8/10/5 NM は測地イプシロン付き inclusive。着陸末端越え予測は抑制。進入端 1.0 NM は未満のまま。API・カタログ値・Frontend 不変。 |
| 2026-12-06 | Controller 右パネルで設定が指示メモに重ならないよう 1 本スクロールに変更（[20261206-controller-settings-overlap](20261206-controller-settings-overlap/spec.md)）。API・Operator・メモ検証は不変。 |
| 2026-12-06 | 短い画面でも Instruction memo の入力欄と RECORD がスクロールなしで見えるようにする（[20261206-controller-memo-visible](20261206-controller-memo-visible/spec.md)）。#160 の非重なり契約は維持。 |
| 2026-12-06 | 設定・フライトプランの数値欄を `NumericTextInput` に統一（[20261206-numeric-text-input](20261206-numeric-text-input/spec.md)）。`type="number"` 廃止、Enter/blur 確定、範囲は `numericFieldRules`。矢印・ホイール刻みなし。 |
| 2026-11-30 | 指示入力の拒否ドラフト保持と props 同期をテストで固定（[20261130-instruction-draft-sync-tests](20261130-instruction-draft-sync-tests/spec.md)）。API・整数規則は不変。プレースホルダ `"0"` 削除。機体切替で Current state を消し、切替前の 3 秒間隔 fetch 結果も捨てる。 |
| 2026-11-29 | レビュー品質ゲート（[20261129-review-quality-gates](20261129-review-quality-gates/spec.md)、**Done**）。変更行の変異テスト・PR 自己点検ルール・本文必須見出し・`toFixed(0)` 禁止・未編集 blur helper。API・シミュレーション不変。 |
| 2026-11-29 | 指示入力（メモ / ControlAircraft / InputAircraftInfo）は十進整数のみ（[20261129-instruction-input-integers](20261129-instruction-input-integers/spec.md)）。`1e3`・小数は拒否。針路 361 はクランプしない。API 不変。 |
| 2026-11-29 | 拒否した巡航高度を速度・経路保存後も保持（[20261129-rejected-altitude-preserved](20261129-rejected-altitude-preserved/spec.md)）。機ごと・O/D グループ。API 不変。 |
| 2026-11-29 | 管制指示・巡航高度入力の 100 ft 刻み（[20261129-altitude-input-100ft](20261129-altitude-input-100ft/spec.md)）。確定時に倍数以外は拒否。開始高度・JSON 取り込み・Backend は不変。ICAO Doc 9432 §2.4。 |
| 2026-11-29 | 表示値の一貫性（[20261129-display-value-consistency](20261129-display-value-consistency/spec.md)）。予測のみ STCA 行の CPA 鉛直ラベル、Instruction memo 等の整フィート表示。API・シミュレーション不変。 |
| 2026-11-29 | STCA に適用水平基準を示す（[20261129-separation-minimum-indication](20261129-separation-minimum-indication/spec.md)）。DTO 加算・選択パネル・Super（J）。3／5／後続幾何は不変。 |
| 2026-11-29 | 現在の間隔欠如を TCPA 非依存で警報（[20261129-stca-current-violation](20261129-stca-current-violation/spec.md)）。`currentSeparationViolation` 加算。予測フラグ不変。公式 STCA ではない。 |
| 2026-11-29 | 進入端残距離は進入コースへ向かう機にだけ出す（[20261129-threshold-readout-inbound](20261129-threshold-readout-inbound/spec.md)）。選局・MSAW・API 不変。表示層のトラック条件のみ。 |
| 2026-11-29 | 位置ポーリング失敗をレーダー上で示す（[20261129-poll-error-indicator](20261129-poll-error-indicator/spec.md)）。機は残し、琥珀色の途絶表示。API 不変。 |
| 2026-11-29 | VAMOS 出発サンプルを 34L 始端から DEPART で離陸（[20261129-vamos-runway-depart](20261129-vamos-runway-depart/spec.md)）。SID VA 手戻し・出発フェーズ MSAW 抑制。到着既定と `POST /depart` 契約は不変。 |
| 2026-11-29 | 既定到着クイックスタートで UNABLE ALT を出さない（[20261129-quickstart-no-unable-alt](20261129-quickstart-no-unable-alt/spec.md)）。 |
| 2026-11-23 | SID/STAR 高度制約の先読み誘導（[20261123-altitude-constraints](20261123-altitude-constraints/spec.md)）。機種上限内で公示制約を満たし、到達不能はフラグ。10分サンプルは不変。 |
| 2026-11-23 | RNAV SID/STAR 第三スライス（[20261123-rnav-slice3](20261123-rnav-slice3/spec.md)）。AIRAC 1 Nov 2026 の 22 プレートから 114 本（RJTT 66・RJAA 48）を `aip/slice3-20261101.json` としてカタログ結合。割当 API / Operator 空港切替。VISIP・従来方式・ホールド自動・KIAS 自動は未実装。 |
| 2026-11-23 | SID/STAR 第二スライス（[20261123-sid-star-slice2](20261123-sid-star-slice2/spec.md)）。手元 PDF で新規完全コード化は無し。VAMOS FOUR 出発サンプル・`aip/slice2-20261101.json` 目録・不足プレート 48。VISIP／残 SID／RJAA は未コード。 |
| 2026-11-23 | 位置ポーリングの `FetchResult`・通し番号、最寄り中心線滑走路選択、経路折れ線の機体始点（[20261123-frontend-polling-runway](20261123-frontend-polling-runway/spec.md)、PR-D）。 |
| 2026-11-23 | 単一航法モード型と拒否指示の部分更新禁止（[20261123-nav-mode-validate](20261123-nav-mode-validate/spec.md)、PR-C）。`LateralNavigation` sealed、VA 中 Resume 維持、拒否ハンドオフで DEPART 残存、経路再割当で JOIN FINAL 消去。 |
| 2026-11-23 | Hold / タワー移管の風一貫ガイダンス（[20261123-hold-handoff-wind](20261123-hold-handoff-wind/spec.md)）。`Guidance` + 共有 `KinematicStep`。N1／outbound WCA／移管予測を修正。 |
| 2026-11-23 | 既定クイックスタートを RJTT RNAV STAR 到着シナリオに（[20261123-star-quickstart-scenario](20261123-star-quickstart-scenario/spec.md)）。`procedureId` / ATIS シードはシナリオ load に加算。VAMOS・VISIP・KIAS 自動は既定に含めない。 |
| 2026-11-22 | RJTT SID/STAR 第一スライス（[20261122-sid-star](20261122-sid-star/spec.md)、**Done**）。RNAV STAR 15・VAMOS FOUR（TATEYAMA/DRAKY トランジション含む）、割当 API、レーダー経路。VISIP・公示ホールド自動・KIAS は未実装。 |
| 2026-11-22 | ATIS 空港ごと QNH（[20261122-atis-qnh](20261122-atis-qnh/spec.md)）。6-2 の風・QNH・使用滑走路が揃う。高度換算・視程は残課題。 |
| 2026-11-22 | 一様風・GS／トラック・ATIS 風欄（[20261122-uniform-wind](20261122-uniform-wind/spec.md)）。6-1 を完了扱いに更新。シアー・待機時間公式補正は残課題。 |
| 2026-11-22 | 滑走路カタログ拡張（羽田 A/B/C/D・成田 A/B）（[20261122-runway-catalog](20261122-runway-catalog/spec.md)）。12 末端調査値、16R 数値訂正、heading double、RJTT 05 着陸拒否。公式 AIP in force 未照合。 |
| 2026-11-22 | リーダー線・データブロックの自動配置（[20261122-leader-line-auto-placement](20261122-leader-line-auto-placement/spec.md)）。Frontend のみ。8 方位・手動固定。API 変更なし。 |
| 2026-11-22 | 使用滑走路と ATIS 表示（風なし）（[20261122-atis-runway-in-use](20261122-atis-runway-in-use/spec.md)）。`GET`/`PUT /api/atis`、対向末端派生、レーダーパネル。6-1 風モデルは残課題。 |
| 2026-11-22 | 待機の進入セクター（ダイレクト／ティアドロップ／パラレル）（[20261122-hold-entry-sectors](20261122-hold-entry-sectors/spec.md)）。位置 API に任意 `holding.entryProcedure`。公示・EAT/EFC・風は残課題。 |
| 2026-11-22 | 待機の標準率レーストラックと指示経路オーバーレイ（[20261122-hold-racetrack-overlay](20261122-hold-racetrack-overlay/spec.md)）。位置 API に任意 `holding`。公示・セクター・EAT/EFC・風は残課題。 |
| 2026-11-22 | 待機指示の入方向・レグ・左右旋回（[20261122-hold-inbound-leg-turns](20261122-hold-inbound-leg-turns/spec.md)）。3-2 を部分完了に更新。公示パターンは残課題。 |
| 2026-11-22 | Docker なしローカルクイックスタート（[20261122-local-quickstart](20261122-local-quickstart/spec.md)）。`scripts/dev-up.sh` / `verify-quickstart.sh`。台帳の進入復行・タワー移管を実装済みに更新。 |
| 2026-11-22 | 進入端までの距離・時間と測距線（RBL）の Phase 1 spec を追加（[20261122-runway-distance-rbl](20261122-runway-distance-rbl/spec.md)）。台帳は [20261017-terminal-radar-gaps](20261017-terminal-radar-gaps/spec.md)。 |
| 2026-11-21 | Spring Boot 3.3.5 → 4.1.3 アップグレードの spec を追加（[20261121-spring-boot-4-1-upgrade](20261121-spring-boot-4-1-upgrade/spec.md)）。 |
| 2026-10-17 | タワー移管の子 spec を追加（[20261017-tower-handoff](20261017-tower-handoff/spec.md)）。進入復行の次段。 |
| 2026-10-17 | ターミナルレーダーの不足台帳を追加（[20261017-terminal-radar-gaps](20261017-terminal-radar-gaps/spec.md)）。実装は子 spec に分割する。 |
| 2026-10-17 | フライトプラン作成を、空港選択と提案経路で 1 機置ける計画ストリップに変える（[20261017-flight-plan-setup-ux](20261017-flight-plan-setup-ux/spec.md)）。 |
| 2026-10-17 | 進入復行の子 spec を追加（[20261017-go-around](20261017-go-around/spec.md)）。1-4 の次段。 |
| 2026-10-17 | Phase 1 子 spec 4本（IAS / waypoint / separation / runway）を実装完了。 |
| 2026-05-09 | Phase 5-1（シミュレーション速度変更）の着手用 spec を追加（[20260509-phase5-simulation-speed](20260509-phase5-simulation-speed/spec.md)）。ロードマップ 5-1 行にリンク。 |
| 2026-05-09 | Phase 4-1（STCA 視覚強調）は既存の点滅・リング強調で当面運用し、残タスク（閾値 UI・ペア連動強調）は優先度を 🟢 に下げて後回し方針を明記。 |
| 2026-05-09 | Phase 3-2（ホールディング `HOLD`）の着手用 spec を追加（[20260509-phase3-holding-pattern](20260509-phase3-holding-pattern/spec.md)）。 |
| 2026-05-09 | Phase 3-1b（特定 Squawk 強調表示）の着手用 spec を追加（[20260509-phase3-squawk-highlight-filter](20260509-phase3-squawk-highlight-filter/spec.md)）。 |
| 2026-05-09 | Phase 3-1（スクオーク割当・表示）の着手用 spec を追加（[20260509-phase3-squawk-assignment-display](20260509-phase3-squawk-assignment-display/spec.md)）。 |
| 2026-05-09 | 2-5（セクター境界線）は公式データ整備コストを踏まえて Deferred に更新。調査メモを [20260509-phase2-sector-boundary-lines](20260509-phase2-sector-boundary-lines/spec.md) に追記。 |
| 2026-05-09 | Phase 2-5（セクター境界線）の着手用 spec を追加（[20260509-phase2-sector-boundary-lines](20260509-phase2-sector-boundary-lines/spec.md)）。 |
| 2026-05-09 | Next.js 開発時の `.next` chunk 欠損対策 spec を追加（[20260509-nextjs-dev-cache-recovery](20260509-nextjs-dev-cache-recovery/spec.md)）。 |
| 2026-05-09 | Phase 4 スライス 2 着手用 spec: ペア数値・強通知（[20260509-phase4-conflict-pair-ui-alerts](20260509-phase4-conflict-pair-ui-alerts/spec.md)）。フェーズ 4 表・ギャップ・着手順にリンク。 |
| 2026-05-09 | Phase 4 スライス: Conflict BFF・STCA ストリップ・シンボル強調（[20260509-phase4-conflict-bff-ui](20260509-phase4-conflict-bff-ui/spec.md)）。4-1/4-3 を部分完了に更新。 |
| 2026-05-09 | T-3 完了（テスト・サンプル・README・マトリクス）。着手順 2 を完了扱いに。 |
| 2026-05-09 | T-3 着手用 spec 追加: [20260509-t3-flight-plan-tests-docs](20260509-t3-flight-plan-tests-docs/spec.md)。T-3 行・着手順 2 にリンク。 |
| 2026-05-09 | Phase 1 子 spec 整合実施（1-2〜1-4 を Done 扱いに更新）。着手順 1 を完了扱いに。 |
| 2026-05-09 | Phase 1 着手用 spec 追加: [20260509-phase1-flight-plan-setup-spec-alignment](20260509-phase1-flight-plan-setup-spec-alignment/spec.md)。推奨着手順 1 にリンク。 |
| 2026-05-09 | コードベース照合: Backend/Frontend マップ、Phase 1〜4 の実装状況列、着手順の更新（2-1/2-2/2-4 実装済みを反映）。 |
| 2026-05-09 | Phase 1 の進捗・ギャップ・T-3 対応づけ。 |
| 2026-03-11 | 初版ロードマップ |
