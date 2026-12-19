# 残っている Frontend の手書き API DTO を `types/api.generated.ts` から導く型に置き換え、#176 の小さな指摘 3 件を閉じる（整理週 G7 の続き）

## メタデータ

- **Status**: Implemented
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-20
- **関連**: [spec/20261220-api-contract-types/spec.md](../20261220-api-contract-types/spec.md)（#176、G7。PdM 決定 D4「残りの手書き DTO は後続 PR」）、`decision-log.md` 2026-12-20 01:17 JST「#176 merged」（指摘: `inputs.file("openapi.json")`、`backendRewrites.test.ts` の件数の歯止め、`Frontend/README.md:138`）
- **リポジトリ配置**: `spec/20261220-remaining-api-types/spec.md`
- **前提 main**: `origin/main` = `be009f77508ff61e8c146cbdadf1207a35beb469`（#176 マージ後）。行番号・件数はこの commit のもの。
- **試作**: `/workspace/horus-ops/spec-49-prototype.patch`（`origin/main` に `git apply` で当たる。27 ファイル、+548 / −310 行）。作業ツリーは `/workspace/g7/horus`（branch `g7-part2-proto`、ローカル commit `51d02e5`、push していない）。証拠は `/workspace/horus-ops/spec-49-evidence/`。
- **スロット**: Backend と Frontend の両方を触る。CI は触らない。
- **API**: URL・メソッド・ステータス・JSON を変えない。Backend の変更は OpenAPI の説明（`@Schema` / `@ApiResponse`）だけで、シリアライズには効かない。

## 概要

#176 で、Frontend の型は `Backend/openapi.json` から生成する `Frontend/types/api.generated.ts` を元にできるようになった。生成型に置き換えたのは `conflict.ts`、`simulation.ts`、`controlAircraft.ts` の 3 つで、残りの手書き DTO は次の PR に回した。

この spec は次を行う。

1. 残っている手書きの API DTO（シナリオ、ATIS、手順、位置、待機パターン、MSAW、フライトプラン状態）を、`components["schemas"][...]` から導く型に置き換える。
2. そのために、Backend の OpenAPI に足りない情報を最小限の注釈で足す。
   - 既存 DTO: 必須の項目に `@Schema(requiredMode = REQUIRED)`、常に出るが `null` になりうる項目に `@Schema(types = {..., "null"})`、値の種類が決まっている文字列に `allowableValues`。
   - `Map<String, Object>` で返している応答（ATIS、手順一覧、assign-procedure、フライトプラン状態）: OpenAPI 専用の record 5 つを `dto/` に置き、controller に `@ApiResponse` で結び付ける。実行時の戻り値は `Map` のまま。
3. #176 の指摘 3 件を閉じる。

## 背景・課題

### 現状（`origin/main` `be009f7`）

手書きの API DTO と、生成型とのずれ:

| ファイル | 手書きの型 | 生成スキーマ（`be009f7`） | ずれ |
|---|---|---|---|
| `types/scenario.ts` | `FlightPlanWaypointDto`、`FlightPlanDto`、`InitialPositionDto`、`ScenarioAtisSeed`、`ScenarioDepart`、`ScenarioAircraft`、`ScenarioJson` | `FlightPlanDto`、`SpawnWithFlightPlanDto`、`ScenarioLoadDto` など | `FlightPlanDto.departureAirport` / `arrivalAirport` / `route` と `SpawnWithFlightPlanDto.initialPosition` が任意 |
| `utility/api/atis.ts` | `AtisWindUpdate`、`AtisState`、`UpdateAtisRequest` | `WindDto`、`UpdateAtisRequestDto`。ATIS の応答は `additionalProperties` | ATIS 応答のスキーマが無い。`wind` / `qnhHpa` に `null` が無い |
| `utility/api/procedures.ts` | `ProcedureType`、`ProcedureSummary`、`ProcedureListResponse`、`AssignProcedureRequest`、`AssignProcedureResponse` | `AssignProcedureRequestDto`。応答は `additionalProperties` | 応答のスキーマが無い |
| `utility/api/location.ts` | `AircraftLocationDto`（入れ子の型を含む） | `AircraftLocationDto` ほか | 文字列などの項目が任意。`squawk` / `msawAlert` / `indicatedAirspeed` に `null` が無い |
| `utility/aircraft/holdingPattern.ts` | `HoldingPatternPointDto`、`HoldEntryProcedure`、`HoldingPatternDto` | `HoldingDto`、`PatternPointDto` | `fixName` / `turnDirection` / `pattern` が任意。`entryProcedure` がただの文字列 |
| `utility/aircraft/msawAlert.ts` | `MsawAlertType`、`MsawTrigger`、`MsawAlertDto` | `MsawAlertDto` | `type` / `trigger` が任意のただの文字列 |
| `utility/api/flightPlan.ts` | `FlightPlanRouteStatusPoint`、`FlightPlanStatus` | 応答は `additionalProperties` | スキーマが無い |

- 各型には、項目の網羅を `tsc` で確かめる分割（`AIRCRAFT_LOCATION_DTO_FIELD_PARTITION`、`HOLDING_PATTERN_DTO_FIELD_PARTITION`、`ATIS_STATE_FIELD_KEYS`）がある。導いた型でも `keyof` はそのまま使える。
- #176 の指摘:
  - `Backend/build.gradle` の `test` は `openapi.json` を入力に持たない。`openapi.json` だけを書き換えても `:test UP-TO-DATE` になり、`OpenApiSnapshotTest` が走らない（`/workspace/g7/base176` = `be009f7` で再現。`nit-gradle-before-snapshot-edit.log`）。
  - `backendRewrites.test.ts` は、転送の項目を消しても落ちない（転送先が `openapi.json` にあるかだけを見る）。
  - `Frontend/README.md:138` は「jsdom + node environments」、141 行目は「route handler tests は node 環境」。#176 で node 環境を使うのは `test-utils/eslint*.test.ts` の 3 本だけになった。

### 課題（Problem Statement）

- 手書き DTO は Backend とずれても機械が止めない。
- 生成型は、注釈が無いと「文字列は任意」「`null` は出ない」「列挙は文字列」になり、手書きの型より弱くなる。弱いまま置き換えると、`tsc` の検査が緩む。

## 方針

### 決定方針（Decision）

1. **置き換え**: 各手書き型を `components["schemas"][...]` の別名にする。列挙（`MsawAlertType`、`HoldEntryProcedure`）は、導いた型の項目から `["type"]` / `NonNullable<...["entryProcedure"]>` で取り出す。
2. **使われなくなった別名は消す**: 中身の参照だけで使われていた別名（`FlightPlanDto`、`ScenarioAtisSeed`、`ScenarioDepart`、`FlightPlanWaypointDto`、`HoldingPatternPointDto`、`MsawTrigger`、`ProcedureType`、`FlightPlanRouteStatusPoint`、`AircraftMotionVector` の export、`location.ts` の `HoldingPatternDto` の再 export）は、knip が「使われていない export」として報告するので消すか export を外す。
3. **`wind: null`**: openapi-typescript 7.13.0 は、`$ref` の隣にある `type: [..., "null"]` を落とす。`UpdateAtisRequest` は `Omit<UpdateAtisRequestDto, "wind"> & { wind?: AtisWindUpdate | null }` にする（#176 の `ControlAircraftDto` と同じ形）。
4. **必須の表し方**: `@Schema(requiredMode = REQUIRED)` を使う。`@NotNull` でも springdoc は required を出すが、要求 DTO では検証の意味が変わるため使わない。
5. **Map の応答**: 実行時の `Map` を record に変えない。OpenAPI 専用の record（`AtisStateDto`、`ProcedureSummaryDto`、`ProcedureListResponseDto`、`AssignProcedureResponseDto`、`FlightPlanStatusDto` と入れ子の `RoutePointDto`）を置き、`@ApiResponse` で応答のスキーマにする。
6. **#176 の指摘**:
   - `tasks.named('test')` に `inputs.file('openapi.json')` を足す。
   - `backendRewrites.test.ts` に「declares the full set of forwarded browser paths」を足す（転送 32 件、異なる source 31 件。`conflict/filtered` が 2 件あるため）。
   - `Frontend/README.md:138` を「jsdom environment」にし、141 行目の説明も今の構成に合わせる。

### 型ごとの対応（試作）

| 手書き | 置き換え後 |
|---|---|
| `InitialPositionDto` | `components["schemas"]["InitialPositionDto"]` |
| `ScenarioAircraft` | `components["schemas"]["SpawnWithFlightPlanDto"]` |
| `ScenarioJson` | `components["schemas"]["ScenarioLoadDto"]` |
| `AtisWindUpdate` | `components["schemas"]["WindDto"]` |
| `AtisState` | `components["schemas"]["AtisStateDto"]`（新規） |
| `UpdateAtisRequest` | `UpdateAtisRequestDto` + `wind` の `null` |
| `ProcedureSummary` | `components["schemas"]["ProcedureSummaryDto"]`（新規） |
| `ProcedureListResponse` | `components["schemas"]["ProcedureListResponseDto"]`（新規） |
| `AssignProcedureRequest` / `AssignProcedureResponse` | `AssignProcedureRequestDto` / `AssignProcedureResponseDto`（新規） |
| `AircraftLocationDto` | `components["schemas"]["AircraftLocationDto"]` |
| `HoldingPatternDto` | `components["schemas"]["HoldingDto"]` |
| `MsawAlertDto` | `components["schemas"]["MsawAlertDto"]` |
| `FlightPlanStatus` | `components["schemas"]["FlightPlanStatusDto"]`（新規） |

### 検討した他案（Alternatives Considered）

- **Map の応答を record の戻り値に変える**: JSON のキーの順序や `null` の出方が変わるおそれがある。「API の挙動を変えない」に反するので採らない。
- **OpenAPI 専用 record を置かず、Frontend で手書きのまま残す**: ATIS、手順、フライトプラン状態が対象から外れる。
- **`@NotNull` で required にする**: 応答 DTO では効かないが、要求 DTO（`FlightPlanDto`、`SpawnWithFlightPlanDto`）では検証の意味が変わる。
- **シナリオ型を生成型のまま（`initialPosition` 任意）にする**: 画面は `initialPosition` を必ず持つ前提で書かれていて、`tsc` の検査が緩む。`@Schema(requiredMode = REQUIRED)` で必須にする。

### トレードオフ（Trade-offs）

- OpenAPI 専用 record は実行時に使われない。`Map` を組み立てるコードを変えても、record は自動では変わらない。`OpenApiSnapshotTest` は record と `openapi.json` の一致だけを見る。
- `FlightPlanDto.departureAirport` / `arrivalAirport` / `route` を必須にした。Backend は無くても受け付ける（空港は既定値）。シナリオ編集画面は必ず入れるので、画面側の前提に合わせた。Backend の検証は変わらない。
- 生成型は `holding` や `atcClearance` の `null` を持たない（キーが無い場合として表す）。読む側は `== null` で見ているので影響しない。

## 完了条件（Success Criteria）

- [ ] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm run tailwind:check && npm test && npm run build` がすべて合格する（試作: すべて exit 0）。
- [ ] `npm run test:mutation:changed -- --base origin/main` が合格する（試作: 変異体 0 件で合格。変更は型だけ）。
- [ ] Jest は 641 → **642**（81 suites のまま）。増えたのは `backendRewrites.test.ts` の 1 件。
- [ ] Backend は 644 のまま（失敗 0、skip 1）。`spotlessCheck` 合格。
- [ ] `node --test scripts/*.test.mjs` が 23 件合格、`node scripts/check-doc-facts.mjs` が ok。
- [ ] `HORUS_BACKEND_PORT=8280 HORUS_FRONTEND_PORT=3437 node .cursor/skills/verify-horus/verify.mjs run` が 22/22（試作: 22/22、2026-12-20 01:30–01:31 JST）。
- [ ] 代表的な応答の JSON が `be009f7` と同じ（試作: 位置一覧（待機中の機体を含む）、フライトプラン状態、assign-procedure、ATIS 更新が、キーの順序を除いて一致。`baseline-json/` と `after-json/`）。
- [ ] 手書きの API DTO の `interface` / `type` 定義が残っていない（`HoldAtFixParams` など、画面内の引数の型は除く）。
- [ ] 新しい例外・allow-list は 0。

### 変異テスト表（反証、R1）

| # | 振る舞い | 戻し方（試作で実際に行った） | 落ちるもの | 実測 |
|---|---|---|---|---|
| 1 | `openapi.json` だけを変えても `OpenApiSnapshotTest` が走る | `be009f7` で `title` を 1 文字変えて `./gradlew test` | なし（`:test UP-TO-DATE`） | 指摘のとおり再現 |
| 2 | 同上（試作） | 試作で同じ変更 | `OpenApiSnapshotTest` | 落ちる |
| 3 | 転送の項目を消すと落ちる | `backendRewrites.mjs` の `["/api/atis"]` を消す | 「declares the full set of forwarded browser paths」 | 落ちる |
| 4 | 生成型が `openapi.json` と一致する | — | `npm run api:check` | 未実施（#176 で確認済み） |
| 5 | 網羅の分割が導いた型でも効く | 分割から 1 項目消す | `tsc` | 未実施 |

---

## 影響範囲

### 変更ファイル（27。spec を含めると 28）

| 区分 | 件数 | 内容 |
|---|---|---|
| 追加 | 5 | Backend `dto/AtisStateDto.java`、`ProcedureSummaryDto.java`、`ProcedureListResponseDto.java`、`AssignProcedureResponseDto.java`、`FlightPlanStatusDto.java` |
| 変更（Backend） | 9 | `build.gradle`、`openapi.json`、`AtisController.java`、`FlightPlanController.java`、`ProcedureController.java`、`AircraftLocationDto.java`、`FlightPlanDto.java`、`SpawnWithFlightPlanDto.java`、`UpdateAtisRequestDto.java` |
| 変更（Frontend） | 13 | `README.md`、`types/api.generated.ts`、`types/scenario.ts`、`utility/api/atis.ts`、`procedures.ts`、`location.ts`、`flightPlan.ts`、`backendRewrites.test.ts`、`utility/aircraft/holdingPattern.ts`、`msawAlert.ts`、`aircraftClass.ts`（export を外す）、`aircraftClass.test.ts`、`components/instructionMemo.test.tsx`（fixture に必須項目を足す） |

### 触れないもの

- 応答の JSON を組み立てるコード（`AtisService.toApiMap`、`ProcedureController.toSummary`、`FlightPlanController.getFlightPlan` など）。
- `HoldAtFixParams`、`HoldLegRequest`、`HoldTurnDirection`（画面内の引数の型。送る本文は `Record<string, string | number>` で組み立てる）。
- 名前の無い応答の型（`app/flight-plan-setup/page.tsx` の airports、`routeRenderer.ts` の `RunwayMapGeometry`、`atsRoutesLoader.ts` の route/all、`ats.ts` の route/suggest、エラー本文）。PdM 判断 2。

---

## 範囲外（Out of scope）

- `GET /api/procedures/{id}` の詳細（`legs` を含む）。Frontend は呼んでいない。
- ATIS の 409 応答（ATIS の状態 + `message`）のスキーマ。
- Backend の Map 応答を record にすること。

## 実装計画

1. Backend: 既存 DTO の `@Schema`、OpenAPI 専用 record 5 つ、controller の `@ApiResponse`。`UPDATE_OPENAPI=1 ./gradlew test` で `openapi.json` を更新。
2. Backend: `build.gradle` の `inputs.file('openapi.json')`。
3. Frontend: `npm run api:generate`、各ファイルの型の置き換え、使われなくなった別名の削除、fixture 2 か所の修正。
4. Frontend: `backendRewrites.test.ts` の件数の歯止め、`README.md` の 138 行目と 141 行目。
5. ゲート、`verify.mjs run`、応答 JSON の比較を取り、PR 本文に貼る。

## 検証

| コマンド | 試作の結果（2026-12-20 JST） |
|---|---|
| `npm run api:check` / `typecheck` / `lint` / `format:check` / `knip` / `tailwind:check` | すべて exit 0 |
| `npm test`（Frontend） | 81 suites / 642 tests |
| `npm run build` | exit 0 |
| `npm run test:mutation:changed -- --base origin/main` | 合格（変異体 0 件） |
| `Backend ./gradlew spotlessCheck` / `cleanTest test` | 合格 / 644 tests、失敗 0、skip 1 |
| `node --test scripts/*.test.mjs` / `check-doc-facts` | 23 件合格 / ok（16 files） |
| `verify.mjs run`（8280 / 3437） | 22/22 |

ポートは 8280 / 3437 だけを使った。

## 未解決事項（Unresolved Questions）

- 名前の無い応答の型も生成型にするか（PdM 判断 2）。
- OpenAPI 専用 record と `Map` のずれを検出する仕組みを足すか（今は無い）。

## PdM 判断（提案。各案と推奨）

| # | 判断 | 案 | 推奨と理由 |
|---|---|---|---|
| 1 | Map で返す応答（ATIS、手順一覧、assign-procedure、フライトプラン状態）のスキーマの作り方 | (a) OpenAPI 専用 record + `@ApiResponse`（試作。実行時は Map のまま）。(b) 戻り値を record に変える。(c) これらの応答は手書きのまま残す | **(a)**。JSON を変えずに生成型を作れる。(b) はキーの順序や `null` が変わるおそれ。(c) は目的の一部が残る |
| 2 | 名前の無い応答の型（airports、runways、route/all、route/suggest） | (a) 今回は触らない（試作）。(b) 同じ方法で OpenAPI 専用 record を足して置き換える | **(a)**。名前付きの DTO ではない。route/all は入れ子が大きく、1 PR を小さく保つ |
| 3 | 必須の表し方 | (a) `@Schema(requiredMode = REQUIRED)`（試作）。(b) `@NotNull` | **(a)**。OpenAPI の説明だけで、検証の意味を変えない |
| 4 | シナリオの `FlightPlanDto` の空港・route と `initialPosition` | (a) 必須にする（試作。手書きと同じ）。(b) 生成型のまま任意 | **(a)**。画面は必ず入れる前提。(b) は `tsc` の検査が緩む |
| 5 | `UpdateAtisRequest.wind` の `null` | (a) `Omit` と交差型で `null` を足す（試作）。(b) `wind` を包むスキーマを Backend に足す | **(a)**。#176 の `ControlAircraftDto` と同じ形で、Backend を増やさない |
| 6 | `backendRewrites.test.ts` の歯止め | (a) 件数（32 件、異なる source 31 件）を確かめる（試作）。(b) source の一覧を書き写して比べる | **(a)**。消すと落ちる。足すときは数字を 1 つ変えるだけ。(b) は一覧の二重管理 |
| 7 | `Frontend/README.md` 141 行目 | (a) 138 行目と一緒に直す（試作）。(b) 138 行目だけ直す | **(a)**。141 行目も同じ理由で古い |

## 関連ドキュメント

- [20261220-api-contract-types](../20261220-api-contract-types/spec.md)
- [Frontend README](../../Frontend/README.md)
- [Backend README](../../Backend/README.md)

## PdM 決定事項（2026-12-20 01:35 JST）
- D1(a): Map 応答 4 件（ATIS・手順一覧・assign-procedure・フライトプラン状態）は OpenAPI 専用 record 5 つ + `@ApiResponse` で記述し、実行時は Map のままにする。
- D2(a): 名前の無いインライン応答（airports / runways / route/all / route/suggest）は今回の対象外とする。
- D3(a): 必須は `@Schema(requiredMode = REQUIRED)` で表し、`@NotNull` は使わない。
- D4(a): シナリオの `FlightPlanDto` の空港・route と `SpawnWithFlightPlanDto.initialPosition` は必須にする。
- D5(a): `UpdateAtisRequest.wind` の `null` は `Omit` + 交差型で足す（#176 の `ControlAircraftDto` と同じパターン）。
- D6(a): `backendRewrites.test.ts` は件数（32 件 / 異なる source 31 件）で歯止めを入れる。
- D7(a): `Frontend/README.md` の 138 行目と 141 行目を一緒に直す。
