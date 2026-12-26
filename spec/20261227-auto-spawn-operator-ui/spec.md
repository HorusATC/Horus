# 定期自動スポーン Operator UI（AUTO SPAWN パネル）— ロードマップ 5-4 Frontend（spec-80 / #67）

## メタデータ

- **Status**: implemented
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-4（[#67](https://github.com/HorusATC/Horus/issues/67)）、Backend [20261227-auto-spawn-api](../20261227-auto-spawn-api/spec.md)
- **リポジトリ配置**: `spec/20261227-auto-spawn-operator-ui/spec.md`
- **前提 main**: `4fa219e6`
- **スロット**: Frontend 中心。`Backend/**`・`Frontend/types/api.generated.ts`・`openapi.json`・Controller UI・context provider・seed 入力・カスタムテンプレは触らない。

## 概要

merged 済みの auto-spawn API（spec-79）を Operator 右パネルで操作・監視する。間隔・上限機数・テンプレートセットを選び、開始／再適用／停止し、状態と次スポーンまでのカウントダウンを表示する。

## 背景・課題

### 現状

- Backend は `GET`/`POST /api/scenario/auto-spawn` を提供済みだが、Frontend の rewrite・型付き取得・UI が無い。

### 課題（Problem Statement）

- 訓練者が Operator 画面から定期交通を開始・停止・監視できない。

### なぜ今か（Motivation）

5-4 Backend（spec-79）が main に入り、Operator UI が残タスク。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1**: Operator のみ。`ScheduledSpawnsPanel` の直後・`SessionRecordingPanel` の直前に常時表示の AUTO SPAWN パネル。`<select>` で interval / maxAircraft / template set（`SAMPLE_SCENARIOS` 由来）。START は `seed` 省略。ON 中は RESTART / APPLY。STOP は ON のときのみ。状態は ON/OFF・間隔・cap・テンプレ数・spawned/skipped・`T-MM:SS`・sim `T+MM:SS`。1 秒 chained poll・5s timeout・unmount abort。
2. **D2**: start/stop 失敗は inline `role="alert"`。poll 失敗は `AUTO SPAWN STATUS UNAVAILABLE`。request-id / epoch で stale 上書き防止。飛行中は両ボタン disable。load 後は次 poll で OFF。
3. **D3**: `autoSpawnPanel`・`utility/api/autoSpawn`・`utility/scenario/autoSpawnTemplates`・rewrites 3 本・Operator page / layout test・README。
4. **D4**: Jest。parser / HTTP 失敗種別 / start body / templates / panel / rewrites / layout。mutation utility Survived/NoCoverage = 0。
5. **D5**: 本 spec・roadmap 5-4・変更履歴・README・1440×900 スクショ。

### 検討した他案（Alternatives Considered）

- **Controller にも出す**: Operator 専用の訓練操作面に閉じる方針のため不採用。
- **seed / カスタムテンプレ入力**: 第2スライス外（D3）。

### トレードオフ（Trade-offs）

- **メリット**: API を触らずに定期交通を制御できる。
- **デメリット**: 難易度プリセット UI は未実装（#67 残り）。

---

## 完了条件（Success Criteria）

- [x] rewrite + typed fetch/start/stop + 厳格パーサ
- [x] Operator `AutoSpawnPanel`（常時表示・select・poll・エラー）
- [x] テンプレートセット（5 / 1 / 6）
- [x] テスト / mutation 0 / Frontend ゲート
- [x] README / roadmap / 本 spec / スクショ

---

## 影響範囲

- **Frontend**: `backendRewrites`、`autoSpawn.ts`、`autoSpawnTemplates.ts`、`autoSpawnPanel.tsx`、`operator/page.tsx`、README、テスト
- **spec**: 本ファイル、`spec/spec.md` 5-4 行・変更履歴
- **触れない**: Backend、生成型、openapi、Controller、context、seed UI

---

## 検証

- [x] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm test && npm run build`
- [x] `cd Frontend && npm run test:mutation:changed`（utility 変更行 Survived/NoCoverage = 0）
- [x] `python3 .github/scripts/check_pr_body.py --diff`
