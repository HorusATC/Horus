# Frontend に knip を導入し、未使用のファイル・export・型・依存を 0 にして CI と husky で固定する（整理週 G2）

## メタデータ

- **Status**: Draft
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md` の G2、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（lint で規約を機械検査する流れ）、並行するスロット 2 [spec/20261213-backend-dead-code/spec.md](../20261213-backend-dead-code/spec.md)
- **リポジトリ配置**: `spec/20261213-frontend-knip/spec.md`
- **前提 main**: `6b6fa335d0f40b00567c2e51f890897bc2b539c9`（#169 マージ後）。行番号・件数はこの commit のもの。計測は監査チェックアウト `/workspace/horus-cleanup-audit` と、その外の試作コピー `/workspace/knipfull` で行った。
- **スロット**: 1（Frontend）。触るのは `Frontend/**`（**`Frontend/pnpm-lock.yaml` を除く**。これはスロット 2 が削除する）、`.github/workflows/ci.yml` の frontend ジョブ、`.husky/pre-push`、この spec のフォルダ。`spec/spec.md` とルート `README.md` は触らない（スロット 2 が持つ）。
- **API**: 変えない。画面の挙動も変えない。

## 概要

Frontend には、どこからも import されないファイル、他のファイルから使われない export と型、コードから使われない依存が残っている。エージェントは export された名前を「他から使われる公開 API」と読むので、使われていない export は誤解のもとになる。

knip を導入し、指摘を **0 件**にする。解消は削除か、そのファイルの中でだけ使う名前の `export` を外すことで行う。knip の ignore 設定は足さない。そのうえで `npm run knip` を CI の Frontend ジョブと pre-push に入れ、0 件でなければ落ちるようにする。

## 背景・課題

### 現状（main `6b6fa33`、`knip@5.88.1` で確認）

監査ログ `fe-knip.log` の件数は**ファイル単位**の行数で、記号の数ではない。記号単位（`--reporter symbols`）で数え直すと次のとおり。

| 種別 | 監査ログの表示 | 記号数 |
|---|---|---|
| Unused files | 1 | 1（`utility/api/flightPlanSetup.ts`、133 行） |
| Unused dependencies | 1 | 1（`caniuse-lite`） |
| Unused devDependencies | 1 行 | 2（`@stryker-mutator/core`、`@stryker-mutator/jest-runner`） |
| Unlisted dependencies | 9 行 | 4 パッケージ（`@typescript-eslint/eslint-plugin`、`@typescript-eslint/parser`、`postcss-load-config`、`@jest/globals`） |
| Unused exports | 20 行 | 37 |
| Unused exported types | 32 行 | 53 |
| Duplicate exports | 2 | 2（`types/rjttProcedureIds.ts` の別名、`CoordinateManager` の named + default） |

- **Stryker の 2 件**: knip の Stryker プラグインは `stryker.config.json` などの設定ファイルがあるときだけ有効になる。main にはそのファイルが無く、Stryker は `scripts/mutation-changed.mjs:167, 198` が生成する `changed-all.conf.json` を `npx stryker run <path>` に渡して動く。したがって 2 件は誤検出ではなく、knip が設定を見つけられないことによるもの。
- **Unlisted の 4 パッケージ**: 設定ファイルやテストが直接 import / 指定しているが、`package.json` に無く、推移的に入っているだけ。
- **Node**: CI は Node 20（`.github/workflows/ci.yml:124`）。knip 6 系は Node `^20.19 || >=22.12` を要求するので、Node `>=18.18` で動く **knip 5.88.1** を固定する。
- テスト: **75 suites / 617 tests**。

### 課題（Problem Statement）

- 死コードの検出が CI に無く、未使用の export が増えても誰も気づかない。
- 「20」「32」を記号数と取り違えると、直し漏れが出る。

## 方針

### 決定方針（Decision）

試作コピー `/workspace/knipfull/Frontend` で、下の手順により `npx knip` が 0 件（exit 0）になり、`typecheck`、`lint`、`format:check` が合格し、Jest が 75 suites / 617 tests のまま合格することを確認した。

1. **導入**: `knip` を devDependency に `5.88.1` で固定して入れる。`Frontend/knip.json` は次の最小の内容にする。`ignore`、`ignoreDependencies`、`ignoreExportsUsedInFile` などは書かない。

   ```json
   { "$schema": "https://unpkg.com/knip@5/schema.json" }
   ```

   `package.json` に `"knip": "knip"` を足す。

2. **フレームワークの入口**: knip のプラグインが、Next.js の `app/**/{page,layout,route,...}`、`next.config.mjs`、`jest.config.js`、`postcss.config.mjs`、`tailwind.config.ts`、`tsconfig.json`、`.eslintrc.json`、テストファイルを入口として自動で扱う。**設定で入口を足す必要は無く、足さない。** 下の `stryker.config.json` も、Stryker プラグインが入口として扱う設定ファイルであり、ignore ではない。

3. **Stryker**: `Frontend/stryker.config.json` を `{ "testRunner": "jest" }` で新設する。knip の Stryker プラグインが有効になり、`testRunner: "jest"` から `@stryker-mutator/jest-runner` と core が使用中と判定される。`mutation-changed.mjs` は設定ファイルのパスを明示して渡すので、この新設で変異テストの動きは変わらない。

4. **Unlisted**: 4 パッケージを devDependencies に、今 lock で解決されている版で宣言する: `@typescript-eslint/eslint-plugin` `8.10.0`、`@typescript-eslint/parser` `8.10.0`、`postcss-load-config` `4.0.2`、`@jest/globals` `29.7.0`。**typescript-eslint を 8.75.0 に上げると `next lint` が `parserOptions.tsconfigRootDir must be an absolute path` で失敗した**ので、上げない。

5. **依存の削除**: `caniuse-lite` を `dependencies` から外す（`package-lock.json` も更新）。推移的な依存としては残ってよい。

6. **ファイルの削除**:
   - `utility/api/flightPlanSetup.ts`（133 行、import するファイルなし）。
   - `components/flight-plan-setup/AssignFlightPlansBar.tsx`（33 行）。barrel `components/flight-plan-setup/index.ts:18` から再 export されているだけで、再 export を消すとファイル自体が未使用になる。

7. **未使用の宣言の削除**（そのファイルの中でも使われていない。`export` を外すだけだと `noUnusedLocals` / `@typescript-eslint/no-unused-vars` で落ちる）:
   - `utility/api/conflict.ts`: `fetchConflictCritical`、`fetchConflictViolations`
   - `types/rjttProcedureIds.ts`: `Slice3CatalogProcedureId`
   - `utility/input/numericFieldRules.ts`: `NumericFieldRuleName`
   - `utility/api/location.ts`: import している `HoldingPatternPointDto`、再 export の `HoldingPatternPointDto` と `FetchResult`
   - `components/flight-plan-setup/index.ts`: 再 export の `OdGroupSection`、`AtsRouteSearch`、`AssignFlightPlansBar`、`RoutePreviewPickTarget`
   - `components/flight-plan-setup/routePreviewTypes.ts`: `RoutePreviewPickTarget` の import と再 export（`index.ts` は `RoutePreviewPickPayload` だけを再 export する）

8. **`export` を外す**（そのファイルの中でだけ使われている）:

| ファイル | 名前 |
|---|---|
| `components/NumericTextInput.tsx` | `NumericTextInputMessages`, `NumericTextInputProps` |
| `components/atisPanel.tsx` | `AtisDraft` |
| `components/sectorSelector.tsx` | `sectorCenterCoordinates` |
| `components/selectedAircraftConflictsPanel.tsx` | `SELECTED_AIRCRAFT_CONFLICTS_LIST_MAX_HEIGHT_CLASS` |
| `context/centerCoordinateContext.tsx` | `CenterCoordinateContext`, `CenterCoordinateContextType` |
| `context/dataBlockDisplaySettingContext.tsx` | `DataBlockDisplaySettingContext`, `DataBlockDisplaySettingContextType` |
| `context/displayRangeContext.tsx` | `DisplayRangeContext`, `DisplayRangeContextType` |
| `context/rangeRingsSettingContext.tsx` | `RangeRingsSettingContext`, `RangeRingsSettingContextType` |
| `context/routeInfoDisplaySettingContext.tsx` | `RouteInfoDisplaySettingContextType` |
| `context/selectFixModeContext.tsx` | `SelectFixModeContext`, `isSelectFixMode`, `SelectedFixGeo`, `SelectFixModeContextType` |
| `context/selectedAircraftContext.tsx` | `SelectedAircraftContext`, `ApplyInstructedVectorHandler`, `SelectedAircraftGeo`, `SelectedAircraftContextType` |
| `context/velocityVectorLookaheadContext.tsx` | `VelocityVectorLookaheadContext`, `VelocityVectorLookaheadContextType` |
| `types/rjttProcedureIds.ts` | `RJTT_SLICE1_PROCEDURE_IDS`（`:34` と `:154` でファイル内から使われる）, `CatalogProcedureId` |
| `types/scenario.ts` | `FlightPlanWaypointDto` |
| `utility/AtsRouteManager/findNearestFix.ts` | `GeoCoordinate` |
| `utility/aircraft/aircraftClass.ts` | `POLLED_AIRCRAFT_SERVER_FIELD_KEYS`, `AtcClearanceVector`, `AircraftDataKey`, `AircraftFieldKind` |
| `utility/aircraft/atcClearanceMemoLine.ts` | `InstructedVectorLike`, `FormatAtcClearanceMemoLineOptions` |
| `utility/aircraft/holdingPattern.ts` | `HoldingPatternDtoFieldKind` |
| `utility/aircraft/labelPlacement.ts` | `DEFAULT_DATA_BLOCK_LINE_COUNT`, `labelAnchor`, `symbolHitRect`, `rectsOverlap`, `LabelDirection`, `LabelOffset`, `CanvasBounds`, `ComputeLabelPlacementsOptions`, `Rect` |
| `utility/aircraft/trackHistoryDisplaySamples.ts` | `TRACK_HISTORY_DRAW_MAX_STALE_MS` |
| `utility/api/atis.ts` | `ATIS_STATE_FIELD_KEYS`, `ParseStrictIntResult`, `UpdateAtisResult` |
| `utility/api/location.ts` | `AIRCRAFT_LOCATION_DTO_FIELD_PARTITION`, `AIRCRAFT_IDENTITY_DTO_SOURCE`, `POLLED_AIRCRAFT_DTO_SOURCE`, `AircraftLocationDtoFieldKind` |
| `utility/api/locationPollGate.ts` | `LocationPollGate` |
| `utility/api/locationPollStatus.ts` | `LocationPollOutcome` |
| `utility/api/procedures.ts` | `ProcedureListResponse`, `AssignProcedureRequest`, `AssignProcedureResponse` |
| `utility/conflict/pairId.ts` | `ConflictPairLineAlert` |
| `utility/coordinateManager/CoordinateManager.ts` | named export の `CoordinateManager`（`export default class CoordinateManager` にまとめる） |
| `utility/display/atcAltitudeStep.ts` | `AtcStepAltitudeFt` |
| `utility/display/instructionIntegerInput.ts` | `ParsedInstructionFields` |
| `utility/display/parseWholeNumberString.ts` | `ParseWholeNumberResult` |
| `utility/flightPlanSetup/initialPositionForm.ts` | `InitialPositionFormStrings` |
| `utility/flightPlanSetup/routePreviewGeometry.ts` | `MARKER_HIT_PX`, `geoDistanceKm` |
| `utility/input/numericFieldRules.ts` | （`NumericFieldRuleName` は削除、上記 7） |
| `utility/measure/rangeBearing.ts` | `EARTH_RADIUS_KM`, `NM_TO_KM`, `EARTH_RADIUS_NM`, `APPROACH_CORRIDOR_EXTENSION_NM`, `APPROACH_CORRIDOR_HALF_WIDTH_NM`, `MIN_GROUND_SPEED_KT_FOR_TIME`, `MAX_TIME_SECONDS_FOR_DISPLAY`, `normalizeBearingDeg`, `formatDistanceNm`, `LatLon`, `HorizontalVelocity`, `ApproachCorridorProjection`, `ThresholdDistanceResult` |
| `utility/scenario/sampleScenarios.ts` | `SampleScenario` |

9. **コンパイル時の網羅チェック用の定数**: `ATIS_STATE_FIELD_KEYS`、`AIRCRAFT_IDENTITY_DTO_SOURCE`、`AIRCRAFT_LOCATION_DTO_FIELD_PARTITION`、`POLLED_AIRCRAFT_DTO_SOURCE` は、`satisfies` でキーの網羅を型検査するためだけにあり、値としては読まれない。`export` を外すと ESLint が「assigned a value but only used as a type」/ 未使用として報告する。宣言の直後に `void NAME;` を 1 行置き、値を読む形にする。網羅チェックは残り、ignore コメントも要らない。

10. **重複 export**:
    - `RJTT_SLICE1_PROCEDURE_IDS` は `RJTT_CATALOG_PROCEDURE_IDS`（`:34`）の別名。前者の `export` を外すと重複が消える。テストは `RJTT_CATALOG_PROCEDURE_IDS` を import しているので、テストは変えない。
    - `CoordinateManager` は named と default の両方で export されている。default に揃え、named import している 4 ファイル（`utility/AtsRouteManager/routeRenderer.ts`、`utility/api/location.ts`、`utility/flightPlanSetup/routePreviewGeometry.ts`、`utility/coordinateManager/CoordinateManager.test.ts`）を `import CoordinateManager from ...` に変える。

11. **CI**: `.github/workflows/ci.yml` の `frontend` ジョブ（`:110` から）で、`- name: Lint` / `run: npm run lint`（`:141–142`）の直後、`- name: Check Tailwind content coverage`（`:144`）の前に、次の 2 行を足す。他のジョブと paths-filter は変えない。

    ```yaml
          - name: Knip (unused files, exports, dependencies)
            run: npm run knip
    ```

    ステップ名は英語でも日本語でもよい。

12. **husky**: pre-push は `Frontend/` ではなくリポジトリルートの `.husky/pre-push` にある。`:31` の `(cd Frontend && npm run typecheck && npm run format:check)` を `(cd Frontend && npm run typecheck && npm run format:check && npm run knip)` にし、`:29` のメッセージを合わせる。**この spec で許される `Frontend/**` の外の変更は、この `.husky/pre-push` と `ci.yml` の frontend ジョブだけ。**

13. **コメント**: 新しく足すコメントは、コードから読めない「なぜ」を 1 行で書く場合だけ。`eslint-disable` は足さない。

### 検討した他案（Alternatives Considered）

- knip の `ignoreDependencies` に Stryker と unlisted を書く: ignore を足さない方針に反する。
- knip 6 系: CI の Node 20 で動かない可能性がある。
- 使われていない export をすべて削除する: ファイル内で使うものは消せない。`export` を外す。

### トレードオフ（Trade-offs）

- `void NAME;` は実行時に何もしない 1 行を足す。型の網羅チェックを残すための最小の手段として採る。
- `.husky/**` は paths-filter のどのグループにも無い。knip を pre-push だけに入れる変更では frontend ジョブが PR で走らないが、この PR は `Frontend/**` と `.github/**` を変えるので走る。
- `Frontend/pnpm-lock.yaml` はスロット 2 が削除する。このスロットは触らないので、マージ順によって lock ファイルが一時的に残っても問題ない。

## 完了条件（Success Criteria）

- [ ] `cd Frontend && npm run knip` が 0 件で exit 0。
- [ ] `Frontend/knip.json` に `ignore*` のキーが無い。`rg -n 'ignore' Frontend/knip.json` が空。
- [ ] `utility/api/flightPlanSetup.ts` と `components/flight-plan-setup/AssignFlightPlansBar.tsx` が無い。`caniuse-lite` が `package.json` の直接の依存に無い。
- [ ] `npm run typecheck`、`npm run lint`、`npm run format:check`、`npm run tailwind:check`、`npm test`、`npm run build` が合格する。`eslint-disable` は増えない（`git diff origin/main -- Frontend | rg '^+.*eslint-disable'` が空）。
- [ ] `npm run test:mutation:changed -- --base origin/main` が、設定ファイルの新設で変わらずに動く。
- [ ] CI の frontend ジョブに `npm run knip` があり、`.husky/pre-push` の Frontend の行に `npm run knip` がある。
- [ ] `git diff origin/main -- Frontend/pnpm-lock.yaml spec/spec.md README.md Backend` が空。
- [ ] `Frontend/README.md` に `npm run knip` が書かれている。
- [ ] 追加したコメントは、理由コメント（あれば 1 行ずつ）のみ。PR 本文に列挙する。

### テスト件数

main 6b6fa33 の基準: **75 suites / 617 tests**。

| 変更 | suites | tests |
|---|---|---|
| ファイル・export の削除と `export` 外し | 0 | 0 |
| `CoordinateManager.test.ts` の import を default に変える（期待値は変えない） | 0 | 0 |
| テストの追加 | 0（knip 自体はテストではなく CI のステップ） | 0 |
| **期待** | **75** | **617** |

試作でも 75 / 617 のまま合格した。既存テストの期待値は変えない（「既存テストの変更: `CoordinateManager.test.ts` の import 形式のみ」）。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるもの |
|---|---|---|
| 1 | `utility/api/flightPlanSetup.ts` を戻す | `npm run knip`（Unused files） |
| 2 | `rangeBearing.ts` の `EARTH_RADIUS_KM` に `export` を戻す | `npm run knip`（Unused exports） |
| 3 | `SampleScenario` に `export` を戻す | `npm run knip`（Unused exported types） |
| 4 | `CoordinateManager` の named export を戻す | `npm run knip`（Duplicate exports） |
| 5 | `caniuse-lite` を `dependencies` に戻す | `npm run knip`（Unused dependencies） |
| 6 | `stryker.config.json` を消す | `npm run knip`（Unused devDependencies 2 件） |
| 7 | `@jest/globals` を devDependencies から外す | `npm run knip`（Unlisted dependencies） |
| 8 | `void ATIS_STATE_FIELD_KEYS;` を消す | `npm run lint` |
| 9 | CI の knip ステップを消す | レビュー（ci.yml の差分）。1〜7 のどれかを入れた状態で CI が落ちない |

## 影響範囲

- **新規**: `Frontend/knip.json`、`Frontend/stryker.config.json`、この spec のフォルダ。
- **削除**: `Frontend/utility/api/flightPlanSetup.ts`、`Frontend/components/flight-plan-setup/AssignFlightPlansBar.tsx`。
- **変更**（`Frontend/` 以下）: 「方針 7・8・10」の表のファイル、`package.json`、`package-lock.json`、`README.md`。
- **変更**（`Frontend/` の外）: `.github/workflows/ci.yml`（frontend ジョブの `:142` と `:144` の間だけ）、`.husky/pre-push`（`:29`、`:31`）。
- **README-TOUCH**:
  - `Frontend/README.md`: 「静的チェック」（`:451–457`）に `npm run knip    # 未使用のファイル・export・依存の検出（CI 用）` を足す。「PR 作成前のチェック」（`:478`）のコマンド列に `npm run knip` を足す。`:96` の pre-push の説明に knip を足す。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Frontend/pnpm-lock.yaml`（スロット 2 が削除する）
  - `Backend/**`、`Backend/README.md`
  - `spec/spec.md`、`README.md`（ルート）。どちらもスロット 2 だけが触る。
  - `.github/workflows/ci.yml` の frontend ジョブ以外、`.github/workflows/pr-body.yml`、`.github/scripts/**`
  - `.husky/pre-commit`、`scripts/**`、`AGENTS.md`、`.cursor/**`、`docs/**`
  - `spec/20261213-backend-dead-code/spec.md`（スロット 2）

## 範囲外（Out of scope）

- import の境界ルール（`utility → context`、G4）、距離計算と地球半径の統合（G4）。
- `resetButton` の配線または削除（G4）。
- `pnpm-lock.yaml` の削除（spec-42）。
- Backend の死コード（spec-42）。

## 実装計画

### Phase 1（1 PR）

1. `knip@5.88.1`、`knip.json`、script、`stryker.config.json`、unlisted の 4 パッケージ、`caniuse-lite` の削除。`npm run knip` で基準の指摘を記録する。
2. ファイルの削除、宣言の削除、`export` 外し、`void`、重複 export の解消。`npm run knip` を 0 にする。
3. `typecheck` / `lint` / `format:check` / `test` / `build`。
4. CI と husky。
5. `Frontend/README.md`、Status を Done に。

## 検証

1. `cd Frontend && npm ci && npm run knip && npm run typecheck && npm run lint && npm run format:check && npm test`。
2. 変異テスト表の 1〜7 を 1 つずつ試し、`npm run knip` が落ちることを確認して戻す。結果を PR 本文に書く。
3. `sh .husky/pre-push` を、Frontend の変更がある状態で実行し、knip が走ることを確認する。
4. `git diff origin/main --stat` を PR 本文に貼り、触れないファイルが無いことを示す。

## 未解決事項（Unresolved Questions）

- `void NAME;` の代わりに、網羅チェックを型だけの書き方（例: 型引数での参照）に変えるか。試作では `void` で lint と knip の両方が通った。
- Node を 20.19 以上に上げた後、knip 6 系へ上げるか。
- `spec/spec.md` への spec-43 の行は、スロット 2 が PdM の指示で一緒に書く。

## 関連ドキュメント

- 整理週計画（G2）
- [Frontend README](../../Frontend/README.md)
- 並行: [20261213-backend-dead-code](../20261213-backend-dead-code/spec.md)
- knip: <https://knip.dev/>
