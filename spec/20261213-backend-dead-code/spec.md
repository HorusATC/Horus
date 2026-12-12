# Backend の死コードとルートの残骸を削除し、未参照クラスと 405 を機械検査で固定する（整理週 G1）

## メタデータ

- **Status**: Draft
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md` の G1、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（`ArchitectureRulesTest` と凍結 allow-list）、[spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)（`/api/session/summary`）、並行するスロット 1 [spec/20261213-frontend-knip/spec.md](../20261213-frontend-knip/spec.md)
- **リポジトリ配置**: `spec/20261213-backend-dead-code/spec.md`
- **前提 main**: `6b6fa335d0f40b00567c2e51f890897bc2b539c9`（#169 マージ後）。行番号・件数はこの commit のもの。計測は監査チェックアウト `/workspace/horus-cleanup-audit`（main 6b6fa33、clean）と、その外に作った試作コピー `/workspace/be-proto` で行った。
- **スロット**: 2（Backend + ルートの残骸）。スロット 1 は spec-43（Frontend knip）。触るファイルは重ならない（「影響範囲」「触れないファイル」）。
- **API**: 変えない。唯一の例外は、存在するパスに対応していない HTTP メソッドを送ったときの応答が **500 → 405** になること（`POST /api/session/summary` を含む）。

## 概要

エージェントがコードを読むとき、どこからも呼ばれないクラスやメソッドは「使われている実装」と見分けがつかず、誤った参照先や重複の温床になる。main 6b6fa33 の Backend には、他の production ファイルから参照されない top-level 型が **7 つ**（監査の 5 つ + コメントの中からしか参照されない `Company` / `FlightNumber`）あり、参照 0 のメソッドが数十ある。ルートには、存在しない Go の出力先を指す `makefile`、`pb/*.proto`、追跡された `.idea/` 7 ファイル、npm 運用の Frontend にある `Frontend/pnpm-lock.yaml` が残っている。

また、`POST /api/session/summary` のように、存在するパスへ対応していないメソッドを送ると、`GlobalExceptionHandler` の `@ExceptionHandler(Exception.class)` が `HttpRequestMethodNotSupportedException` を拾い、**500 `UNEXPECTED_ERROR`** を返す。

この spec で行うこと:

1. 未参照の production クラスを削除する（`Airport` は PdM 決定で削除）。
2. 参照 0 のメソッドを 1 件ずつ確認して削除する。Jackson が使う DTO のアクセサは残す。
3. ルートの残骸を削除し、`.gitignore` に `.idea/` を足す。
4. 対応していないメソッドへの応答を、`GlobalExceptionHandler` で 405 にする。`ApiContractTest` にケースを足す。
5. `ArchitectureRulesTest` に「他の production ファイルから参照されない top-level 型があれば落ちる」規則を、**空の allow-list** で足す。

## 背景・課題

### 現状（main `6b6fa33`、コードで確認）

**未参照クラス**。監査ログ `be-unused.txt` は 5 クラスを挙げる。コメントを除いて名前の出現を数え直すと、次の 7 つになる（`/workspace/spec4243/unref.py` で走査）。

| ファイル（`Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/` 以下） | 行数 | 参照 |
|---|---|---|
| `config/globals/GlobalConstants.java` | 67 | main / test とも 0。`AGENTS.md:22` が「参照ゼロの遺物」と書いている |
| `example/ConflictDetectionExample.java` | 296 | 自分自身のみ。`Backend/README.md:190, 353–354, 542` が言及 |
| `interfaces/dto/RiskAssessmentDto.java` | 27 | main / test とも 0 |
| `domain/model/valueObject/Type/FixType.java` | 9 | main / test とも 0 |
| `domain/model/entity/airport/Airport.java` | 28 | クラスとしての参照は main / test とも 0。監査の `test_refs=14` は、テストの文字列 `"Tokyo International Airport"` などの単語一致 |
| `domain/model/valueObject/Callsign/Company.java` | 7 | `Callsign.java:9–30` の**コメントアウトされた旧実装**からしか参照されない（監査の一覧に無い） |
| `domain/model/valueObject/Callsign/FlightNumber.java` | 5 | 同上（`Callsign.java` のコメント内） |

- **`Airport` 専用のテストは無い。** `src/test` に `airport` を名前に含むファイルは無く、`Airport` を import するテストも無い。したがって「`Airport` のためだけに存在するテスト」の削除対象は 0 件。
- **連鎖**: `Airport.java:8` だけが `valueObject/Type/Runway` を import し、`Runway.java:12` だけが `IlsType` を使う。`Airport` を消すと `Runway`（56 行）と `IlsType`（34 行）が未参照になる。監査の 68 メソッド一覧にある `Runway` の getter 6 件も、クラスごと消える。
- 同じディレクトリの `config/globals/GlobalVariables.java` と `domain/model/entity/airport/RunwayDefinition.java`（record）は使われている。消さない。

**参照 0 のメソッド**。監査の 68 件は「名前の出現回数」による推定で、次の誤りがある。

- 誤検出（消してはいけない）: `ErrorResponse` の getter 5 件（`getTitle`, `getDetail`, `getInstance`, `getTimestamp`, `getErrors`）と `UpdateAtisRequestDto` の setter 5 件（`setRunwayInUse`, `setInformationIdent`, `setWind`, `setQnhHpa`, `setExpectedRevision`）は Jackson が使う。`AtcSimulatorApplicationConfig.initializeOptimizations` は `@PostConstruct` で、フレームワークが呼ぶ。
- 見落とし: `StringUtils.generatePairId` は `ConflictDetector.generatePairId` と名前が同じなので一覧に無いが、呼び出しは 0。`Helicopter.startHovering` は `perform*` 3 メソッドからしか呼ばれず、それらを消すと未参照になる。`Helicopter.isHovering()`, `Helicopter.getHomeBase()`, `FighterJet.getHomeBase()` も呼び出し 0。

**405**。監査チェックアウトの `bootRun` で確認した現状:

| 要求 | 現状 | この spec の後 |
|---|---|---|
| `POST` / `PUT` / `DELETE` / `PATCH /api/session/summary` | 500 `UNEXPECTED_ERROR` | 405 `METHOD_NOT_ALLOWED`、`Allow: GET` |
| `POST /api/conflict/all`、`GET /simulation/start`、`DELETE /api/session/tracks.csv` | 500 | 405 |
| `GET` / `HEAD` / `OPTIONS /api/session/summary` | 200 | 200（変えない） |
| `GET /api/nope`（存在しないパス） | 500 | 500（範囲外） |

`GlobalExceptionHandler`（`config/GlobalExceptionHandler.java`）のハンドラは、`AtcSimulatorException`、`AircraftNotFoundException`、`AircraftConflictException`、`MethodArgumentNotValidException`、`MissingServletRequestParameterException`、`MethodArgumentTypeMismatchException`、`HttpMessageNotReadableException`、`RuntimeException`、`Exception` の 9 つで、メソッド不許可のハンドラは無い。

既存テスト `OperatorInputRecordingFilterTest.sessionApiNonGetIsNotRecorded`（`:109–123`）は、`POST /api/session/summary` の応答について `is4xxClientError() || is5xxServerError()` を assert しているので、405 でも合格する。

**ルートの残骸**。

- `makefile`: ターゲットは `protoAirplane` / `protoStatus` の 2 つで、`pb/airplane/airplane.proto` と `pb/status/status.proto` を、存在しない `./backend/pkg/` へ Go で生成する。
- `pb/airplane/airplane.proto`、`pb/status/status.proto`: `makefile` 以外からの参照は無い（README、docs、scripts、`.github`、Docker を確認）。
- 追跡された `.idea/`: `.gitignore`、`ATC_Game_Project.iml`、`codeStyles/Project.xml`、`codeStyles/codeStyleConfig.xml`、`misc.xml`、`modules.xml`、`vcs.xml` の 7 ファイル。ルート `.gitignore:218–324` は `.idea` の一部だけを無視しており、`.idea/` 全体は無視していない。
- `Frontend/pnpm-lock.yaml`（lockfileVersion 9.0）: CI（`npm ci`）も `Frontend/Dockerfile`（`npm ci --ignore-scripts`）も npm を使う。他の追跡ファイルからの `pnpm` 参照は無い。

### 課題（Problem Statement）

- 死んだコードが、エージェントと人の読む量を増やし、似た名前の実装（例: `GlobalConstants` と `AtcSimulatorConstants`）の取り違えを招く。
- 未参照クラスを検出する検査が無い。javac は public の未使用を報告しない。
- 対応していないメソッドへの 500 は、呼び出し側にサーバー障害と誤解させる。

## 方針

### 決定方針（Decision）

1. **未参照クラスの削除（9 ファイル）**: 上の 7 つ + 連鎖で未参照になる `valueObject/Type/Runway.java` と `valueObject/Type/IlsType.java`。空になった `example/` ディレクトリは消える。`Callsign.java:9–30` のコメントアウトされた旧実装も削除する（`Company` / `FlightNumber` を消すと、存在しない型を指すコメントが残るため）。
   - `Runway` / `IlsType` / `Company` / `FlightNumber` の削除は、依頼の一覧に無い**範囲の追加**である。空 allow-list の新規則を満たすために必要。
2. **メソッドの削除（52 件 + 付随する宣言）**。main と test の両方で、宣言以外に名前が現れないことを 1 件ずつ確認した。試作コピーで削除し、`compileJava` / `compileTestJava` が通ることを確認した。

| ファイル | 削除するメソッド |
|---|---|
| `shared/utility/PerformanceUtils.java` | `getCachedDistance`, `borrowVector`, `returnVector`, `fastSqrt`。付随: private `generateDistanceCacheKey`（`getCachedDistance` からしか呼ばれない）、`AircraftPosition` の import |
| `shared/utility/StringUtils.java` | `isNullOrEmpty`, `extractCallsignFromLine`, `formatAircraftShortInfo`, `formatRiskLevel`, `extractByRegex`, `generatePairId` |
| `shared/utility/MathUtils.java` | `lerp`, `clamp` |
| `shared/utility/GeodeticUtils.java` | `calculateRelativeSpeed`, `calculate3DDistance` |
| `domain/model/entity/flightplan/VerticalConstraints.java` | `toAltitudeConstraint`, `primaryAltitude` |
| `domain/model/entity/flightplan/ProcedureVerticalGuidance.java` | `minutesSidClimbDryRun` |
| `domain/model/entity/aircraft/AircraftBase.java` | `headingCapture`（private）, `resolveEffectiveTargetGroundSpeedKnots`, `getFlightBehavior`, `clearDeparturePhaseMsawInhibit`, `getDetailedInfo` |
| `domain/model/entity/aircraft/guidance/KinematicStep.java` | `State.toPosition`, `resolveDesiredTrackDeg`, `trackCaptured` |
| `domain/model/entity/aircraft/characteristics/AircraftCharacteristics.java` | `getMinSpeed`, `getMaxAltitude`, `getMinAltitude` |
| `domain/model/entity/aircraft/types/helicopter/Helicopter.java` | `stopHovering`, `performVerticalClimb`, `performVerticalDescend`, `performSpotTurn`, `getOperator`, `getPurpose`, `startHovering`, `isHovering()`, `getHomeBase()` |
| `domain/model/entity/aircraft/types/military/FighterJet.java` | `canPerformHighGTurn`, `canGoSupersonic`, `getSquadron`, `getMission`, `getHomeBase` |
| `domain/model/entity/aircraft/types/commercial/CommercialAircraft.java` | `getPerformanceStats` |
| `domain/model/entity/aircraft/factory/AircraftFactory.java` | `createAircraftByCategory` |
| `domain/model/valueObject/AircraftAttributes/VerticalSpeed.java` | `changeVerticalSpeed` |
| `domain/model/valueObject/AircraftAttributes/Heading.java` | `changeHeading` |
| `domain/model/valueObject/AircraftAttributes/Altitude.java` | `changeAltitude`, `compareAltitude` |
| `domain/model/valueObject/AircraftAttributes/GroundSpeed.java` | `changeGroundSpeed` |
| `domain/model/valueObject/Conflict/RiskAssessment.java` | `isUrgent` |
| `domain/model/valueObject/Conflict/AlertLevel.java` | `getPriority` |
| `application/session/SessionRecorder.java` | `isSessionActive` |
| `interfaces/dto/UpdateAtisRequestDto.java` | `isWindPresent`, `isQnhPresent`（どちらも `@JsonIgnore` で、Java からの呼び出し 0。フィールド `windPresent` / `qnhPresent` と、それを読む `:92` / `:113` は残す） |

   - **残す**: `ErrorResponse` の getter 5 件、`UpdateAtisRequestDto` の setter / getter 7 件（Jackson）、`initializeOptimizations`（`@PostConstruct`）、`PerformanceUtils` の `initialize`, `fastSin`, `fastCos`, `getCacheStatistics`, `clearCache`, `runOptimizationBenchmark`、`StringUtils` の `isNullOrBlank`, `formatAircraftBaseInfo`、`FighterJet.performTacticalManeuver`（テストが使う）。
   - `Helicopter` / `FighterJet` のフィールド `operator`, `purpose`, `squadron`, `mission`, `homeBase`, `isHovering` は `toString` / `toRadarString` / `isCurrentlyHovering` が読むので残す。`startHovering` を消すと `isHovering` は true にならないが、以前も呼び出し 0 だったので挙動は変わらない。
   - `PerformanceUtils` の `VECTOR_POOL` は、`borrowVector` / `returnVector` を消すと書き込むだけの状態になる。プールとその初期化ループ（`:25`, `:54–57`）、`AtcSimulatorConstants.VECTOR_POOL_SIZE` は、他に参照が無ければ削除してよい（挙動は変わらない）。`DISTANCE_CACHE` は `clearCache` が使うので残す。
   - 試作では、上の削除（`isWindPresent` / `isQnhPresent` と `VECTOR_POOL` を除く）の後、削除跡の空行で Spotless が 3 ファイル（`AircraftFactory`、`VerticalConstraints`、`StringUtils`）を指摘した。`./gradlew spotlessApply` で直す。
3. **ルートの残骸**: `makefile`、`pb/`（2 ファイル）、`.idea/`（7 ファイル）を `git rm` する。ルート `.gitignore` に `.idea/` を 1 行足す。`Frontend/pnpm-lock.yaml` を `git rm` する（**この spec で許される唯一の `Frontend/` 配下の変更**）。
4. **405**: `GlobalExceptionHandler` に `@ExceptionHandler(HttpRequestMethodNotSupportedException.class)` を足す。
   - 応答: 405、本文は既存と同じ `ErrorResponse` の形。`status=405`、`title="Method Not Allowed"`、`errorCode="METHOD_NOT_ALLOWED"`、`type` は既存の接頭辞 + `:method-not-allowed`。
   - `Allow` ヘッダに、例外が持つ対応メソッド（`getSupportedHttpMethods()`）を入れる。Spring は 405 に `Allow` を求める。
   - `getStatusTitle` の `default` は使わない（title を直接書く）。
   - 試作で、`POST` / `PUT` / `DELETE` / `PATCH /api/session/summary` → 405 + `Allow: GET`、`POST /api/conflict/all`、`GET /simulation/start`、`DELETE /api/session/tracks.csv` → 405、`GET` / `HEAD` / `OPTIONS` summary → 200、`GET /api/nope` → 500 のまま、を確認した。
5. **未参照クラスの規則**: `ArchitectureRulesTest` に、既存と同じ「純粋関数 + 実ツリー + fixture」の形で足す。
   - 対象: `src/main/java` の各ファイルの top-level 型（`class` / `interface` / `enum` / `record` / `@interface`）。型名はファイル名と一致する前提で、ファイル名から取る。
   - 「参照される」: **コメントと文字列リテラルを除いた**他の main ファイルの本文に、型名が単語として現れる。コメントを除くのは、`Company` / `FlightNumber` のようなコメント内の言及を参照と数えないため。
   - 「入口」: そのファイル自身に、Spring が拾う注釈（`@SpringBootApplication`, `@RestController`, `@Controller`, `@Service`, `@Component`, `@Repository`, `@Configuration`, `@ControllerAdvice`, `@RestControllerAdvice`）がある。main 6b6fa33 では 23 ファイルがこれに当たる。
   - allow-list: **作らない**（空）。注釈の一覧も設定ファイルにせず、コード内の定数にする。
   - テストからしか使われない型も違反とする。テスト専用の production コードは、テスト側へ移すか消す。
   - fixture: 参照されない型を 1 つ含む小さな map で違反が報告されること、コメント内だけで参照される型も報告されること、注釈つきの入口は報告されないこと。
6. **コメント**: 新しく足すコメントは、コードから読めない「なぜ」を 1 行で書く場合だけ。削除した箇所に「削除した」というコメントは残さない。

### 検討した他案（Alternatives Considered）

- `Airport` をテスト側へ移す: PdM が削除を決定（2026-12-13）。そもそも `Airport` を使うテストは無い。
- 405 を `spring.mvc.throw-exception-if-no-handler-found` などで全体設定する: メソッド不許可はハンドラの追加で足りる。設定変更は存在しないパスの応答にも影響しうる。
- 未参照検出に ArchUnit などの依存を足す: 既存の `ArchitectureRulesTest` は依存なしのソース走査で、同じ形に揃える。

### トレードオフ（Trade-offs）

- ソース走査の規則は、リフレクションや設定ファイルからの参照を見つけられない。main 6b6fa33 では、その経路で使われる型は Spring 注釈つきの入口だけであることを確認した。将来そのような型が増えたら、allow-list を足さずに、入口とみなす注釈の扱いを見直す。
- メソッド単位の未参照は、この spec では機械検査にしない（範囲外）。

## 完了条件（Success Criteria）

- [ ] 上の 9 クラスのファイルが無く、`Callsign.java` にコメントアウトされた旧実装が無い。
- [ ] 「方針 2」の表のメソッドが無く、残すと書いたメソッドが残っている。
- [ ] `makefile`、`pb/`、`.idea/`、`Frontend/pnpm-lock.yaml` が追跡されていない。`.gitignore` に `.idea/` がある。`git ls-files .idea pb makefile Frontend/pnpm-lock.yaml` が空。
- [ ] `POST` / `PUT` / `DELETE` / `PATCH /api/session/summary` が 405 で、`Allow` に `GET` を含む。`GET /api/session/summary` は 200 で、本文は変わらない。
- [ ] `ArchitectureRulesTest` の新規則が、allow-list なしで合格する。`LAYER_ALLOW_LIST`（8 件）と `VALID_ALLOW_LIST`（1 件）は変えない。
- [ ] `cd Backend && ./gradlew spotlessCheck test` が合格する（下の flaky の注記を参照）。
- [ ] `node scripts/check-doc-facts.mjs` と `python3 .github/scripts/check_pr_body.py --diff` が合格する。
- [ ] `git diff origin/main --stat -- Frontend ':!Frontend/pnpm-lock.yaml'` が空。`.github/**`、`.husky/**`、`AGENTS.md`、`Frontend/README.md` の差分が空。
- [ ] `git diff origin/main -- 'Backend/**/*.java' | rg '^\+\s*(//|/\*|\*\s)'` は、理由コメント（あれば 1 行ずつ）のみ。PR 本文に列挙する。
- [ ] `Backend/README.md` から `ConflictDetectionExample` の記述が消え、`spec/spec.md` の Status と変更履歴が更新されている。

### テスト件数

main 6b6fa33 の基準: **592 テスト、うち 1 skipped**（結果 XML 110 ファイル、失敗 0）。監査ログ `be-test.log` も BUILD SUCCESSFUL。

| ファイル | 内容 | 本数 |
|---|---|---|
| `ArchitectureRulesTest`（既存 5 → 6） | 実ツリーで未参照の top-level 型が無い | +1 |
| 同上 | fixture のテスト `ruleFixturesProveEveryRuleCanFail` に新規則の assert を足す（件数は増えない） | 0 |
| `ApiContractTest`（既存 2 → 5 以上） | `POST /api/session/summary` → 405、`errorCode=METHOD_NOT_ALLOWED`、`Allow` に GET。`PUT` / `DELETE` / `PATCH` も 405。`GET /api/session/summary` → 200（パラメータ化テストなら 1 件でもよい） | +3 以上 |
| 削除するテスト | なし（削除するクラス・メソッド専用のテストは無い） | 0 |
| **合計** | | **592 → 596 以上**（XML 110 ファイルのまま） |

既存テストの期待値は変えない（「既存テストの変更: なし」）。

**flaky の注記**: `OperatorInputRecordingFilterTest.bodyOverSixtyFourKiBIsTruncatedInRecordingButControllerSeesFullBody` は、記録された本文の先頭 64 KiB に `"scenarioName":"big-body"` が含まれることを assert するが、テストが `Map.of` で作る本文のキー順は実行ごとに変わる。main 6b6fa33 で `cleanTest test` を回すと、初回が失敗し、続く 5 回中 3 回が失敗した。削除の試作でも 4 回中 3 回が同じテストだけで失敗した（他の失敗は 0）。この spec では直さない。失敗がこのテストだけなら、再実行で判定し、PR 本文に書く。直す場合は別 spec。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるテスト |
|---|---|---|
| 1 | 405 のハンドラを消す | `ApiContractTest` の 405 ケース（500 に戻る） |
| 2 | 405 のハンドラで `Allow` を付けない | `ApiContractTest` の `Allow` の assert |
| 3 | 削除した未参照クラス（例: `FixType`）を戻す | `ArchitectureRulesTest` の新規則 |
| 4 | `Airport` だけ消し、`Runway` を残す | `ArchitectureRulesTest` の新規則（`Runway` が未参照） |
| 5 | 新規則でコメントを除かないようにする | fixture の「コメント内だけで参照される型」 |
| 6 | 新規則で入口の注釈を見ないようにする | 実ツリー（controller などが報告される） |
| 7 | `Frontend/pnpm-lock.yaml` 以外の Frontend ファイルを変える | レビュー（`git diff --stat`） |

## 影響範囲

- **削除**（`Backend/src/main/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/` 以下）: `config/globals/GlobalConstants.java`、`example/ConflictDetectionExample.java`、`interfaces/dto/RiskAssessmentDto.java`、`domain/model/valueObject/Type/FixType.java`、`domain/model/entity/airport/Airport.java`、`domain/model/valueObject/Type/Runway.java`、`domain/model/valueObject/Type/IlsType.java`、`domain/model/valueObject/Callsign/Company.java`、`domain/model/valueObject/Callsign/FlightNumber.java`。ルート: `makefile`、`pb/airplane/airplane.proto`、`pb/status/status.proto`、`.idea/` の 7 ファイル、`Frontend/pnpm-lock.yaml`。
- **変更**: 「方針 2」の表のファイル、`domain/model/valueObject/Callsign/Callsign.java`（コメントの旧実装）、必要なら `shared/constants/AtcSimulatorConstants.java`（`VECTOR_POOL_SIZE`）、`config/GlobalExceptionHandler.java`、`src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ArchitectureRulesTest.java`、`src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ApiContractTest.java`、`.gitignore`、`Backend/README.md`、`README.md`（ルート、必要な場合のみ）、`spec/spec.md`、この spec のフォルダ。
- **README-TOUCH**:
  - `Backend/README.md`: `:190` の `./gradlew run --args="...ConflictDetectionExample"` の行（application プラグインが無いので、もともと動かないコマンド）、`:353–354` のツリーの `example/` と `ConflictDetectionExample.java`、`:542` の `java -cp build/libs/atc-simulator.jar ...ConflictDetectionExample` を削除する。405 について API のエラー応答の説明があれば 1 行足す。
  - `README.md`（ルート）: 削除するもの（`makefile`、`pb`、`.idea`、`pnpm-lock`、削除クラス）への言及は無い（確認済み）。変更は不要の見込み。`spec/spec.md` と同じく、**ルート README はこの spec だけが触る**。
  - `spec/spec.md`: この spec の Status を Done にし、変更履歴（`:211` の上）に `| 2026-12-13 | Backend の死コードとルートの残骸の削除、未参照クラス規則、405（[20261213-backend-dead-code](20261213-backend-dead-code/spec.md)） |` を足す。spec-43 の行も、PdM の指示があればここで一緒に足す。**`spec/spec.md` はこの spec だけが触る。**
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Frontend/**`（`Frontend/pnpm-lock.yaml` の削除を除く）。`Frontend/README.md` は spec-43 が触る。
  - `.github/**`（spec-43 が frontend ジョブに knip を足す）、`.husky/**`（spec-43 が pre-push に knip を足す）
  - `AGENTS.md`（`:22` が `GlobalConstants` に言及しているが、README ではないので、この PR では触らない。follow-up）
  - `scripts/**`、`docs/**`、`.cursor/**`、`aip/**`、`Backend/UranosAPI.yml`
  - `spec/20261213-frontend-knip/spec.md`（スロット 1）

## 範囲外（Out of scope）

- 存在しないパス（`NoResourceFoundException`）が 500 になる問題。
- メソッド単位の未参照を検出する常時の検査。
- 重複の統合（max-risk、地球半径、距離計算。G3）、`legacy` コメント 5 件。
- `resetButton` の配線または削除（G4、PdM 判断待ち）。
- flaky な 64 KiB テストの修正。
- Frontend の knip（spec-43）。

## 実装計画

### Phase 1（1 PR）

1. 9 クラスと `Callsign.java` の旧コメントを削除。
2. 「方針 2」のメソッドを削除し、`spotlessApply`。
3. ルートの残骸を削除し、`.gitignore` に `.idea/`。
4. 405 のハンドラと `ApiContractTest` のケース。
5. `ArchitectureRulesTest` の新規則と fixture。
6. `Backend/README.md`、`spec/spec.md`、Status を Done に。

## 検証

1. `cd Backend && ./gradlew spotlessCheck cleanTest test`。件数と、失敗が flaky の 1 件だけかを記録する。
2. `./gradlew bootRun` を起動し、次を確認する:
   - `curl -s -i -X POST localhost:8080/api/session/summary` → `405`、`Allow: GET`、`METHOD_NOT_ALLOWED`。
   - `curl -s -o /dev/null -w '%{http_code}' localhost:8080/api/session/summary` → `200`。
   - `curl -s -o /dev/null -w '%{http_code}' -X POST localhost:8080/api/conflict/all` → `405`。
   - `curl -s localhost:8080/api/session/tracks.csv | head -1` → 変更前と同じ先頭行。
3. `git ls-files .idea pb makefile Frontend/pnpm-lock.yaml` が空。
4. `node scripts/check-doc-facts.mjs`。
5. `git diff origin/main --stat` を PR 本文に貼り、触れないファイルが無いことを示す。

## 未解決事項（Unresolved Questions）

- 範囲の追加（`Runway`、`IlsType`、`Company`、`FlightNumber`、`Callsign.java` のコメント）を、この PR に含めるか。含めないと、空 allow-list の新規則が落ちる。
- `AGENTS.md:22` の `GlobalConstants` への言及を、いつ消すか（整理週の文書の整理で扱う）。
- flaky な 64 KiB テストを、別 spec で直す時期。
- 存在しないパスの 500 を 404 にするか。

## 関連ドキュメント

- 整理週計画（G1）
- [20261206-code-rule-checks](../20261206-code-rule-checks/spec.md)
- [20261206-session-recording](../20261206-session-recording/spec.md)
- [Backend README](../../Backend/README.md)
- 並行: [20261213-frontend-knip](../20261213-frontend-knip/spec.md)

## PdM 追記（2026-12-13）

- `Runway`、`IlsType`、`Company`、`FlightNumber` と `Callsign.java` のコメントアウト済みブロックも削除してよい（未参照クラスのルールと矛盾させないため）。
- `AGENTS.md:22` の `GlobalConstants` への言及も、この PR で現在のクラス名に直す。消したものを指す文書を残さない。
- `OperatorInputRecordingFilterTest.bodyOverSixtyFourKiBIsTruncatedInRecordingButControllerSeesFullBody` の不安定さは、この PR で直す。`Map.of` の順序に依存しない比較にし、`./gradlew test` を 3 回続けて全件成功させる。再実行で済ませない。
- `PerformanceUtils` の書き込み専用 `VECTOR_POOL` も削除する。
