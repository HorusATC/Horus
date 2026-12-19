# セッション記録を Operator 画面からダウンロードする（Next.js rewrites 経由 + SESSION RECORDING パネル）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06（2026-12-20 に post-G7 の main `701ce6e` に合わせて更新）
- **関連**: [spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)（#169、Backend の記録と 3 本の GET）、[spec/20261220-api-contract-types/spec.md](../20261220-api-contract-types/spec.md)（#176、G7。素通し BFF を `rewrites` に置換）、[spec/20261220-remaining-api-types/spec.md](../20261220-remaining-api-types/spec.md)（#177。生成型と `null` の扱い）、[spec/20261206-sample-scenario-catalog/spec.md](../20261206-sample-scenario-catalog/spec.md)（#168）、[spec/20261206-controller-settings-overlap/spec.md](../20261206-controller-settings-overlap/spec.md)、[spec/20261206-controller-memo-visible/spec.md](../20261206-controller-memo-visible/spec.md)、[spec/20260509-phase5-simulation-speed/spec.md](../20260509-phase5-simulation-speed/spec.md)
- **リポジトリ配置**: `spec/20261206-session-download-ui/spec.md`
- **前提 main**: `701ce6ec07f73a7d8ac20e071606ce30e53f248f`（#178 マージ後。#169 セッション記録、#176 G7、#177 を含む）。行番号はこの commit のもの。
- **着手条件**: #169 は main に入っている（`SessionRecordingController.java` が存在する）。着手前に次を確認し、PR 本文に貼る:
  1. `test -f Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/interfaces/api/SessionRecordingController.java`
  2. `rg -n -A 10 'record SessionSummary' Backend/src/main` のフィールド名と順が、下の「Backend 契約」の表と一致する。
  3. `rg -n 'session' Frontend/utility/api/backendRewrites.mjs` が 0 件（まだ転送が無い）。
  違えば、先にこの spec の表と固定フィクスチャを直す。
- **スロット**: 1（Frontend）。触るのは `Frontend/**` とこの spec のフォルダ。例外として、事実と食い違う docs の文言（`Backend/README.md` の「BFF なし・`http://localhost:8080` 直叩き」と「Frontend のダウンロード UI … 範囲外」、ルート `README.md` のセッション記録の 1 行）と、`spec/spec.md` の 5-2 の行と決定ログへの追記に限って更新を許す（PdM 決定、2026-12-06）。Backend のコード、`Backend/openapi.json`、`Frontend/types/api.generated.ts`、`scripts/**`、`.github/**`、`.cursor/**` は触らない（D3・D5 の回答で変わる場合を除く）。
- **API**: Backend の URL・メソッド・ステータス・JSON は変えない。Frontend は `rewrites` に 3 本の素通しを足すだけで、Route Handler は足さない。

## 概要

#169 で、Backend は 1 回のセッション（航跡・操作・STCA / MSAW の変化）をメモリに記録し、`GET /api/session/tracks.csv`・`events.jsonl`・`summary` で返す。ただし Frontend の `rewrites` にこの 3 本が無いので、ブラウザの同一オリジン `/api/session/*` は 404 になり、取り出せるのは `http://localhost:8080` を直接叩ける人だけである（Backend README にも「BFF なし・直叩き」とある）。

Operator 画面の右パネルに **SESSION RECORDING** パネルを加える。

- 記録の要約（シナリオ名、開始時刻 UTC、シミュレーション時間、航跡サンプル数、イベント数、捨てた件数）を 3 秒ごとに表示する。
- **DOWNLOAD TRACKS (CSV)** と **DOWNLOAD EVENTS (JSONL)** の 2 ボタンで、ファイルを保存する。
- Backend が止まっているとき、記録がまだ無いとき、航跡だけまだ空のときを、それぞれ文言で区別して表示し、押せないボタンは `disabled` にする。

ブラウザは同一オリジンの `/api/session/*` だけを呼び、Next.js の `rewrites`（`utility/api/backendRewrites.mjs`）が Backend へそのまま転送する（他の `/api/*` と同じ形）。Backend が落ちているとき、`rewrites` は **本文 `Internal Server Error` の 500** を返す（Next.js 14.2.35 の実装と G7 spec の実測）。クライアントは、この本文で「届かない」と「Backend のエラー」を区別する。1 PR。

## 背景・課題

### 現状（main `701ce6e`。GitHub 上のファイルで確認）

**Backend 契約**（`SessionRecordingController`、`application/session/SessionSummary`、`SessionLimits`、`SessionRecorder`）:

| エンドポイント | Content-Type | 内容 |
|---|---|---|
| `GET /api/session/summary` | `application/json` | `{scenarioName, startedAtUtc, simTimeSeconds, trackSampleCount, eventCount, droppedTrackSamples, droppedEvents, limits:{maxTrackSamples, maxEvents, maxBodyBytes}}` |
| `GET /api/session/tracks.csv` | `text/csv;charset=UTF-8` | 1 行目 `sim_time_s,callsign,lat_deg,lon_deg,alt_ft,gs_kt,hdg_deg,trk_deg,vs_fpm,squawk,risk_level,msaw`。以降 1 サンプル 1 行。`ResponseEntity<String>` で全体を組み立てて返す（ストリーミングではない） |
| `GET /api/session/events.jsonl` | `application/x-ndjson` | 1 行 1 イベント（`kind` = `OPERATOR_INPUT` / `CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE`）。空なら本文も空。末尾に改行 |

`SessionSummary` は `record SessionSummary(String scenarioName, Instant startedAtUtc, long simTimeSeconds, long trackSampleCount, long eventCount, long droppedTrackSamples, long droppedEvents, SessionLimits limits)`。`@Schema` は無い。

セッションの有無は `startedAtUtc` で決める。`scenarioName` の無いシナリオを load できる（`scenarioName: null` かつ `startedAtUtc` は文字列）。GET は記録されない。上限は航跡 720,000 サンプル（満杯の tracks.csv は約 50 MB）。

**OpenAPI と生成型**: `Backend/openapi.json` に 3 本と `SessionSummary`・`SessionLimits` がある。生成型は `Frontend/types/api.generated.ts`。#177 D5(a): 生成型に無い `null` は Frontend 側で `Omit` + 交差型で足す。

**Frontend の転送（G7 後）**: `PASS_THROUGH` に 3 本の `/api/session/*` は無かった（本 PR で追加）。Route Handler が残るのは squawk と simulation action の 2 本だけ。Backend 停止時、Next.js rewrites は 500 + `Internal Server Error`。

**Operator の右パネル**: Settings Area の末尾に `SimulationControlButtons` があり、その直後に本 PR で `SessionRecordingPanel` を置く。

### 課題（Problem Statement）

- 記録は取り出せるが、ブラウザだけでは取れない（`/api/session/*` は Frontend で 404）。
- Backend が止まっている / まだ記録が無い / 航跡だけ空、を画面で区別する手段が無い。
- 新しいシナリオを load すると記録は消える。いま何が記録されているか、どれくらい溜まっているか、上限で捨てているか、を画面で確認する手段が無い。

### なぜ今か（Motivation）

#169 の記録は、取り出せて初めて研究に使える。この PR で、START WITH SAMPLE → シミュレーション → Operator でダウンロード、までがブラウザだけで完結する。

---

## 方針

### 決定方針（Decision）

#### A. 転送（`Frontend/utility/api/backendRewrites.mjs`）— D1 (a)

1. `PASS_THROUGH` に 3 本を足す: `["/api/session/summary"]`、`["/api/session/tracks.csv"]`、`["/api/session/events.jsonl"]`。
2. `backendRewrites.test.ts` の件数を 32 → **35**、重複を除いて 31 → **34** に変える。3 本の対応 `it` を 1 本足す。
3. Route Handler（`app/api/session/**`）は足さない。

#### B. 型・解析・整形（`Frontend/utility/session/sessionRecording.ts`）— D2 (a)

5. Backend 契約の型は生成型から導く（`Omit` + 交差型で `null` と必須 `limits`）。
6. `parseSessionSummary` / 失敗型 / `isRewriteUnreachable` / ダウンロード表 / 整形関数 / パネル状態。
7. 定数: `SESSION_SUMMARY_POLL_INTERVAL_MS = 3000`、`SESSION_SUMMARY_TIMEOUT_MS = 5000`、`SESSION_DOWNLOAD_TIMEOUT_MS = 60000`。

#### C. クライアント（`Frontend/utility/api/session.ts`、`Frontend/utility/browser/downloadBlob.ts`）

11. `fetchSessionSummary` / `downloadSessionResource` / `downloadBlob`。

#### D. パネル（`Frontend/components/sessionRecordingPanel.tsx`）

14. ポーリング、状態表示、ダウンロード UI。`data-testid="session-recording-panel"`。

#### E. 配置

19. `Frontend/app/operator/page.tsx` の Settings Area 内、`SimulationControlButtons` の直後。

### パネルの状態表と文言

| 状態 | 表示 | CSV | JSONL |
|---|---|---|---|
| `loading` | 見出し + `…` | disabled | disabled |
| `no-session` | `NO SESSION` / `Load a scenario to start recording.` | disabled | disabled |
| `recording` | SCENARIO / STARTED / SIM TIME / SAMPLES / EVENTS + replace 注意 | 件数 > 0 | 件数 > 0 |
| `recording` + tracks 0 | `No track samples yet. Start the simulation.` | disabled | イベントがあれば有効 |
| dropped > 0 | `DROPPED <n> SAMPLES / <m> EVENTS (OLDEST FIRST). DOWNLOADS ARE INCOMPLETE.` | 同上 | 同上 |
| `unavailable` + unreachable | `BACKEND UNREACHABLE` | disabled | disabled |
| `unavailable` + http-error | `BACKEND ERROR (HTTP <status>)` | disabled | disabled |
| `unavailable` + invalid-response | `UNEXPECTED RESPONSE` | disabled | disabled |

### 検討した他案

- 案 A（`<a download>` 直リンク）: 不採用（エラー理由・ファイル名が出せない）。
- 案 B（Controller 右パネル）: 不採用（配置契約との衝突）。
- 案 C（Route Handler 3 本 + 502）: 不採用（G7 方針に逆行）。
- 案 D（Backend `@Schema`）: 不採用（#177 D5(a)）。
- 案 E（CSV/JSONL 解析表示）: 不採用（v1 はダウンロード）。

---

## 完了条件（Success Criteria）

- [x] 転送 3 本、件数 35/34、Content-Type 透過、Backend 停止で 500 + `Internal Server Error`
- [x] Route Handler を足さない
- [x] 型は生成型から導く、契約の受理・拒否フィクスチャ
- [x] パネル状態・ダウンロード手順・ポーリング・配置・品質ゲート

### テスト件数（実装時）

| ファイル | 内容 |
|---|---|
| `utility/session/sessionRecording.test.ts` | 解析・整形・失敗分類 |
| `utility/api/backendRewrites.test.ts` | 件数更新 + 3 本対応 |
| `utility/api/session.test.ts` | 取得・ダウンロード |
| `utility/browser/downloadBlob.test.ts` | Blob 保存 |
| `components/sessionRecordingPanel.test.tsx` | 状態・ポーリング・ダウンロード |
| `app/operator/operatorControlPanel.layout.test.ts` | 配置 3 |

## 影響範囲

- **新規**: `sessionRecording.ts`、`session.ts`、`downloadBlob.ts`、`sessionRecordingPanel.tsx`（各 +test）、本 spec
- **変更**: `backendRewrites.mjs` / test、`operator/page.tsx`、layout test、`Frontend/README.md`、`Backend/README.md`、ルート `README.md`、`spec/spec.md`
- **CHANGES**: マージ後の GitHub 更新説明に「Operator 画面からセッション記録（CSV / JSONL）をダウンロード」を 1 行書く。

## 範囲外（Out of scope）

- CSV・JSONL の解析・リプレイ・採点、Backend 変更、Controller 配置、50 MB 直リンク移行、`exportScenario` 統合、認証。

## PdM 決定（2026-12-20 05:10 JST）

全 5 件とも推奨 **(a)** を採用:
- **D1 (a)**: `/api/session/summary`, `/api/session/tracks.csv`, `/api/session/events.jsonl` を `Frontend/utility/api/backendRewrites.mjs` に追加（件数 32/31 → 35/34）。Backend 停止時は HTTP 500 + 本文 `Internal Server Error` で `BACKEND UNREACHABLE`。
- **D2 (a)**: 生成型から `Omit` + 交差型で `null` と必須 `limits` を導出（Backend 不変）。
- **D3 (a)**: `.cursor/**` は本 PR では触れない（`verify.mjs run` は実行）。
- **D4 (a)**: セッション有無は `startedAtUtc !== null`。`scenarioName === null` のとき SCENARIO は `—`、slug は `scenario`。
- **D5 (a)**: `Backend/README.md`、ルート `README.md`、`Frontend/README.md`、`spec/spec.md` を本 PR で更新。

## 関連ドキュメント

- [20261206-session-recording](../20261206-session-recording/spec.md)
- [20261220-api-contract-types](../20261220-api-contract-types/spec.md)、[20261220-remaining-api-types](../20261220-remaining-api-types/spec.md)
- [Frontend README](../../Frontend/README.md)、[Backend README](../../Backend/README.md)
