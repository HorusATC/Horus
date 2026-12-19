# セッション集計レポート API（`GET /api/session/report`）— ロードマップ 5-3 v1

## メタデータ

- **Status**: Accepted
- **Author**: Cursor Agent（PdM 決定 D1(a)–D5(a) 反映）
- **Date**: 2026-12-20
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-3（[#66](https://github.com/HorusATC/Horus/issues/66)）、[spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)（#169、記録の材料）、[spec/20261206-session-download-ui/spec.md](../20261206-session-download-ui/spec.md)（#179、Operator ダウンロード。本 PR は UI を触らない）、[spec/20261220-remaining-api-types/spec.md](../20261220-remaining-api-types/spec.md)（#177、`@Schema` と生成型）
- **リポジトリ配置**: `spec/20261220-session-report-api/spec.md`
- **前提 main**: `e2aa70d33d284f1bcabbab28d5180f94e0eb9599`（#179 マージ後）
- **スロット**: Backend 中心。`Frontend/types/api.generated.ts` のみ生成で更新。`Frontend/app/**`・`components/**`・`utility/**`・`Frontend/README.md` は触らない。`.github/**`・`scripts/**`・`aip/**`・`docker-compose.yml` は触らない。
- **API**: 加算のみ。`GET /api/session/report` を新設。既存の summary / tracks / events の入出力と記録挙動は変えない。

## 概要

5-2 のセッション記録（航跡・操作・STCA/MSAW 変化）はあるが、警報の継続秒数や操作回数を HTTP 1 回で取れない。研究者が CSV/JSONL を手元で集計する必要があり、5-3（採点）の入力もまだ無い。

v1 は **事実の件数と継続秒数だけ**を返す `GET /api/session/report`（`application/json`）を Backend に足す。採点の重みやスコアは出さない（D5(a)）。Frontend のレポート UI は範囲外。

## 背景・課題

### 現状（main `e2aa70d`）

- `SessionRecorder` が tick ごとの `TrackSample` と、`OperatorInput` / `ConflictAlertChange` / `MsawAlertChange` をメモリに保持する。
- 取り出しは `GET /api/session/tracks.csv`・`events.jsonl`・`summary` の 3 本。summary は件数メタだけ。
- セッションの有無は `startedAtUtc != null`（#179 D4(a) と同じ。`hasSession` は無い）。
- `recordTick()` は tick `t` を `simTime = t` で記録してから `simTimeSeconds` を `t + 1` にする。

### 課題（Problem Statement）

- STCA / MSAW のエピソード数と継続秒数を、記録イベントから機械的に取り出せない。
- 操作入力の pathPattern 別成功/失敗件数を、summary だけでは見られない。
- 5-3 の採点 UI の前提となる集計 API が無い。

### なぜ今か（Motivation）

5-2 の記録と Operator ダウンロードが main に入った。集計は Backend だけで完結し、既存記録型を変えずに加算できる。

---

## 方針

### 決定方針（Decision）— PdM D1(a)–D5(a) すべて確定

1. **D1(a) 集計源**: STCA / MSAW のエピソードと継続秒数は `CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE` から計算する。`TrackSample` は `distinctAircraftCount`（callsign の distinct）だけに使う。
2. **D2(a) 操作内訳**: `operatorInputs.byPathPattern` は `{ pathPattern, count, succeeded, failed }` の配列を `pathPattern` の辞書順で返す。`succeeded` = HTTP 2xx、`failed` = 非 2xx。
3. **D3(a) セッション有無**: `startedAtUtc != null` で表す。`hasSession` フィールドは追加しない（summary と揃える）。
4. **D4(a) OpenAPI**: 新規 DTO の全フィールドに #177 流儀の `@Schema`（`requiredMode = REQUIRED`。nullable の `scenarioName` / `startedAtUtc` は `types = {"string", "null"}`）。`maxAlertLevel` は OpenAPI で enum になることを確認し、ならなければ `String` + `allowableValues = {"WHITE_CONFLICT", "RED_CONFLICT"}`。`Backend/openapi.json` と `Frontend/types/api.generated.ts` は加算のみ更新（既存スキーマは変えない）。
5. **D5(a) 事実のみ**: 件数と継続秒数だけ。不透明なスコア重みは出さない。

### 応答スキーマ（要約）

```
scenarioName, startedAtUtc, simTimeSeconds,
distinctAircraftCount, trackSampleCount, eventCount,
truncated, droppedTrackSamples, droppedEvents,
operatorInputs: { total, succeeded, failed, byPathPattern: [{ pathPattern, count, succeeded, failed }] },
stca: { episodeCount, totalAlertSeconds, whiteAlertSeconds, redAlertSeconds, separationViolationSeconds, pairs: [StcaPairReport…] },
msaw: { episodeCount, totalAlertSeconds, lowSeconds, msaSeconds, aircraft: [MsawAircraftReport…] }
```

`StcaPairReport`: `callsignA`, `callsignB`, `episodeCount`, `totalAlertSeconds`, `whiteAlertSeconds`, `redAlertSeconds`, `separationViolationSeconds`, `maxAlertLevel`, `firstSimTimeSeconds`, `lastSimTimeSeconds`, `activeAtEnd`

`MsawAircraftReport`: `callsign`, `episodeCount`, `totalAlertSeconds`, `lowSeconds`, `msaSeconds`, `firstSimTimeSeconds`, `lastSimTimeSeconds`, `activeAtEnd`

### エピソードと境界規則

- **未セッション**（`startedAtUtc == null`）: HTTP 200。メタは null/0、`truncated: false`、operatorInputs / stca / msaw はすべてゼロ（配列は空）。
- **時刻**: 警報が tick `s` から tick `e - 1` まで有効なら継続秒は `e - s`（`firstSimTimeSeconds = s`、`lastSimTimeSeconds = e - 1`）。
- **終端で継続中**: 開区間を `simTimeSeconds` で閉じ、`max(0, simTimeSeconds - openStart)` 秒を加算。`activeAtEnd = true`。`lastSimTimeSeconds = simTimeSeconds - 1`（`simTimeSeconds <= openStart` のときは `openStart`）。
- **レベル遷移でエピソードは切れない**: `SAFE → WHITE → RED → WHITE → SAFE` は **1 エピソード**、`maxAlertLevel = RED_CONFLICT`。白/赤/間隔違反秒は部分区間ごとに積む。MSAW も `LOW ↔ MSA` で 1 エピソード。
- **破棄された先頭**（`droppedEvents > 0`）: 残件先頭が `from != SAFE`（MSAW は非 empty）のとき、`to == SAFE`（empty）ならエピソードにしない。`to` がなお活性ならその `simTime` から数え始め（下界）、`truncated = true`。
- **順序**: `stca.pairs` は `(callsignA, callsignB)`、`msaw.aircraft` は `callsign`、`byPathPattern` は `pathPattern` の辞書順。
- **非破壊**: `GET /api/session/report` は `OPERATOR_INPUT` を記録せず、`eventCount` を変えない（既存どおり GET と `/api/session/**` はフィルタ対象外）。

### 実装配置

- `SessionReportSnapshot` / `SessionReport`（入れ子 record）/ `SessionReportCalculator`
- `SessionRecorder.reportSnapshot()`: ロック 1 回・防御的コピー。既存メソッドの挙動は変えない
- `SessionReportDto`（`@Schema`）+ `SessionRecordingController` に `GET /api/session/report`

### 検討した他案（Alternatives Considered）

- **D1(b) TrackSample の risk/msaw 列から秒を積む**: 変化イベントとずれうる。不採用（D1(a)）。
- **D2(b) byPathPattern を Map**: キー順が JSON 実装依存。配列＋辞書順（D2(a)）を採用。
- **D3(b) `hasSession` を足す**: summary と二重。不採用（D3(a)）。
- **D5(b) 重み付きスコアを同梱**: 採点 UI 前に重みが固まる。v1 は事実のみ（D5(a)）。

### トレードオフ（Trade-offs）

- **メリット**: 5-2 の記録を壊さず、5-3 の材料を 1 GET で得られる。
- **デメリット**: イベント破棄時は先頭欠落の下界のみ（完全再現ではない）。`truncated` で示す。

---

## 完了条件（Success Criteria）

- [ ] `GET /api/session/report` が上記スキーマで 200 を返す（未セッション含む）
- [ ] `SessionReportCalculatorTest` が境界・例示 4 行・単一エピソード遷移・並べ替え・4xx failed・dropped-start・`simTimeSeconds == openStart` を固定する
- [ ] コントローラテストが未セッション・load 直後・連続 GET で `eventCount` 不変・summary とのメタ一致を固定する
- [ ] `openapi.json` / `api.generated.ts` が加算のみ
- [ ] README・`spec/spec.md` 5-3 を更新
- [ ] `./gradlew spotlessCheck test`、Frontend 生成チェック、`check-doc-facts`、`verify.mjs run` が通る

---

## 影響範囲

- **Backend**: `application/session/*` 新規、`SessionRecorder.reportSnapshot` 追加、`SessionReportDto`、`SessionRecordingController`、テスト、`openapi.json`、`Backend/README.md`
- **Frontend**: `types/api.generated.ts` のみ（生成）
- **Docs**: ルート `README.md`、`spec/spec.md`
- **触らない**: `OperatorInputRecordingFilter`、既存 session record 型、Frontend の app/components/utility/README、`.github`、`scripts`、`aip`、`docker-compose.yml`

---

## 実装計画

### Phase 1（本 PR）

1. 本 spec を Accepted でコミット
2. Snapshot / Report / Calculator / DTO / Controller
3. 単体・コントローラテスト
4. OpenAPI 再生成と README / ロードマップ更新

---

## 検証

- [ ] `cd Backend && ./gradlew spotlessCheck test`
- [ ] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm run tailwind:check && npm test && npm run build`
- [ ] `node scripts/check-doc-facts.mjs`
- [ ] `node .cursor/skills/verify-horus/verify.mjs run`
- [ ] `python3 .github/scripts/check_pr_body.py --diff`

---

## 未解決事項（Unresolved Questions）

なし（D1(a)–D5(a) 確定済み）。採点 UI・重み・永続化は後続。

---

## 関連ドキュメント

- [spec/spec.md](../spec.md) 5-3
- [spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)
- [spec/20261206-session-download-ui/spec.md](../20261206-session-download-ui/spec.md)
- Issue [#66](https://github.com/HorusATC/Horus/issues/66)
