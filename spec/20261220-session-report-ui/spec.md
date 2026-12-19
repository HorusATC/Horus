# Operator セッション集計レポート UI と JSON ダウンロード — ロードマップ 5-3 v1 Frontend

## メタデータ

- **Status**: Accepted
- **Author**: Cursor Agent（PdM 決定 D1(a)–D5(a) 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-3（[#66](https://github.com/HorusATC/Horus/issues/66)）、[spec/20261220-session-report-api/spec.md](../20261220-session-report-api/spec.md)（#180、`GET /api/session/report`）、[spec/20261206-session-download-ui/spec.md](../20261206-session-download-ui/spec.md)（#179、SESSION RECORDING パネル）、[spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)（#169）
- **リポジトリ配置**: `spec/20261220-session-report-ui/spec.md`
- **前提 main**: `88753422f90d61d5edf7d8ad32ea48e58d5f7d2a`（#180 マージ後）
- **スロット**: Frontend。`Backend/**`・`Frontend/types/api.generated.ts`・`Frontend/app/controller/**`・`Frontend/components/controllerSidePanel.tsx`・`.github/**`・`scripts/**`・`aip/**`・`docker-compose.yml` は触らない。
- **API**: Backend の URL・スキーマは変えない。Frontend は `rewrites` に `GET /api/session/report` を 1 本足し、Operator の SESSION RECORDING 内に REPORT 節を足す。

## 概要

#180 で Backend は `GET /api/session/report` を返す。しかし Frontend の `rewrites` にこのパスが無く、Operator 画面からも集計を見たり JSON を保存したりできない。

本 PR は SESSION RECORDING パネルの末尾に折りたたみ **REPORT** 節を追加し、オンデマンドで集計を表示し、`DOWNLOAD REPORT (JSON)` で応答本文をそのまま保存する。採点の重みやスコアは出さない（API 側 D5(a) と同じ）。1 PR。

## 背景・課題

### 現状（main `8875342`）

- Backend: `GET /api/session/report` が操作・STCA/MSAW の件数と継続秒を返す（`SessionReportDto`。生成型は `Frontend/types/api.generated.ts`）。
- Frontend: SESSION RECORDING が summary を 3 秒ポーリングし、CSV / JSONL をダウンロードする。`PASS_THROUGH` は summary / tracks.csv / events.jsonl の 3 本のみ。
- セッション有無は `startedAtUtc != null`（#179 D4(a)）。

### 課題（Problem Statement）

- ブラウザ同一オリジンから `/api/session/report` を取れない。
- 研究者が STCA/MSAW 秒数や pathPattern 別操作件数を、画面で確認・JSON 保存できない。

### なぜ今か（Motivation）

5-3 v1 API が main に入った。UI は既存パネルへの加算だけで、Backend・生成型・Controller 配置を変えずに完結する。

---

## 方針

### 決定方針（Decision）— PdM D1(a)–D5(a) すべて確定

1. **D1(a) 取得タイミング**: `GET /api/session/report` はオンデマンドのみ。REPORT 節を開いたとき、`REFRESH REPORT` クリック時、節が開いているあいだにアクティブセッション（`startedAtUtc`）が変わったときに取得する。3 秒ポーリングはしない。`AS OF SIM <time>` ラベルでスナップショットのシミュレーション時刻を示す。
2. **D2(a) 配置**: `SessionRecordingPanel` 末尾に折りたたみ REPORT 節（既定は閉じる）。新規 `Frontend/components/sessionReportSection.tsx`。`Frontend/app/operator/page.tsx` のレイアウトは変えない。独立のトップレベルパネルは置かない。
3. **D3(a) ファイル名**: `horus-session-<slug>-<stamp>-report.json`（既存の `tracks.csv` / `events.jsonl` と同じハイフン規則。`scenarioName === null` のとき slug は `scenario`）。
4. **D4(a) ダウンロード**: `DOWNLOAD REPORT (JSON)` は `GET /api/session/report` を再取得し、`parseSessionReport` で検証し、応答からファイル名を決め、**応答本文を改変せず** `downloadBlob` で保存する。CSV / JSONL / REPORT JSON は共有の二重ダウンロードガードで同時実行しない。
5. **D5(a) 表示（展開かつアクティブセッション時）**:
   - コンパクト KPI: 機数（`distinctAircraftCount`）、操作（`operatorInputs.total` / `succeeded` / `failed`）、STCA（`episodeCount` / `totalAlertSeconds` / `whiteAlertSeconds` / `redAlertSeconds` / `separationViolationSeconds`）、MSAW（`episodeCount` / `totalAlertSeconds` / `lowSeconds` / `msaSeconds`）。`truncated === true` のとき TRUNCATED（件数・秒は下界）を示す。
   - 内訳: STCA ペア（`callsignA – callsignB`、エピソード、秒の内訳、`maxAlertLevel`、`activeAtEnd` なら ACTIVE）、MSAW 機（`callsign`、エピソード、LOW/MSA/合計秒、ACTIVE）、操作の `pathPattern`（`pathPattern` / `count` / `succeeded` / `failed`）。UI では `firstSimTimeSeconds` / `lastSimTimeSeconds` を出さない（JSON には残る）。

### 型・解析・クライアント

- 生成型 `components["schemas"]["SessionReportDto"]` から導出。`scenarioName` / `startedAtUtc` は `string | null` を必須キーとして交差型で固定（#177 D5(a)）。
- `parseSessionReport(raw)`: 全フィールドを実行時検証。`startedAtUtc === null` は no-session（`parseSessionSummary` と同じ）。`scenarioName: null` かつ非 null `startedAtUtc` は active として受理。
- `sessionReportFilename(report)` → 上記ファイル名。
- `fetchSessionReport(signal?)` / `downloadSessionReport()`: 失敗分類は `fetchSessionSummary` と同じ（`unreachable` / `http-error` / `invalid-response`、ダウンロード時は `no-session` も）。
- `utility/**` の新規分岐に `// Stryker disable` を足さない。単体テストで潰す。

### 転送

- `backendRewrites.mjs` の `PASS_THROUGH` に `["/api/session/report"]` を追加。件数 35/34 → **36/35**。

### 検討した他案（Alternatives Considered）

- **D1(b) summary と同様に 3 秒ポーリング**: 不要な負荷とちらつき。不採用（D1(a)）。
- **D2(b) Operator に独立パネル / page レイアウト変更**: 配置契約とパネル密度を壊す。不採用（D2(a)）。
- **D3(b) アンダースコアや別サフィックス**: 既存ハイフン規則とずれる。不採用（D3(a)）。
- **D4(b) 画面上のキャッシュ JSON を保存**: 表示用スナップショットとファイルがずれうる。再 GET + 本文そのまま（D4(a)）。
- **D5(b) first/last sim 時刻を UI に出す / スコアを表示**: JSON で足りる・採点は後続。不採用（D5(a)）。

### トレードオフ（Trade-offs）

- **メリット**: 既存パネルに収まり、API 契約を変えず 5-3 UI の最小版が使える。
- **デメリット**: 展開するまで集計は古くならないが「自動更新」は無い（REFRESH とセッション切替で足りる）。

---

## 完了条件（Success Criteria）

- [ ] 本 spec（Accepted）がコミットされている
- [ ] `/api/session/report` が rewrites で転送され、件数 36/35
- [ ] `parseSessionReport` / `sessionReportFilename` / `fetchSessionReport` / `downloadSessionReport` と単体テスト
- [ ] `sessionReportSection` がパネル末尾に折りたたみで入り、D1/D4/D5 の振る舞いをテストで固定
- [ ] CSV / JSONL / REPORT の二重ダウンロードガードを共有
- [ ] README（Frontend / ルート）と `spec/spec.md`（5-3 行 + 決定ログ）を更新
- [ ] `utility/**` の `test:mutation:changed` が Survived 0
- [ ] 品質ゲート（api:check / typecheck / lint / format / knip / tailwind / test / build / check-doc-facts / verify.mjs / check_pr_body --diff）が通る

---

## 影響範囲

- **新規**: `sessionReportSection.tsx`（+test）、本 spec
- **変更**: `backendRewrites.mjs` / test、`sessionRecording.ts` / test、`session.ts` / test、`sessionRecordingPanel.tsx` / test、`Frontend/README.md`、ルート `README.md`、`spec/spec.md`
- **触らない**: Backend、`api.generated.ts`、controller 画面、`.github`、`scripts`、`aip`、`docker-compose.yml`

---

## 実装計画

### Phase 1（本 PR）

1. 本 spec を Accepted でコミット
2. rewrite + 型・解析・クライアント + テスト
3. REPORT 節 UI + パネル統合 + テスト
4. ドキュメント更新と検証

---

## 検証

- [ ] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm run tailwind:check && npm test && npm run build`
- [ ] `cd Frontend && npm run test:mutation:changed`
- [ ] `node scripts/check-doc-facts.mjs`
- [ ] `node .cursor/skills/verify-horus/verify.mjs run`
- [ ] `python3 .github/scripts/check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（D1(a)–D5(a) 確定済み）。採点重み・スコア UI・永続化は後続。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 5-3
- [spec/20261220-session-report-api/spec.md](../20261220-session-report-api/spec.md)
- [spec/20261206-session-download-ui/spec.md](../20261206-session-download-ui/spec.md)
- Issue [#66](https://github.com/HorusATC/Horus/issues/66)
