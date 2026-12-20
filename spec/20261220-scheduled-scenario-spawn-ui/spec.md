# シナリオ段階スポーン Operator UI（`GET /api/scenario/scheduled`）— ロードマップ 5-4 Frontend（spec-55）

## メタデータ

- **Status**: Done（Frontend）
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Backend [20261220-scheduled-scenario-spawn-api](../20261220-scheduled-scenario-spawn-api/spec.md)
- **リポジトリ配置**: `spec/20261220-scheduled-scenario-spawn-ui/spec.md`
- **前提 main**: `5e30488a81c59f23577c74aff449977b8425d7d1`
- **スロット**: Frontend 中心。`Backend/**`・`Frontend/types/api.generated.ts`・`/controller`・`controllerSidePanel`・既存サンプル JSON・`.github/**`・`docker-compose.yml` は触らない。

## 概要

Backend の段階スポーン API を Operator 右パネルで可視化する。`GET /api/scenario/scheduled` を 1 秒ポーリングし、保留中スポーンのカウントダウンを表示する。クライアント側で `spawnTime` を厳格検証し、段階デモ JSON（Home カタログ外）を同梱する。

## 背景・課題

### 現状

- Backend は `spawnTime` と `GET /api/scenario/scheduled` を提供済みだが、Frontend の rewrite・型付き取得・UI が無い。
- 即時シナリオではキューが空でもサイドバーを汚さない必要がある。

### 課題（Problem Statement）

- 訓練者が「いつ次機がスポーンするか」を Operator 画面から確認できない。
- シナリオ JSON の不正 `spawnTime` をクライアントで早期に拒否できない。

### なぜ今か（Motivation）

5-4 Backend（spec-54）が main に入り、Frontend UI が残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: `backendRewrites` に `/api/scenario/scheduled` を追加。`utility/api/scheduledSpawns.ts` で timeout・AbortSignal・discriminated result・厳格パーサ。`scenario.ts` で `spawnTime` 境界検証と load 応答の件数パース。
2. **D2**: `scheduledSpawnFormat` の純関数と `ScheduledSpawnsPanel`（Settings Area: SimulationControl と SessionRecording の間）。`scheduledCount === 0` と初回前は `null`。
3. **D3**: `public/samples/tokyo-staggered-arrival.json`（有効ルート + 段階 `spawnTime`）。`BUNDLED_JSON_NOT_IN_CATALOG` 登録。Home 6 本目ボタンは作らない。
4. **D4**: 単体テスト一式。`utility/**` 変更行の変異 Survived/NoCoverage = 0。Frontend 品質ゲートと 1440×900 スクショ。
5. **D5**: README / 本 spec / roadmap 更新。Flight Plan Setup の `spawnTime` 編集 UI は後続。

### 検討した他案（Alternatives Considered）

- **Controller にも出す**: Operator 専用の訓練操作面に閉じる方針のため不採用。
- **Home に 6 本目ボタン**: 既存カタログ UX を崩すため不採用（JSON 同梱のみ）。

### トレードオフ（Trade-offs）

- **メリット**: 即時シナリオでは UI が増えず、段階シナリオだけ可視化される。
- **デメリット**: Flight Plan Setup での `spawnTime` 編集は未実装（後続）。

---

## 完了条件（Success Criteria）

- [x] rewrite + typed fetch + `spawnTime` / load counts
- [x] Operator `ScheduledSpawnsPanel`（ポーリング・非表示条件・エラー表示）
- [x] staggered サンプル（カタログ外）
- [x] テスト / mutation 0 / Frontend ゲート
- [x] README / roadmap / 本 spec

---

## 影響範囲

- **Frontend**: `backendRewrites`、`scheduledSpawns.ts`、`scenario.ts`、`scheduledSpawnFormat.ts`、`scheduledSpawnsPanel.tsx`、`operator/page.tsx`、サンプル JSON、README、テスト
- **spec**: 本ファイル、`spec/spec.md` 5-4 行
- **触れない**: Backend、生成型、Controller、既存サンプル、`.github`、`docker-compose.yml`

---

## 検証

- [x] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed`（utility 変更行 Survived/NoCoverage = 0）
- [x] `python3 .github/scripts/check_pr_body.py --diff`
- [x] `node scripts/check-doc-facts.mjs`
