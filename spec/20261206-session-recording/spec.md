# セッション記録 v1: 航跡・操作・警報をメモリに記録し CSV / JSONL で取り出す

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: ロードマップ [spec/spec.md](../spec.md) 5-2（[#65](https://github.com/Futty93/Horus/issues/65)）、5-3（[#66](https://github.com/Futty93/Horus/issues/66)、範囲外）、[spec/20260509-phase5-simulation-speed/spec.md](../20260509-phase5-simulation-speed/spec.md)（tick と dt の単一化）、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（ArchitectureRules、README API 表）
- **リポジトリ配置**: `spec/20261206-session-recording/spec.md`
- **前提 main**: `a26b47a`。行番号はこの commit のもの。
- **スロット**: 2（Backend のみ。ドキュメントと `mise.toml` を含む。Frontend のファイルは触らない）。並行するスロット 1 は [spec/20261206-sample-scenario-catalog/spec.md](../20261206-sample-scenario-catalog/spec.md)。触るファイルは重ならない（「影響範囲」）。
- **API**: 加算のみ。GET 3 本を新設する。既存エンドポイントの入出力は変えない。

## 概要

Horus で 1 セッションを走らせても、終わったあとに何も残らない。研究者が「どの機体がどこを飛び、管制官がいつ何を指示し、STCA / MSAW がいつ出て消えたか」を分析するには、画面を録画するしかない。

実機の管制施設では、レーダーデータと管制官の入力が継続的に記録され、事後の調査に使われる。FAA JO 7210.3 12-2-1 c は、連続記録の機能を持つ施設に対し、**追尾メッセージ・ターゲット報告、自動機能とキーボード入力、MSAW と CA（Conflict Alert）の警告データ**を抽出・記録することを求めている。12-2-2 は保存期間（原則 45 日）を定めている（「背景」）。Horus に同じ役割の最小版を入れる。

v1 では Backend のメモリに記録し、HTTP で取り出す:

- **航跡**: tick ごとの全機の状態（位置、高度、速度、針路、トラック、昇降率、スコーク、危険度、MSAW の種別）→ `GET /api/session/tracks.csv`
- **イベント**: 管制官の操作（状態を変える HTTP 要求）と、STCA / MSAW の発生・解除 → `GET /api/session/events.jsonl`
- **要約**: シナリオ名、開始時刻、サンプル数、イベント数、捨てた件数 → `GET /api/session/summary`

シナリオを load すると、新しいセッションが始まる。記録の型はドメイン型だけで作り、後から DB に差し替えられる形にする（ロードマップ 5-2 の方針どおり）。あわせて、`mise.toml` の Java の固定版を、古い Semeru 21.0.8 から Temurin 21 の最新パッチへ直す（1 行）。

## 背景・課題

### 現状（main `a26b47a`、コードで確認）

- **tick**: `config/SimulationTickScheduler.java:58–63` が、`GlobalVariables.isSimulationRunning` のときだけ `airspaceManagement.nextStep(simulationTiming.getSimDeltaSeconds())` を呼ぶ。dt は常に 1.0 秒（`SimulationTiming`）。速度倍率（0.25〜10）は、壁時計の周期だけを変える。したがって、**tick の回数 = シミュレーション経過秒**。
- **シナリオ load**: `interfaces/api/ScenarioController.java:132–166`。停止 → `aircraftRepository.clear()` → ATIS の初期化 → スポーン → `scenarioName` と `aircraftCount` を返す。
- **警報**: STCA は `application/ConflictAlertService.getAllConflictAlerts(): Map<ConflictPair, RiskAssessment>`。`RiskAssessment` は `getAlertLevel()`（`SAFE` / `WHITE_CONFLICT` / `RED_CONFLICT`）と `isCurrentSeparationViolation()` を持つ。MSAW は `domain/model/service/msaw/MsawDetector.detectAlert(Aircraft): MsawAlert`（`type` = `MSA` | `LOW`、`trigger` = `CURRENT` | `PREDICTED`）。
- **記録の仕組みは無い**: `rg -il 'recorder|recording' Backend/src/main` は 0 件。サーブレットフィルタも無い。
- ロードマップ `spec/spec.md:133` の 5-2: 「Application 層でイベント追記、永続は後から DB に差し替え可能な設計」。未着手。
- Backend のテストは main で **105 クラス / 562 テスト（skip 1、失敗 0）**（`./gradlew test`、Temurin 21.0.13.1、box で実測）。
- `mise.toml:2` は `semeru-openj9-21.0.8+9_openj9-0.53.0`。Adoptium の Temurin 21 の最新 GA は `jdk-21.0.13.1+2`（Adoptium API で確認）。

### 実機との差（一次資料）

- **FAA JO 7210.3（Facility Operation and Administration）12-2-1 c / 12-2-2（Data Recording / Data Retention）**: 連続記録の機能を持つ施設は、次を tape / disc に抽出・記録する。(1) 追尾メッセージ、ターゲット報告、セクター時刻。(2) 自動機能とキーボード入力データ。(3) 施設間メッセージ。(4) MSAW と CA の警告データ。保存は原則 45 日で、事故・事案は JO 8020.16 に従う。<https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap12_section_2.html>。最新の基本版と変更（7210.3EE、Chg 1・2、2026-01-22）: <https://www.faa.gov/documentLibrary/media/Order/7210.3EE_Bsc_w_Chg_1_and_2_dtd_1-22-26_Final.pdf>
  - v1 との対応: (1) → `TrackSample`、(2) → `OperatorInput`、(4) → `ConflictAlertChange` / `MsawAlertChange`。(3) は Horus に施設間通信が無いので該当なし。
- **FAA JO 8020.16E Chg 1（Air Traffic Organization Aircraft Accident and Incident Notification, Investigation, and Reporting）**: 事故・事案の調査で、レーダーと音声の記録を保全・再生して使う手順。<https://www.faa.gov/documentLibrary/media/Order/Order_JO_8020.16E_CHG_1.pdf>
- Horus の位置づけ: 研究・訓練用であり、法定の保存は不要。ただし「航跡 + 入力 + 警報を時刻つきで連続記録し、事後に取り出せる」という機能は、実機にあって Horus に無い。v1 はメモリ上のみ（保存期間・改ざん防止は範囲外）。
- ICAO Doc 4444 と JCAB 管制方式基準は、今回は原文を確認していないので根拠に挙げない。

### 課題（Problem Statement）

- 実験 1 回ごとの航跡・操作・警報が、分析できる形で残らない。
- 警報の発生と解除の時刻（STCA が何秒出ていたか）を、事後に数えられない。5-3（採点）の材料も無い。

### なぜ今か（Motivation）

PdM 方針の優先 2（実機にあって Horus に無い機能）。5-1（速度変更）で tick と dt が 1 か所にまとまり、「tick 回数 = シミュ経過秒」が成り立つようになったので、時刻の基準が定まっている。Backend だけで完結し、Frontend スロットと並行できる。

---

## 方針

### 決定方針（Decision）

1. **記録の型**（`application/session/`。Spring・`interfaces`・`infrastructure` を import しない。ArchitectureRules の allow-list を増やさない）。
   - `record SimTime(long seconds)`。tick 回数。セッション開始で 0。
   - `record TrackSample(SimTime simTime, String callsign, double latitudeDeg, double longitudeDeg, double altitudeFt, double groundSpeedKt, double headingDeg, double trackDeg, double verticalSpeedFpm, String squawk, double riskLevel, Optional<MsawAlertType> msaw)`
   - `sealed interface SessionEvent permits OperatorInput, ConflictAlertChange, MsawAlertChange`。共通の値は `SimTime simTime()` と `Instant wallTime()`。
     - `record OperatorInput(…, HttpVerb method, String pathPattern, String path, Optional<String> callsign, int status, String body, boolean bodyTruncated)`。`HttpVerb` は enum `POST | PUT | PATCH | DELETE`。
     - `record ConflictAlertChange(…, String callsignA, String callsignB, AlertLevel from, AlertLevel to, boolean currentSeparationViolation)`。callsign は辞書順に並べる。
     - `record MsawAlertChange(…, String callsign, Optional<MsawAlertType> from, Optional<MsawAlertType> to)`
   - JSONL では、各行に `"kind": "OPERATOR_INPUT" | "CONFLICT_ALERT_CHANGE" | "MSAW_ALERT_CHANGE"` を付ける（Jackson の `@JsonTypeInfo` は `interfaces` 側の DTO に置き、`application` には置かない）。
2. **`SessionRecorder`**（`application/session/SessionRecorder.java`、Spring の Bean）。
   - `startSession(String scenarioName)`: 記録を空にし、`SimTime` を 0 にし、開始時刻を記録する。前回の状態（警報の前回値）も消す。
   - `recordTick()`: `AircraftRepository` と `ConflictAlertService` と `MsawDetector` から、その時点の状態を読む。全機の `TrackSample` を追記し、警報の前回値との差分を `ConflictAlertChange` / `MsawAlertChange` として追記する。その後 `SimTime` を 1 進める。
   - `recordOperatorInput(...)`: 現在の `SimTime` で追記する。シミュが停止中でも記録する。
   - 時計は `java.time.Clock` を注入する（テストで固定）。
   - 同時実行: tick は scheduler のスレッド、操作は Tomcat のスレッドから来る。`synchronized` で守る（1 tick に 28 機程度で、競合は無視できる）。
3. **上限**（メモリの保護）。`SessionLimits(int maxTrackSamples = 720_000, int maxEvents = 100_000, int maxBodyBytes = 65_536)`。
   - 720,000 = 50 機 × 4 時間（14,400 秒）。
   - 超えたら古いものから捨て、捨てた件数を `droppedTrackSamples` / `droppedEvents` として summary に出す。
   - 本文が上限を超えたら、上限で切って `bodyTruncated = true`。
   - 数値は PdM の判断事項（「未解決事項」）。
4. **tick への接続**。`SimulationTickScheduler.tick()` で、`nextStep(...)` の**後**に `sessionRecorder.recordTick()` を呼ぶ。停止中（早期 return）は記録しない。したがって、サンプルの `simTime` は「動いていた秒数」になる。
5. **シナリオ load への接続**。`ScenarioController` の load 成功時（`:160` の直前）に `sessionRecorder.startSession(dto.scenarioName())` を呼ぶ。失敗した load（400 / 404）では、セッションをリセットしない。
6. **操作の記録**（`interfaces/api/OperatorInputRecordingFilter.java`、`OncePerRequestFilter`）。
   - 対象: `/api/**`、`/simulation/**`、`/aircraft/**`、`/ats/**` への `POST` / `PUT` / `PATCH` / `DELETE`。`GET` / `HEAD` / `OPTIONS` と `/api/session/**` は記録しない。
   - 本文は `ContentCachingRequestWrapper` で読む。
   - `pathPattern` と `callsign` は、`chain.doFilter` の後に `HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE` と `URI_TEMPLATE_VARIABLES_ATTRIBUTE` の `callsign` から取る。
   - 失敗した要求（4xx / 5xx）も `status` つきで記録する。
   - シナリオ load の要求は、新しいセッションの最初のイベントになる（フィルタは controller の後に記録するため）。
7. **取り出し**（`interfaces/api/SessionRecordingController.java`、`/api/session`）。
   - `GET /api/session/tracks.csv`: `text/csv; charset=UTF-8`。先頭行は `sim_time_s,callsign,lat_deg,lon_deg,alt_ft,gs_kt,hdg_deg,trk_deg,vs_fpm,squawk,risk_level,msaw`。小数は `Locale.ROOT`。
   - `GET /api/session/events.jsonl`: `application/x-ndjson`。1 行 1 イベント、時刻順。
   - `GET /api/session/summary`: `scenarioName`、`startedAtUtc`、`simTimeSeconds`、`trackSampleCount`、`eventCount`、`droppedTrackSamples`、`droppedEvents`、`limits`。
   - セッションが無い（起動後に load していない）ときは、空の CSV（先頭行のみ）、空の JSONL、`scenarioName: null` の summary を 200 で返す。
   - v1 は BFF を通さず、`http://localhost:8080` から直接取る（README に書く）。
8. **Swagger / README**: `UranosAPI.yml` に 3 本を足す（README の「詳細は `UranosAPI.yml`」と揃える）。`Backend/README.md` の API 表に 3 行を足す（`ReadmeApiTableTest` が実装の存在を検査する）。
9. **`mise.toml`**: `"java" = { version = "temurin-21" }`。`./scripts/dev-up.sh` と README の「Java 21」の記述はそのまま正しい。
10. **新しい説明コメントを足さない**。振る舞いは型（sealed、`HttpVerb`、`Optional`、`SessionLimits`、`SimTime`）、名前、テストで表す。「なぜ」が型で表せない箇所（上限の 720,000 の根拠など）だけ、1 行の理由コメントを許す。

### 検討した他案（Alternatives Considered）

- **案 A: Frontend で WebSocket / ポーリングの結果を保存する**。採用しなかった理由: Frontend のファイルを触る（スロットの規則に反する）。画面を開いていないと記録されない。ポーリング間隔でサンプルが抜ける。
- **案 B: すぐ DB（H2 / SQLite）に永続化する**。採用しなかった理由: 依存とスキーマ設計が増え、1 PR を超える。型をドメイン型だけで作っておけば、後から差し替えられる。
- **案 C: Spring の `HandlerInterceptor` で操作を記録する**。採用しなかった理由: 要求本文を読むにはラッパーが必要で、フィルタのほうが単純。
- **案 D: 航跡を変化時だけ記録する**。採用しなかった理由: 分析側の補間が必要になる。毎秒 28 機で 4 時間でも、上限内に収まる。

### トレードオフ（Trade-offs）

- **メリット**: 1 回の実験が、表計算と pandas でそのまま読める形で残る。警報の継続時間を数えられる。5-3（採点）の入力ができる。
- **デメリット / 受容する制約**:
  - メモリのみ。Backend を再起動すると消える。
  - tick ごとに STCA を 1 回計算し直す（位置 API とは別に）。n² だが 28 機で無視できる。テストで 50 機・1 tick の所要を測り、PR 本文に書く。
  - 本文に機体情報以外の個人情報は入らない想定。上限で切るだけで、マスクはしない。

---

## 完了条件（Success Criteria）

- [x] シナリオを load して 10 tick 進めると、`tracks.csv` は先頭行 + 10 × 機数の行で、`sim_time_s` は 0〜9（`SessionRecorderTest`、仮のリポジトリと固定の Clock）。
- [x] 停止中は tick を呼んでもサンプルが増えない（`SimulationTickSchedulerTest` か recorder のテスト）。
- [x] シナリオを load し直すと、サンプルとイベントが空になり、`simTime` が 0 に戻る。失敗した load（400）では消えない（`ScenarioController` の MockMvc テスト）。
- [x] `POST /api/aircraft/{callsign}/squawk` を投げると、`OPERATOR_INPUT` が 1 件増える。値は `method=POST`、`pathPattern=/api/aircraft/{callsign}/squawk`、`callsign` が入る、`status=200`（MockMvc）。4xx の要求も `status` つきで 1 件記録される。
- [x] `GET` 要求と `/api/session/**` は記録されない。
- [x] 本文が 65,536 バイトを超えると切られ、`bodyTruncated=true` になる。
- [x] 2 機を間隔違反の位置に置いて 1 tick → `CONFLICT_ALERT_CHANGE`（`from=SAFE`、`to` が SAFE 以外、`currentSeparationViolation=true`）。離して 1 tick → `to=SAFE`。同じ状態が続く tick では、イベントは増えない。
- [x] MSAW も同じ（`from=empty` → `to=LOW|MSA` → `to=empty`）。
- [x] 上限を小さくした `SessionLimits` で、古いものから捨てられ、`dropped*` が summary に出る。
- [x] `events.jsonl` の各行が独立に JSON として読め、`kind` が 3 種のどれかで、時刻順。
- [x] `tracks.csv` の小数は、`Locale.GERMANY` を既定にしても `.` 区切り。
- [x] `ArchitectureRulesTest` が allow-list の変更なしで合格する（`application/session/**` は `interfaces` / `infrastructure` を import しない）。`ReadmeApiTableTest` が 3 行の追加で合格する。
- [x] `git diff origin/main -- 'Backend/**/*.java' | rg '^\+\s*(//|/\*|\*\s)'` は、理由コメント（あれば 1 行ずつ）のみ。PR 本文に列挙する。
- [ ] `mise.toml` が `temurin-21`。`mise install` で 21.0.13 系が入る（PdM 確認、mise がある環境のみ）。本スロットでは `mise` 未導入のため未検証。`mise.toml` の 1 行変更のみ確認済み。
- [x] `cd Backend && ./gradlew test` 合格。`node scripts/check-doc-facts.mjs` と `python3 .github/scripts/check_pr_body.py --diff` 合格。
- [x] `git diff --stat origin/main -- Frontend` が空。

### テスト件数

main は **105 クラス / 562 テスト**。

| ファイル | 内容 | 本数（目安） |
|---|---|---|
| `application/session/SessionRecorderTest`（新規） | tick とサンプル、停止中、セッション開始で消える、STCA の発生・継続・解除、MSAW の発生・解除、上限と dropped、本文の切り詰め | 12 |
| `interfaces/api/OperatorInputRecordingFilterTest`（新規、TestRestTemplate） | POST が記録される、pattern と callsign、4xx、GET は対象外、`/api/session` への非 GET は対象外、64 KiB 超本文の切り詰め＋controller は全文受信、load が新セッションの最初のイベント | 7 |
| `interfaces/api/SessionRecordingControllerTest`（新規、TestRestTemplate） | CSV の先頭行と行数、Locale、RFC 4180 エスケープ、JSONL の各行と `kind`、summary、空エクスポート | 7 |
| `interfaces/api/ScenarioControllerSessionResetTest`（新規、MockMvc。ScenarioController の既存テストクラスは無い） | load 成功でリセット、失敗ではリセットしない | 2 |
| **合計** | | **+30**（562 → 592、クラス 105 → 110。r1 後に CSV エスケープ・64 KiB フィルタ試験を追加） |

既存テストの期待値は変えない（「既存テストの変更: なし」）。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるテスト |
|---|---|---|
| 1 | `recordTick` を `nextStep` の前に呼ぶ | 1 tick 後の位置が初期位置のままになり、サンプルの位置テスト |
| 2 | 停止中も記録する | 停止中テスト |
| 3 | 失敗した load でもリセットする | 400 でリセットしないテスト |
| 4 | 警報を毎 tick 記録する（差分を取らない） | 継続中は増えないテスト |
| 5 | callsign の組を並べない | A/B を入れ替えた位置での同一ペアテスト |
| 6 | GET も記録する | GET 対象外テスト |
| 7 | 新しいものから捨てる | 上限テスト（残る先頭の `simTime`） |
| 8 | `String.format` を既定 Locale で使う | Locale テスト |
| 9 | `application/session` から `interfaces` の DTO を import する | `ArchitectureRulesTest` |

## 影響範囲

- **新規**（`Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/` 以下）: `application/session/{SimTime,TrackSample,SessionEvent,OperatorInput,ConflictAlertChange,MsawAlertChange,HttpVerb,SessionLimits,SessionSummary,SessionRecorder}.java`、`interfaces/api/OperatorInputRecordingFilter.java`、`interfaces/api/SessionRecordingController.java`、`interfaces/dto/SessionEventJson.java`（JSONL 用）。テスト 4 クラス。`spec/20261206-session-recording/spec.md`。
- **変更**: `config/SimulationTickScheduler.java`（recorder の注入と 1 行）、`interfaces/api/ScenarioController.java`（`startSession` の 1 行）、`config/` に `Clock` と `SessionLimits` の Bean、`Backend/UranosAPI.yml`、`Backend/README.md`、`README.md`（ルート）、`spec/spec.md`、`mise.toml`。
- **README-TOUCH**:
  - `Backend/README.md`: API 表（`:237` 以下）に `GET /api/session/tracks.csv`・`/events.jsonl`・`/summary` の 3 行。記録の範囲・上限・メモリのみであることを 1 段落。
  - `README.md`（ルート）: 「システムの特徴」（`:72`）に 1 行（「セッション記録: `http://localhost:8080/api/session/tracks.csv` などで取り出せる」）。クイックスタートの節と先頭 80 行の START WITH SAMPLE / VAMOS の記述は触らない（`verify-quickstart.sh` check 2）。
  - `spec/spec.md`: 5-2 の行（`:133`）の「実装方針のフック」に `v1 Done（[20261206-session-recording](20261206-session-recording/spec.md)）。メモリのみ・CSV/JSONL` を追記。決定ログ（`:210` 以下）に 1 行。スロット 1 の spec の索引行も、PdM の指示があればここで一緒に足す（`spec/spec.md` はスロット 2 だけが触る）。
- **CHANGES**: CHANGES ファイルは無い。マージ後の GitHub の更新説明に 1 行書く。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Frontend/**`（BFF の `Frontend/app/api/**` を含む）
  - `scripts/**`（`dev-up.sh`、`verify-quickstart.sh`）
  - `AGENTS.md`、`.cursor/**`、`.github/**`、`docs/**`
  - `spec/20261206-numeric-text-input/spec.md`（スロット 1）
  - `aip/**`、既存のシナリオ JSON

## 範囲外（Out of scope）

- Frontend のダウンロードボタン、記録の表示、BFF の中継。
- 永続化（DB、ファイル）と保存期間の管理、改ざん防止。
- 採点・レポート（5-3）、再生（リプレイ）。
- 音声・指示メモ（Frontend 内のみの入力）の記録。
- 記録の開始・停止の API（v1 は load で開始し、常に記録する）。
- 認証・アクセス制御（Backend は現状どおりローカル前提）。

## 実装計画

### Phase 1（1 PR）

1. `application/session` の型と `SessionRecorder`、そのテスト。
2. tick と load への接続。`ScenarioControllerSessionResetTest`。
3. フィルタとそのテスト。
4. 取り出しの controller、`UranosAPI.yml`、README 2 本、そのテスト。
5. `spec/spec.md`、`mise.toml`、Status を Done に。

## 検証

- [x] `cd Backend && ./gradlew test`、`node scripts/check-doc-facts.mjs`、`python3 .github/scripts/check_pr_body.py --diff`
- [ ] 手動（PdM）。`./scripts/dev-up.sh` で起動し、ブラウザで START WITH SAMPLE を押して 60 秒ほど動かす。途中でどれかの機体に針路を指示し、スコークを変える。
  1. `curl -s localhost:8080/api/session/summary` → `scenarioName` が到着サンプルの名前、`simTimeSeconds` がおよそ 60、`trackSampleCount` がおよそ 60 × 5。
  2. `curl -s localhost:8080/api/session/tracks.csv | head` → 先頭行と、5 機ぶんの行。
  3. `curl -s localhost:8080/api/session/events.jsonl` → 先頭が `/api/scenario/load` の `OPERATOR_INPUT`。指示とスコーク変更が、callsign つきで並ぶ。
  4. トップへ戻って羽田 28 機（スロット 1 のマージ後。前ならファイル読み込み）を開始し、数秒後に `events.jsonl` に `CONFLICT_ALERT_CHANGE` が出る。summary の数がリセットされている。
  5. `tracks.csv` を表計算ソフトで開けることを確認する。

## 未解決事項（Unresolved Questions）

- 上限（720,000 サンプル / 100,000 イベント / 本文 64 KiB）は PdM が採用を決定（2026-12-06）。フロントのプロキシ経由で記録を出す件は範囲外のまま。
- BFF 経由（`/api/session/*` を Frontend から取る）にするかは、Frontend の UI と一緒に別 spec で決める。
- 5-3（採点）で必要になる指標（警報の継続秒数、指示回数など）は、この記録から集計する前提で別 spec。

## 関連ドキュメント

- [spec/spec.md](../spec.md) 5-2 / 5-3
- [20260509-phase5-simulation-speed](../20260509-phase5-simulation-speed/spec.md)
- [Backend README](../../Backend/README.md)、`Backend/UranosAPI.yml`
- FAA JO 7210.3 12-2: <https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap12_section_2.html>
- FAA JO 8020.16E Chg 1: <https://www.faa.gov/documentLibrary/media/Order/Order_JO_8020.16E_CHG_1.pdf>
