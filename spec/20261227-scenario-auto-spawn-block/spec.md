# シナリオ load の任意 autoSpawn ブロック（ロードマップ 5-4 / spec-82）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、[spec/20261227-auto-spawn-api](../20261227-auto-spawn-api/spec.md)
- **リポジトリ配置**: `spec/20261227-scenario-auto-spawn-block/spec.md`
- **前提 main**: `17b8018993b0f7636f148583158909d050188724`
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` は生成で加算のみ。サンプルシナリオ・Frontend UI・難易度プリセットは触らない。

## 概要

`POST /api/scenario/load` のリクエストに任意の `autoSpawn` ブロックを追加する。存在するとき、load 成功後に定期自動スポーンが ON になり、`POST /api/scenario/auto-spawn/start` と同じルールで最初のスポーンは load 時点の sim 時刻 + interval。欠如または null のときは従来どおり OFF＋リセットのみ。

## 背景・課題

### 現状

- 定期自動スポーンは load 後に別途 `/auto-spawn/start` が必要。シナリオ JSON だけでは ON にできない。

### 課題（Problem Statement）

- 難易度／プリセットがシナリオ読込と同時にトラフィック維持を始められない。

### なぜ今か（Motivation）

auto-spawn API（spec-79）と Operator UI（spec-80）が揃い、シナリオ側のオプトイン配線が次のスライス。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `ScenarioLoadDto.autoSpawn` は `AutoSpawnStartRequestDto` と同形（interval 5..3600、cap 1..100、templates 1..20、任意 seed）。`enabled` フラグなし。テンプレは必須でシナリオ機体から取らない。応答ボディは不変。
2. **D2**: 既存 load 検証がすべて通ったあとだけブロックを検証。`/start` と同じ順（initialPosition → 飛行計画 → procedure → depart）。型不正は既存 `JSON_PARSE_ERROR`。不正ブロックは pause／reset／clear しない。ネストの bean-validation 形をテストで固定。共有バリデータ利用時は `/start` の挙動・順序・文言を同一に保つ。
3. **D3**: 検証は pause 前。`autoSpawnScheduler.start` は `replacePendingDuringReset` 成功後のみ（リセットコールバック内では呼ばない）。`AutoSpawnScheduler` / `ScenarioSpawnScheduler` / `SimulationTickScheduler` / `SpawnWithFlightPlanDto` は変更しない。ロック順: scenario → auto-spawn → SessionRecorder。
4. **D4**: 欠如／null／有効／2 回目 load で OFF／不正各種／優先度／型不正／OpenAPI・ApiContract。
5. **D5**: 本 spec、`spec/spec.md` の 5-4 と履歴、Backend/README・ルート README、wiki ノート。サンプルシナリオは変更しない。

### 検討した他案（Alternatives Considered）

- **`enabled` フラグ付き**: テンプレ必須と矛盾しやすいため不採用。
- **シナリオ機体をテンプレ流用**: D1 で明示的に拒否。

### トレードオフ（Trade-offs）

- **メリット**: シナリオ JSON だけで定期交通を開始できる（後方互換）。
- **デメリット**: ネスト検証を controller 内で遅延実行するため、`@Valid` カスケードは使わない。

---

## 完了条件（Success Criteria）

- [x] 任意 `autoSpawn`；欠如／null は従来どおり OFF
- [x] 有効ブロックで load 後 ON、最初のスポーンは t=interval
- [x] 不正は既存状態を触らず、既存 load エラーが優先
- [x] OpenAPI / 生成型 / README / テスト / ロック順

---

## 影響範囲

- **Backend**: `ScenarioLoadDto`、`ScenarioController`、`AutoSpawnRequestSupport`（共有）、`AutoSpawnController`（委譲）、`openapi.json`、テスト、README
- **Frontend**: `types/api.generated.ts` のみ
- **触れない**: サンプルシナリオ、Frontend UI、スケジューラ本体、`SpawnWithFlightPlanDto`

---

## 検証

- [x] `cd Backend && ./gradlew spotlessCheck test`
- [x] `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'`
- [x] `cd Frontend && npm ci && npm run api:generate && npm run api:check && npm run typecheck && npm run lint && npm run knip && npm test`
