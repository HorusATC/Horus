# Backend の重複を統合する: 機体ごとの最大危険度、地球半径、距離計算、死んだ距離キャッシュ（整理週 G3）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md` の G3、[spec/20261213-backend-dead-code/spec.md](../20261213-backend-dead-code/spec.md)（#171、G1）、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（`ArchitectureRulesTest`）、[spec/20261122-runway-distance-rbl/spec.md](../20261122-runway-distance-rbl/spec.md)（地球半径 6378.1 km と距離計算の前提）
- **リポジトリ配置**: `spec/20261213-backend-dedupe/spec.md`
- **前提 main**: `8fe725e223f09e3457a476617a3a7d334e3ce578`（#171 マージ後）。行番号・件数はこの commit のもの。計測は `8fe725e` の worktree `/workspace/horus-g3` で行った。
- **スロット**: Backend。触るのは `Backend/**`、`AGENTS.md`（影響がある場合のみ）、`spec/spec.md`、この spec のフォルダ。並行する Frontend の PR（#170 knip、後の G4）が `Frontend/**`、`.github/**`、`.husky/**` を持つ。
- **API**: 変えない。シミュレーションの挙動も変えない。距離の値は、統合によって浮動小数点の丸めの範囲（下の許容差）でしか変わらないこと。

## 概要

同じ計算が Backend の複数の場所にあると、エージェントはどれが正かを判断できず、片方だけを直して食い違いを生む。main `8fe725e` には次の重複がある。

1. **機体ごとの最大危険度**: `SessionRecorder.maxRiskFor` と `GetAllAircraftLocationsWithRiskUseCase.calculateMaxRiskForAircraft` が、同じ処理を別々に持つ。`ConflictAlertService.getConflictStatistics` の `maxRiskLevel` は、全ペアの最大で、意味が違う。
2. **距離計算**: `ConflictDetector.calculateRelativePosition` が、`PositionUtils.calculateApproximateDistance` と同じ平面近似を独自に書いている。
3. **死んだ距離キャッシュ**: `PerformanceUtils` の `DISTANCE_CACHE` は、#171 で `getCachedDistance` を消した後、どこからも書き込まれない。

地球半径 6378.1 は、計画を書いた時点（`6b6fa33`）では `GlobalConstants` と `AtcSimulatorConstants` の 2 か所にあった。#171 が `GlobalConstants` を削除したので、**main `8fe725e` では `AtcSimulatorConstants.EARTH_RADIUS` の 1 か所だけ**になっている。この spec では、1 か所のままであることを規則で固定する。

## 背景・課題

### 現状（main `8fe725e`、コードで確認）

**最大危険度**

| 場所 | 処理 | 用途 |
|---|---|---|
| `application/session/SessionRecorder.java:166–181` `maxRiskFor` | 対象機以外の各機について `conflicts.get(new ConflictPair(target, other))` を引き、`riskLevel` の最大を返す。無ければ 0.0 | `tracks.csv` の `risk_level`（`:144`） |
| `application/GetAllAircraftLocationsWithRiskUseCase.java:194–207` `calculateMaxRiskForAircraft` | 同じ処理（比較の書き方が `!other...equals(target)` と違うだけ） | `/aircraft/location/all` の `riskLevel`（`:64`） |
| `application/ConflictAlertService.java:153–168` | 全ペアの `riskLevel` の最大と平均 | `/api/conflict/statistics` の `maxRiskLevel` |

- `ConflictPair` は、コンストラクタで callsign を辞書順に並べる（`ConflictDetector.java:31–40`）ので、引く順番は結果に影響しない。
- `calculateAllConflicts` は、`riskLevel > 0.0` のペアだけを map に入れる（`ConflictDetector.java:83`）。
- `GetAllAircraftLocationsWithRiskUseCase` は、`AircraftBase` でない機体に `riskLevel = 0.0` を返す（`:61`）。すべての機体クラスは `AircraftBase` を継承している。
- **tick ごとの `detectAlert` の二重呼び出し**: `SessionRecorder.recordTick` は、`toSample`（`:82` → `:145`）と `recordMsawDiffs`（`:85` → `:219`）で、各機の `msawDetector.detectAlert(aircraft)` を 2 回呼ぶ。これは MSAW の計算で、最大危険度とは関係ない。

**地球半径**

- `shared/constants/AtcSimulatorConstants.java:25`: `EARTH_RADIUS = 6378.1`。`:43–45` で `EARTH_RADIUS_NM` などを導く。
- production の `.java` で `6378` または `6371` のリテラルを含むのは、この 1 行だけ。
- テスト `infrastructure/fix/AipSlice3GeometryAndConstraintTest.java:27` は、独立した照合用に `EARTH_RADIUS_KM = 6371.0` を持つ。production ではないので対象外。

**距離**

| 実装 | 式 | 使う場所 |
|---|---|---|
| `GeodeticUtils.calculateHorizontalDistance`（`:45–55`） | 平面近似が 50 NM 未満ならその値、それ以外は haversine（`:60–77`）。地球半径は `EARTH_RADIUS` | コンフリクトの現在距離（`ConflictDetector.java:123`）、MSAW、間隔基準、シナリオ |
| `PositionUtils.calculateApproximateDistance`（`:175–188`） | 平均緯度で経度差を補正する平面近似。km で返す | `GeodeticUtils.approximateHorizontalDistance` 経由で、候補ペアの絞り込み（`ConflictDetector.java:428`） |
| `ConflictDetector.calculateRelativePosition`（`:445–457`） | 同じ平面近似で、東向き・北向きの成分（m）と高度差を返す | CPA 計算（`:176`）だけ |
| `HoldingPatternGeometry.planarDistanceNm` など（`:275–345`） | 緯度 1 度 = 60 NM とする平面近似 | ホールディングの幾何 |

- `ConflictDetector` の相対位置は、距離だけでなく CPA のベクトル計算（相対位置と相対速度の内積）に使う。スカラーの距離に置き換えることはできない。
- 相対速度がほぼ 0 のとき、CPA の最接近水平距離は相対位置の大きさになる（`:196–197`）。

**数値の差**（`/workspace/g3/Cpa.java`、乱数の 20 万組、緯度 30–42 度、経度 132–144 度）

| 比較 | 結果 |
|---|---|
| `ConflictDetector` の相対位置の大きさと `PositionUtils` の平面近似（50 NM 未満） | 差があるのは丸めだけ。最大 2.1e-14 NM（相対 6e-16） |
| 同じ比較（50 NM 以上） | 最大 0.106 NM（相対 3.5e-4）。例: 羽田–伊丹 233.951 NM 対 haversine 233.924 NM、羽田–新千歳 457.274 NM 対 457.249 NM |
| `HoldingPatternGeometry` の 60 NM/度 と `EARTH_RADIUS` による平面近似 | 約 0.18% 小さい（緯度 1 度 = 60 NM 対 60.107 NM） |

- 候補ペアの絞り込みは平面近似で 50 NM 以下のペアだけを残す（`MAX_CONSIDERATION_DISTANCE = 50.0`）。50 NM 未満では `GeodeticUtils.calculateHorizontalDistance` も平面近似を返すので、評価されるペアでは、`ConflictDetector` の式と `GeodeticUtils` の距離は丸めの範囲で一致する。

**PerformanceUtils**

- `shared/utility/PerformanceUtils.java` は 155 行。残っているのは、三角関数の表（`SIN_CACHE` / `COS_CACHE`）、`initialize`、`fastSin`、`fastCos`、`runOptimizationBenchmark`、そして死んだ `DISTANCE_CACHE`（`:19`）、`cacheHits`（`:22`）、`cacheMisses`（`:23`）、`getCacheStatistics`（`:110–114`）、`clearCache`（`:119–123`）。
- `cacheHits` / `cacheMisses` はどこでも増やされない。`getCacheStatistics` は常に `[0, 0, 0]` を返す。
- `CommercialAircraftOptimizationTest` は、`:47` と `:201` で `clearCache` を呼び、`:218` で統計を取り、`:226–228` で表示し、`:235–238` で「要求数が 0 より大きいときだけ、ヒット率が NaN でない」ことを assert する。要求数は常に 0 なので、この assert は実行されない。つまり、キャッシュに関する部分は**何も検証していない**。
- 同じテストの本当の assert は、1 機 1 ステップあたりの時間 < 10 ms（`:232–234`）と、`fastSin` / `fastCos` の誤差 < 0.01（テスト 4）、航空機の基本動作。
- production で `PerformanceUtils` を使うのは、`initialize`（`AtcSimulatorApplicationConfig:22`、`CommercialAircraft:78, 102`）と `runOptimizationBenchmark`（`AtcSimulatorApplicationConfig:25`）だけ。`fastSin` / `fastCos` はテストからしか呼ばれない。クラスは空にも単純にもならないので、残す。
- `POSITION_CACHE_SIZE`（`AtcSimulatorConstants:59`）は `DISTANCE_CACHE` からしか使われない。

### 課題（Problem Statement）

- 同じ最大危険度の処理が 2 か所にあり、片方だけ変えると `tracks.csv` と位置 API の危険度が食い違う。
- 同じ平面近似が 2 か所にあり、片方の地球モデルを変えると CPA と現在距離がずれる。
- 死んだキャッシュと、それを見るだけのテストが残っている。

## 方針

### 決定方針（Decision）

1. **特性化テストを先に書く**（移動の前に、1 つのコミットとして残す）。公開された境界面で、現在の値を固定する。
   - 位置 API: 3 機以上が互いに危険度を持つ場面で、`GET /aircraft/location/all` の各機の `riskLevel` が、`GET /api/conflict/all` のその機体を含むペアの `riskLevel` の最大（ペアが無ければ 0）と一致する。機体が 0 機・1 機のとき 0。
   - セッション記録: 同じ場面で `tracks.csv` の `risk_level` が、同じ機体の位置 API の `riskLevel` と一致する（CSV は小数 1 桁なので、その桁で比べる）。
   - 統計: `GET /api/conflict/statistics` の `maxRiskLevel` が、全ペアの `riskLevel` の最大と一致する。これは機体ごとの最大とは別の値であることを、機体ごとの最大より大きい場面で示す。
   - 距離: 下の「3. 距離」の表の組で、`ConflictDetector.calculateConflictRisk` が返す `closestHorizontalDistance`（API の `/api/conflict/all` は危険度 0 のペアを含まないので、ドメインの公開メソッドで比べる。相対速度がほぼ 0 のペアでは、CPA の最接近距離は現在の相対位置の大きさになる）と `GeodeticUtils.calculateHorizontalDistance` を比べ、許容差を assert する。
2. **最大危険度の統合**: 機体ごとの最大を 1 つの static メソッドにする。置き場所は `domain/model/valueObject/Conflict/` の新しいクラス（例: `AircraftMaxRisk`）か、`RiskAssessment` の static メソッド。`application/session` は `interfaces` を import できない（層の規則）ので、`domain` に置く。
   - 入力: 対象の callsign、ペアごとの `RiskAssessment` の map、全機のリスト。出力と計算順は現在と同じ（同じ順番で比べ、`>` で更新）。
   - `SessionRecorder` と `GetAllAircraftLocationsWithRiskUseCase` は、このメソッドを呼ぶだけにする。
   - `ConflictAlertService` の統計の最大は、全ペアの最大で意味が違うので、統合しない。共通にするのは「最大を取る」部分だけで、無理に同じメソッドにしない。
3. **`detectAlert` の二重呼び出し**: 最大危険度の統合では消えない。消すには、`recordTick` で各機の MSAW を 1 回だけ計算して両方に渡す変更が要る。`detectAlert` が同じ入力に同じ結果を返すなら結果は変わらないが、この spec の目的（重複の統合）とは別の変更なので、**この PR では変えない**。follow-up とする。
4. **地球半径**: 変更なし。`ArchitectureRulesTest` の規則で、production の地球半径の定義が `shared/constants/AtcSimulatorConstants.java` の 1 ファイルだけであることを固定する。
5. **距離**: `ConflictDetector.calculateRelativePosition` の平面近似を、`PositionUtils` の 1 つの実装から得る。
   - `PositionUtils` に、東向き・北向きの成分（km）を返す static メソッド（例: `planarOffsetKm(lat1, lon1, lat2, lon2)` → `double[]{east, north}`）を足し、`calculateApproximateDistance` はその大きさとして書き直す。
   - `ConflictDetector.calculateRelativePosition` は、その成分を m に直して使う。高度差の扱いは変えない。
   - **どちらを正とするか**: 平面近似の式は両者で同じなので、優劣は付かない。地球モデルは、Horus の他の距離計算が使う `AtcSimulatorConstants.EARTH_RADIUS = 6378.1`（IAU の公称赤道半径 6,378.1 km。NIMA TR8350.2 の WGS 84 長半径は 6,378,137.0 m）をそのまま使う。値は変えない。
   - haversine への置き換えはしない。CPA は成分を必要とし、50 NM 未満では haversine と平面近似の差が小さいため、置き換えると挙動が変わるだけで利点が無い。
   - `HoldingPatternGeometry` の 60 NM/度は、約 0.18% 違う別の近似である。統合するとホールディングの挙動が変わるので、この spec では触らない（範囲外）。
   - **許容差**: 統合後の CPA の距離と、統合前の値との差は 1e-9 NM 以下。特性化テストは、50 NM 未満の組で `|CPA 距離 − GeodeticUtils.calculateHorizontalDistance| <= 1e-9 NM` を assert する。
6. **PerformanceUtils**: `DISTANCE_CACHE`、`cacheHits`、`cacheMisses`、`getCacheStatistics`、`clearCache` と、`Map` / `ConcurrentHashMap` の import を削除する。`AtcSimulatorConstants.POSITION_CACHE_SIZE` も削除する。
   - `CommercialAircraftOptimizationTest`: `clearCache()` の 2 か所、統計の取得と表示（`:218`、`:226–228`）、実行されないヒット率の assert（`:235–238`）を削除する。時間の assert（`:232–234`）と他の assert は残す。テスト 5 は CI では無効（`@DisabledIfEnvironmentVariable(CI)`）だが、既存の無効化は変えない。
7. **回帰の規則**（`ArchitectureRulesTest`、純粋関数 + 実ツリー + fixture、allow-list なし）:
   - **地球半径**: production ファイルのうち、コメントと文字列を除いた本文に `6378` または `6371` で始まる数値リテラルがあるか、`EARTH_RADIUS` という名前のフィールドを宣言している（`EARTH_RADIUS... =`）ファイルの一覧を返す。実ツリーでは、その一覧が `shared/constants/AtcSimulatorConstants.java` の 1 件だけであること（`containsExactly`）。0 件でも落ちる。
   - **距離の実装**: コメントと文字列を除いた本文について、(a) haversine の signature `atan2(Math.sqrt` を含むファイルの一覧が `shared/utility/GeodeticUtils.java` の 1 件だけ、(b) 平面近似の経度補正の signature（`Math.cos(` を含み、かつ `EARTH_RADIUS` を含む行、または `correctedDeltaLon`）を含むファイルの一覧が `shared/utility/PositionUtils.java` の 1 件だけ、であることを assert する。
   - fixture: 2 つ目の地球半径、2 つ目の haversine、2 つ目の平面近似を含む小さな map で、違反のファイルが正確な一覧で報告されること（`containsExactly`）。
8. **コメント**: 新しく足すコメントは、コードから読めない「なぜ」を 1 行で書く場合だけ。

### 検討した他案（Alternatives Considered）

- 統計の最大も同じメソッドにする: 対象（全ペア）が違い、機体ごとの最大とは意味が違う。
- CPA の距離を haversine にする: CPA はベクトルの成分を使う。50 NM 未満では差が丸め程度で、変える理由がない。
- `HoldingPatternGeometry` も統合する: 値が約 0.18% 変わり、ホールディングの判定が変わる。別 spec。
- `detectAlert` の二重呼び出しをこの PR で消す: 結果は変わらない見込みだが、重複の統合とは別の変更で、レビューの範囲が広がる。

### トレードオフ（Trade-offs）

- signature による検出は、書き方を変えればすり抜けられる。目的は、過去にあった重複（`ConflictDetector` の独自式、`GlobalConstants` の地球半径）が戻らないことを固定すること。
- 距離の共通化で、平面近似の成分の計算順が変わると、最後の桁が変わりうる。許容差 1e-9 NM は、観測した丸めの差（2e-14 NM）より十分大きく、表示の桁（小数 1 桁の NM など）より十分小さい。

## 完了条件（Success Criteria）

- [x] 特性化テストが、統合の前のコミットで main の挙動に対して合格している（PR 本文にそのコミットを書く）。
- [x] `SessionRecorder.maxRiskFor` と `GetAllAircraftLocationsWithRiskUseCase.calculateMaxRiskForAircraft` が無く、両方が 1 つの実装を呼ぶ。
- [x] `ConflictDetector.calculateRelativePosition` に、経度補正の平面近似が直接書かれていない。
- [x] `PerformanceUtils` に `DISTANCE_CACHE`、`cacheHits`、`cacheMisses`、`getCacheStatistics`、`clearCache` が無く、`POSITION_CACHE_SIZE` が無い。`PerformanceUtils` は残る。
- [x] `ArchitectureRulesTest` の新しい 2 規則が、allow-list なしで合格する。`LAYER_ALLOW_LIST`（8 件）と `VALID_ALLOW_LIST`（1 件）は変えない。
- [x] `cd Backend && ./gradlew spotlessCheck cleanTest test` を 3 回続けて合格する。
- [x] main と変更後で、スクリプトで同じシナリオを動かし、API 応答を比べて差が無い（「検証」）。
- [x] `node scripts/check-doc-facts.mjs` と `python3 .github/scripts/check_pr_body.py --diff` が合格する。
- [x] `git diff origin/main --stat -- Frontend .github .husky` が空。
- [x] `git diff origin/main -- 'Backend/**/*.java' | rg '^\+\s*(//|/\*|\*\s)'` は、理由コメント（あれば 1 行ずつ）のみ。
- [x] `Backend/README.md` と `spec/spec.md` が更新されている。
- [x] PdM: `detectAlert` は tick あたり機体ごとに 1 回。`fix/airports.json` の RJAF ARP を AIP AD 2.2 に合わせ、滑走路付き空港の ARP 近接テストを追加。

### テスト件数

main `8fe725e` の基準: **598 テスト、うち 1 skipped**（結果 XML 110 ファイル、失敗 0。`spotlessCheck cleanTest test` で確認）。skipped は `ConflictReplayFiveArrivalProbeTest.fiveArrivalReplayWritesCurrentViolationRows`。

| ファイル | 内容 | 本数 |
|---|---|---|
| 特性化（新規、`application/AircraftMaxRiskCharacterizationTest`） | 位置 API の機体ごとの最大、0 機・1 機、tracks.csv と位置 API の一致、統計の最大は全ペア、MSAW 記録内容、自己ペア除外 | +6 |
| 特性化（新規、`domain/model/service/conflict/CpaDistanceAgreementTest`） | 50 NM 未満の組で CPA 距離と `GeodeticUtils` の差 <= 1e-9 NM、50 NM 以上で平面近似と haversine の差を記録 | +2 |
| `ArchitectureRulesTest`（既存 6 → 8） | 地球半径が 1 ファイル、距離の実装が各 1 ファイル | +2 |
| 同上 | fixture のテストに新規則の `containsExactly` を足す（件数は増えない） | 0 |
| `CommercialAircraftOptimizationTest`（既存 6） | キャッシュの assert を消すが、テストメソッドは消さない | 0 |
| `SessionRecorderTest` | `detectAlert` を機体ごとに 1 回だけ呼ぶ | +1 |
| `AirportArpProximityTest`（新規） | RJAF ARP を AIP に固定、滑走路付き空港の ARP が閾値から 10 km 以内 | +2 |
| **合計** | | **598 → 611**（skipped 1 のまま。XML 110 → 113） |

既存テストの期待値は変えない（「既存テストの変更: `CommercialAircraftOptimizationTest` から、死んだキャッシュだけを見る部分を削除」）。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるテスト |
|---|---|---|
| 1 | 共通の最大危険度で `>` を `>=` ではなく `<` にする | 特性化テスト（位置 API） |
| 2 | `AircraftMaxRisk` の自己除外を外し、map に `ConflictPair(a,a)` を置く | `AircraftMaxRiskCharacterizationTest.forAircraftIgnoresSelfPairEvenWhenPresentInMap` |
| 3 | 統計の最大を機体ごとの最大に置き換える | 統計の特性化テスト |
| 4 | `ConflictDetector` に独自の平面近似を書き戻す | 距離の実装の規則 |
| 5 | 平面近似の経度補正を片方だけ `cos(lat1)` にする | MSAW / 進入廊 / wake 境界テスト（`CpaDistanceAgreementTest` では生き残る） |
| 6 | 地球半径のリテラルを別の production ファイルに書く | 地球半径の規則 |
| 7 | `AtcSimulatorConstants` の `EARTH_RADIUS` の名前を変えて定義を消す | 地球半径の規則（0 件） |
| 8 | haversine をもう 1 ファイルに書く | 距離の実装の規則 |
| 9 | 削除した `clearCache` を戻す | コンパイル（呼び出し側が無い）ではなく、レビューと `rg` |

## 影響範囲

- **新規**: 機体ごとの最大危険度のクラス（`domain/model/valueObject/Conflict/`）、特性化テスト 2 クラス、この spec のフォルダ。
- **変更**: `application/session/SessionRecorder.java`、`application/GetAllAircraftLocationsWithRiskUseCase.java`、`domain/model/service/conflict/ConflictDetector.java`、`shared/utility/PositionUtils.java`、`shared/utility/PerformanceUtils.java`、`shared/constants/AtcSimulatorConstants.java`、`src/test/.../commercial/CommercialAircraftOptimizationTest.java`、`src/test/.../ArchitectureRulesTest.java`、`Backend/README.md`、`spec/spec.md`、必要なら `AGENTS.md`。
- **README-TOUCH**:
  - `Backend/README.md`: `GeodeticUtils`（`:349`、`:406`）の説明に、距離と平面近似の実装の置き場所（`GeodeticUtils` は haversine と切り替え、`PositionUtils` は平面近似）と、地球半径が `AtcSimulatorConstants` の 1 か所であることを 1〜2 行で書く。
  - `AGENTS.md`: `:22` は「ドメイン定数は、型付きの単一ソース（Backend は `shared/constants/*` …）」と既に書いており、変更は不要の見込み。食い違いがあれば直す。
  - `spec/spec.md`: この spec の Status を Done にし、変更履歴（`:211` の上）に `| 2026-12-13 | Backend の重複統合: 機体ごとの最大危険度、距離の平面近似、死んだ距離キャッシュ、地球半径と距離実装の規則（[20261213-backend-dedupe](20261213-backend-dedupe/spec.md)） |` を足す。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Frontend/**`、`.github/**`、`.husky/**`（並行する Frontend の PR）
  - `domain/model/entity/flightplan/HoldingPatternGeometry.java`
  - `README.md`（ルート）、`scripts/**`、`docs/**`、`.cursor/**`、`aip/**`、`Backend/UranosAPI.yml`

## 範囲外（Out of scope）

- `detectAlert` の tick ごとの二重呼び出し。
- `HoldingPatternGeometry` の 60 NM/度の近似。
- Frontend の距離計算と地球半径（`rangeBearing.ts`、`CoordinateManager`、G4）。
- 地球半径の値の見直し（6378.1 のまま）。
- メソッド単位の未参照検出。

## 実装計画

### Phase 1（1 PR）

1. 特性化テストを書き、main の挙動で合格させる（コミットを分ける）。
2. 最大危険度の統合。
3. 平面近似の共通化。
4. PerformanceUtils の死んだキャッシュと、テストの該当部分の削除。
5. `ArchitectureRulesTest` の 2 規則と fixture。
6. README、`spec/spec.md`、Status を Done に。

## 検証

1. `cd Backend && ./gradlew spotlessCheck cleanTest test` を 3 回。件数 611、skipped 1。
2. API 応答の比較（#171 のレビューと同じ方法）: main `8fe725e` と変更後の Backend をそれぞれ起動し、`/workspace/horus-verify-artifacts/pr171-live/ab.py` と同じ手順（羽田テンプレートを load、各 GET、指示・ATIS・エラー系、対応していないメソッド）を実行する。さらに、一時停止した状態でシミュレーションを一定 tick 進め、各 tick で `/aircraft/location/all`、`/api/conflict/all`、`/api/conflict/statistics`、`/api/session/tracks.csv` を保存して比べる。
   - 比べ方: `timestamp` と `traceId` を除いて一致すること。距離と危険度の数値は、差が 1e-9 以下なら一致とみなす。
   - シミュレーションは実時間で進むので、tick を揃えるには、開始後に一時停止し、決めた手順で進める。tick を揃えられない場合は、tracks.csv の同じ `sim_time_s` の行どうしを比べる。
3. `rg -n 'DISTANCE_CACHE|cacheHits|getCacheStatistics|clearCache|POSITION_CACHE_SIZE' Backend/src` が空。
4. `node scripts/check-doc-facts.mjs`。
5. `git diff origin/main --stat` を PR 本文に貼る。

## 未解決事項（Unresolved Questions）

- 機体ごとの最大危険度の置き場所（新しいクラスか `RiskAssessment` の static メソッドか）。
- `detectAlert` の二重呼び出しを、次の Backend の spec で消すか。
- `HoldingPatternGeometry` の 60 NM/度を、`EARTH_RADIUS` による近似に揃えるか（挙動が約 0.18% 変わる）。
- `fastSin` / `fastCos` はテストからしか呼ばれない。`PerformanceUtils` をさらに小さくするか。

## 関連ドキュメント

- 整理週計画（G3）
- [20261213-backend-dead-code](../20261213-backend-dead-code/spec.md)
- [20261122-runway-distance-rbl](../20261122-runway-distance-rbl/spec.md)
- [Backend README](../../Backend/README.md)
- NIMA TR8350.2 (WGS 84): <https://gis-lab.info/docs/nima-tr8350.2-wgs84fin.pdf>
- IAU 2015 Resolution B3（公称赤道半径 6,378.1 km）

## PdM 追記（2026-12-13）

- decision-log の 6 つの提案はすべて採用する。
- 1 tick に 2 回走っている `detectAlert` も、この PR で 1 回にまとめる。`recordTick` で一度だけ計算し、その結果を `toSample` と `recordMsawDiffs` の両方に渡す。記録される内容（`tracks.csv` の `msaw` 列と MSAW イベント）は変えず、特性テストで固定する。
- `fix/airports.json` の空港基準点を直し、テストで固定する。
  - 松本（RJAF）の経度が 136.2239 になっているが、実際の空港は東経 137.9 付近にあるように見える。AIP Japan の RJAF AD 2.2（ARP の座標）で確かめ、違っていれば AIP の値に直す。出典は PR 本文に書く。
  - 新しいテストを追加する。`runways.json` に滑走路を持つ空港はすべて、空港基準点がその空港の滑走路進入端から 10 km 以内にあること。違反は完全一致のリストで報告し、許可リストは持たない。
  - このテストで見つかった他の空港も、AIP で確認してから同じ PR で直す。
