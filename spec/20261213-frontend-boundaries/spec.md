# Frontend のレイヤー境界を ESLint で固定し、距離・方位の計算を 1 モジュールにまとめる（整理週 G4）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md` の G4、[spec/20261213-frontend-knip/spec.md](../20261213-frontend-knip/spec.md)（#170、G2）、[spec/20261213-backend-dedupe/spec.md](../20261213-backend-dedupe/spec.md)（#172、G3）、[spec/20261122-runway-distance-rbl/spec.md](../20261122-runway-distance-rbl/spec.md)（地球半径 6378.1 km、1 NM = 1.852 km、haversine の前提）、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（規約を lint で機械検査する流れ）
- **リポジトリ配置**: `spec/20261213-frontend-boundaries/spec.md`
- **前提 main**: `daaa262aa19b61f1d8387cd96b3eb6a15537a21d`（#170 マージ後）。行番号・件数はこの commit のもの。計測は `daaa262` の worktree `/workspace/horus-g4` と、その外の試作コピー `/workspace/g4-proto` で行った。その後 main は `0bedcaa`（#172）まで進んだが、`git diff daaa262 origin/main -- Frontend .github .husky` は空なので、この spec の事実は `0bedcaa` でも変わらない。
- **スロット**: Frontend。触るのは `Frontend/**`（`README.md`、`.eslintrc.json`、`package.json`、`package-lock.json` を含む）、この spec のフォルダ、`spec/spec.md` の変更履歴、および事実が変わる場合のルート `README.md`。`Backend/**`、`.github/**`、`.husky/**`、`AGENTS.md` は触らない。
- **API**: 変えない。画面の挙動も、RESET ボタンの削除（PAUSE ボタンの幅が広がる）以外は変えない。座標・距離・方位の値は、浮動小数点の丸めの範囲（下の許容差）でしか変わらないこと。
- **試作**: `/workspace/horus-ops/spec-45-prototype.patch`（`daaa262` に `git apply -p1` で当たる。47 ファイル）。この spec の数値はすべて、この試作で測った。実装はこの patch を下書きにして、レビューの指摘を直しながら作り直してよい。

## 概要

Frontend の import は、`utility` が `context` を 14 か所 import している（プロダクションコード 14、テスト 9）。型を `context/` に置いたため、下位のレイヤーが上位のレイヤーを参照している。この向きを規則で止めないと、エージェントも人も、次の import を同じ向きに足す。

距離・方位の計算は、`utility/measure/rangeBearing.ts`（単一の定義源と自称）のほかに、`CoordinateManager`（インライン 2 か所と、呼び出し元ゼロの `calculateDistance`）と `routePreviewGeometry` に書き直されている。地球半径は 2 か所、`1.852` は 3 か所、度→ラジアン変換は 9 か所にある。

この spec は次を行う。

1. ESLint の `no-restricted-imports` で、レイヤーの向きを `types → data → utility → context → components → app` の一方向に固定する。例外は 0。`daaa262` に対してこの規則を当てると 23 件落ち、変更後は 0 件になる。
2. 距離・方位・目的地・NM↔km・地球半径を `utility/measure/rangeBearing.ts` の 1 か所にまとめる。
3. `context/` にある 8 個の型を `types/` へ移す。
4. Backend に reset API が無いことを確かめ、`resetButton` を削除する。
5. `rangeBearing.ts:5` の古い Backend への言及を消す。
6. `eslint-disable` を 4 件（プロダクション 3、テスト 1）すべてコードの修正で消し、以後は書けないようにする（`noInlineConfig`）。

## 背景・課題

### 現状（main `daaa262`、コードで確認）

**1. import のグラフ**（`/workspace/g3/graph.py`。`@/` と相対パスを解決し、`jest.mock` の文字列も数える）

| 層 → 層 | プロダクション | テスト | 備考 |
|---|---|---|---|
| `utility → context` | **14** | **8** | 型だけ。`DisplayRange`、`Coordinate`、`DataBlockDisplaySetting`、`DisplaySettings`、`RangeRingsSetting`、`InstructedVector` |
| `utility → components` | 0 | **1** | `utility/api/locationAndPanel.repro.test.tsx` が `@/components/flightPlanDisplay` と `@/context/selectedAircraftContext` の Provider を使う結合テスト |
| `utility → data` | 5 | 0 | JSON の import（`sampleScenarios.ts`、`api/scenario.ts`）。向きは正しい |
| `utility → types` | 4 | 2 | |
| `components → context` | 31 | 23 | 向きは正しい |
| `components → app` | 0 | 0 | |
| `context → ` 他のレイヤー | 0 | 0 | `context/` は他のレイヤーを何も import しない |
| `types → ` 他のレイヤー | 0 | 0 | |
| `data → types` | 4 | 2 | |
| `app → components / context / utility / types` | 23 / 18 / 43 / 3 | 6 / 0 / 6 / 0 | |

- 規則を `daaa262` に当てると **23 件**（プロダクション 14 + テスト 9）、**12 ファイル**が落ちる: `utility/{api/controlAircraft.ts, api/location.ts, coordinateManager/CoordinateManager.ts, AtsRouteManager/FixNameSearch.ts, AtsRouteManager/routeRenderer.ts, aircraft/drawAircraft.ts}` と、テスト `utility/{api/controlAircraft.test.ts, api/location.controllerPoll.test.ts, api/location.fetchTimeout.test.ts, api/locationAndPanel.repro.test.tsx, AtsRouteManager/routeRenderer.test.ts, aircraft/drawRoute.repro.test.ts}`。
- `hooks/` というディレクトリは無い。`test-utils/` はテストの補助で、レイヤーには入れない（プロダクションからの import は 0）。
- `next lint` の対象は `app` / `components` / `utility` / `context` / `types` / `test-utils` で、**`data/` は含まれない**（`package.json` の `lint`）。`data/` に 4 つの TS ファイル（サンプル 2 つとそのテスト）があり、規則を効かせるには対象に入れる必要がある。`--dir data` を足しても指摘は 0 件。

**2. `context/` にある型**

`context/*.tsx` が export する型は 8 個。`knip` が #170 で参照されない型の `export` を外した後も、次は他のファイルから使われている。

| 型 | 定義 | 使うファイル（`context/` 以外） |
|---|---|---|
| `Coordinate` | `centerCoordinateContext.tsx:4` | `utility` 5 |
| `DisplayRange` | `displayRangeContext.tsx:4` | `utility` 5 + テスト 4 |
| `DataBlockDisplaySetting` | `dataBlockDisplaySettingContext.tsx:4` | `utility/aircraft/drawAircraft.ts`、`components/radarCanvas.tsx`、テスト 1 |
| `RangeRingsSetting` | `rangeRingsSettingContext.tsx:4` | `utility/AtsRouteManager/routeRenderer.ts`、テスト 1 |
| `DisplaySettings` | `routeInfoDisplaySettingContext.tsx:4` | `utility/AtsRouteManager/routeRenderer.ts`、`components/routeInfoDisplaySetting.tsx` |
| `RblEndpoint`、`RblLine` | `rblToolContext.tsx:4, 8` | `components/radarCanvas.tsx` |
| `InstructedVector` | `selectedAircraftContext.tsx:13` | `utility/api/controlAircraft.ts`、テスト 1 |

- 同じ形の型がもう 1 つある: `utility/globals/settings.ts:12` の非 export `interface DisplaySettings` は、`routeInfoDisplaySettingContext.tsx` の `DisplaySettings` と**フィールドも型も同じ**（6 個の boolean）。
- `Coordinate`（`{latitude, longitude}`）と、`rangeBearing.ts` の非 export `LatLon` も同じ形。

**3. 距離・方位・半径の実装**

| 場所 | 内容 |
|---|---|
| `utility/measure/rangeBearing.ts:3–6` | `EARTH_RADIUS_KM = 6378.1`、`NM_TO_KM = 1.852`（どちらも非 export）、`EARTH_RADIUS_NM`。`:5` に `/** Backend GlobalConstants.EARTH_RADIUS_NM = 6378.1 / 1.852 */` |
| `rangeBearing.ts:48, 52` | `toRadians`、`toDegrees`（非 export）。`:82` `haversineDistanceNm`、`:96` `initialBearingDeg`、`:108` `destinationPoint` |
| `utility/globals/constants.ts:2, 21` | `GLOBAL_CONSTANTS.EARTH_RADIUS_KM: 6378.1`（**2 つ目の地球半径**）。使うのは `CoordinateManager.ts`（3 か所）と `routePreviewGeometry.ts:171` だけ |
| `utility/rangeRings/rangeRingsUtils.ts:1` | `export const NM_TO_KM = 1.852`（**2 つ目**）。`routeRenderer.ts:14, 151` と 2 つのテストが使う |
| `utility/coordinateManager/CoordinateManager.ts:174` | `speed * 1.852` のリテラル（**3 つ目**） |
| `CoordinateManager.ts:23–49` | `calculateCanvasCoordinates` の中に、haversine（km）と初期方位（rad）がインラインで書かれている |
| `CoordinateManager.ts:80–118` | `calculateGeoCoordinates` の中に、目的地の式（km、rad）がインラインで書かれている |
| `CoordinateManager.ts:128–157` | `degToRad` と `calculateDistance`（haversine、km）。**呼び出し元は 0**（テストにも無い。`rg 'calculateDistance'` はこの定義だけ） |
| `utility/flightPlanSetup/routePreviewGeometry.ts:165–183` | `geoDistanceKm`（haversine、km）。`nearestCatalogFix`（`:193`）だけが使う |
| 度→ラジアン変換 | `rangeBearing.ts:48`、`CoordinateManager.ts:23, 80, 128, 177`、`routePreviewGeometry.ts:78, 172`、`components/flight-plan-setup/RoutePreviewMap.tsx:248, 320` の **9 か所**。式は `(deg*π)/180` と `deg*(π/180)` の 2 通りで、最後の桁が違いうる |

- `rangeBearing.ts:1` は自分を「Single source of truth for range/bearing」と書いているが、`CoordinateManager` はこれを使わない。
- `utility/measure/` 配下の既存静的テストが `rangeBearing.ts` のパスを固定しているので、この関数群は同じファイルに残す（移すとそのテストと許可リストを変えることになる）。

**4. `resetButton`**（`components/simulationControlButtons.tsx:104–114`）

- `id="resetButton"` の `<button>` に `onClick` が無く、押しても何も起きない。`git log -S resetButton` の最初は 2024-06-01 の `frontend/index.html`（`<input type="button" value="Reset" id="resetButton">`）で、配線されたことは一度も無い。
- **Backend に reset API は無い**。
  - `interfaces/api/SimulationService.java`（`/simulation`）のマッピングは `POST /start`、`POST /pause`、`GET /status`、`GET|PUT /speed` の 5 つ。
  - `@DeleteMapping` は Backend 全体で 0 件。`rg -i 'Mapping\(.*reset'` も 0 件。`git log -S'simulation/reset'` も空。
  - `Backend/UranosAPI.yml:506–562` と `Backend/README.md` の API 表に、reset に当たるものは無い。
  - 状態を空にする経路は `POST /api/scenario/load` だけ（`ScenarioController.java:136–138` が `isSimulationRunning = false`、`aircraftRepository.clear()`、`atisService.resetToDefaults()` を行い、`:160` でセッション記録を開始する）。シナリオ本文が必須で、「空にして止める」だけの操作ではない。
  - Frontend の BFF `app/api/simulation/[action]/route.ts:5` も `VALID_ACTIONS = ["start", "pause"]` だけ。`Frontend/README.md:338` は「START / PAUSE / RESET」と書いている。
- → 計画の PdM 決定（「reset API があれば配線、無ければ削除」）に従い、**削除**。

**5. `eslint-disable`**

main の `eslint-disable` 指令は **4 件**（依頼の「3 件」は、プロダクションの 3 件）。

| 場所 | 理由（コメント） | 実際に必要な依存 |
|---|---|---|
| `components/radarCanvas.tsx:223`（マウント時の effect、`[]`） | setup on mount only | `canvasRefs`、`onMouseDown`、`onLabelDoubleClick`（`onMouseMove`、`onMouseUp` は何も捕捉しないので指摘されない） |
| `radarCanvas.tsx:249`（`[atsRouteData]`） | run when atsRouteData is set | `updateCanvas`、`startUpdatingAircraftLocations` |
| `components/flight-plan-setup/useObservedSize.ts:32`（`[]`） | containerRef identity is stable | `containerRef` |
| `test-utils/eslintNoNumberInput.test.ts:16`（`/* eslint-disable @typescript-eslint/no-require-imports */` と `:20` の `enable`） | `require("eslint")` と `require("@typescript-eslint/parser")` | — |

- `eslintNoNumberInput.test.ts` の `:145, 173–211` にも文字列 `eslint-disable` があるが、`Linter.verify` に渡す fixture と assert で、指令ではない。
- `react-hooks/exhaustive-deps` は `next/core-web-vitals` で **warn**。`next lint` は warn では落ちない。現状の指摘は 0 件。
- **単純に依存を足すと壊れる**: `radarCanvas.tsx` の関数（`onMouseDown`、`updateCanvas` など）は毎回の render で作り直される。依存にそのまま入れると effect が毎 render 走る。試作で `[canvasRefs, onMouseDown]` にしただけで、`radarCanvas.locationPoll.test.tsx` の既存テストが落ちた（mount effect が `loadAtsRoutes` を毎回呼ぶ）。
- `radarCanvas.tsx` のこれらの関数が捕捉している再レンダーで変わりうる値は、`canvasRefs`（配列リテラルで毎回新しい）と `atsRouteData` と、context の setter（`setCallsign`、`setInstructedVector`、`setSelectedGeo`、`setSpeedAsIndicatedAirspeed`、`setSelectedFixName`、`setSelectedFixGeo`。いずれも Provider の `useState` の setter で安定）だけ。残りは `useRef` の `.current` を読む。

**6. `rangeBearing.ts:5` の古い言及**: `GlobalConstants` は #171 で Backend から削除された（現在の Backend の定数は `AtcSimulatorConstants`）。Frontend の `utility/globals/constants.ts` にも `GlobalConstants` という名前の `interface` があるが、これは Frontend 自身のもので、`:5` が指しているのは Backend のクラス。

### 基準（`daaa262`）

`knip` 0 件、`typecheck` 合格、`lint` 指摘 0 件、`format:check` 合格、Jest **75 suites / 617 tests**、`build` 合格。

### 課題（Problem Statement）

- 下位のレイヤーが上位を import できてしまい、実際に 14 + 9 か所ある。規則が無いので増えても止まらない。
- 同じ計算・定数が複数あり、片方の地球モデルや換算率だけを直すと、レーダー表示（`CoordinateManager`）と RBL・進入端距離（`rangeBearing`）がずれる。
- `eslint-disable` が「理由つきの例外」として残り、同じ書き方が増える。

## 方針

### 決定方針（Decision）

**1. レイヤーと向き**（現在のツリーから導いた。`hooks/` は無い）

```
types → data → utility → context → components → app
```

右のレイヤーは、左のレイヤーを import してよい。**左のレイヤーが右のレイヤーを import することを禁止**する。

| レイヤー | 禁止する import 先 |
|---|---|
| `types` | `data`、`utility`、`context`、`components`、`app` |
| `data` | `utility`、`context`、`components`、`app` |
| `utility` | `context`、`components`、`app` |
| `context` | `components`、`app` |
| `components` | `app` |
| `app` | （なし。最上位） |

- 実装は `.eslintrc.json` の `overrides`。各レイヤー 1 つの `overrides` で、`files: ["<layer>/**/*.{ts,tsx}"]`（テストを含む）に `no-restricted-imports` を `error` で置く。`patterns[0].group` に `**/<禁止先>/**` を並べる。`@/context/x` も `../../context/x` も、`import type` も `export … from` も同じ glob で止まる。メッセージは「`utility` は上位レイヤー（context / components / app）に依存しない。依存の向きは …。共有する型は `@/types/` に置く」。
- **例外も allow-list も足さない。** 現在の違反 23 件は、コードを直して 0 にする（下の 2 と 3）。
- `no-restricted-imports` の `regex` は ESLint 8.57 では使えない（試作で「additional properties」で設定が拒否された）。`group`（gitignore 形式）で書く。`**/app/**` は `next/app` のような末尾の無い名前には当たらない。
- 規則は `jest.mock("…")` の文字列、`require()`、動的 `import()` を見ない。`daaa262` では動的 `import()` は 0 件、`require()` はこの spec で消すテストの 2 件だけ、レイヤーを跨ぐ `jest.mock` は下位から上位向きのものが 0 件。
- `data/` を `lint` の対象に入れる（`--dir data`）。

**2. `context/` の型を `types/` へ移す**（表の 8 個、**全部**）

- 新規 7 ファイル（1 型 1 ファイル。`RblEndpoint` と `RblLine` は互いを参照するので 1 ファイル）: `types/coordinate.ts`、`types/displayRange.ts`、`types/dataBlockDisplaySetting.ts`、`types/rangeRingsSetting.ts`、`types/routeInfoDisplaySetting.ts`（`DisplaySettings`）、`types/rblTool.ts`、`types/instructedVector.ts`。既存の `types/scenario.ts`、`types/rjttProcedureIds.ts` と同じ「1 つの型を export するだけのファイル」。
- `context/*.tsx` は `import type { … } from "@/types/…"` で参照する。`context/` に export される型は 0 になる。Provider の値の型（`…ContextType`）は、その Context の中でしか使わないので、`context/` に残す（非 export）。
- 型を使う側（`utility` 12 ファイル。うち 1 つは移動するテスト。`components` 2 ファイル）の import を書き換える。再 export や別名は作らない（互換層なし）。
- `utility/globals/settings.ts:12` の同形の `DisplaySettings` は消し、`@/types/routeInfoDisplaySetting` を使う。
- `rangeBearing.ts` の `LatLon` は**そのままにする**（形は `Coordinate` と同じだが、`rangeBearing.ts` の公開関数の引数型として、緯度経度だけを取ることを示している。置き換えても得るものが無い）。

**3. 結合テストの移動**: `utility/api/locationAndPanel.repro.test.tsx` を `components/locationAndPanel.repro.test.tsx` へ `git mv` する（コンポーネントと Provider を描画するテストで、`utility` に置くとレイヤーの規則に反する）。内容は `@/` の別名で書かれているので、import の書き換えは `DisplayRange` の 1 行だけ。

**4. 距離・方位の統合**（置き場所は `utility/measure/rangeBearing.ts` のまま）

統合する（右が残るもの）:

| 統合前 | 統合後 |
|---|---|
| `EARTH_RADIUS_KM`（`rangeBearing.ts:3`）と `GLOBAL_CONSTANTS.EARTH_RADIUS_KM`（`constants.ts:2, 21`） | `rangeBearing.ts` の 1 つ（非 export）。`GLOBAL_CONSTANTS` から消す |
| `NM_TO_KM` ×2（`rangeBearing.ts:4`、`rangeRingsUtils.ts:1`）と `1.852` のリテラル（`CoordinateManager.ts:174`） | `rangeBearing.ts` の `export const NM_TO_KM`。`rangeRingsUtils.ts`、`routeRenderer.ts`（とそのテスト）、`CoordinateManager.ts` はこれを import する |
| 度→ラジアン 9 か所 | `rangeBearing.ts` の `export function toRadians`（式は現在の `(deg*π)/180`）。`toDegrees` は非 export のまま |
| haversine ×4（`rangeBearing.ts:82`、`routePreviewGeometry.ts:165`、`CoordinateManager.ts:23–38`、`:140–157`） | 非 export の `centralAngleRad(a, b)` を 1 つ書き、`haversineDistanceKm`（新規 export）と `haversineDistanceNm`（既存）がそれに半径を掛ける。`CoordinateManager.calculateDistance` と `degToRad`（呼び出し元 0）は削除 |
| 初期方位 ×2（`rangeBearing.ts:96`、`CoordinateManager.ts:41–49`） | `initialBearingRad`（新規 export。−π〜π）。`initialBearingDeg` は `normalizeBearingDeg(toDegrees(initialBearingRad(…)))` |
| 目的地 ×2（`rangeBearing.ts:108`、`CoordinateManager.ts:96–118`） | 非 export の `destinationByAngle(from, bearingRad, angularDistance)` を 1 つ書き、`destinationPointKm(from, bearingRad, distanceKm)`（新規 export）と `destinationPoint(from, bearingDeg, distanceNm)`（既存）がそれを呼ぶ |

- `CoordinateManager.calculateCanvasCoordinates` は `haversineDistanceKm` と `initialBearingRad` を、`calculateGeoCoordinates` は `destinationPointKm` を呼ぶだけにする。画面座標とラジアンのまま渡し、度との往復をしない。
- `routePreviewGeometry.nearestCatalogFix` は `haversineDistanceKm({latitude, longitude}, pos)` を呼ぶ。`geoDistanceKm` は消す。

**統合しない（似ているだけ）**

| 場所 | 残す理由 |
|---|---|
| `routePreviewGeometry.ts:9, 76–78` `KM_PER_DEG_LAT = 111` と `cos(lat)` の平面近似 | 目的は、プレビュー地図の表示範囲を見積もる粗い外接長方形。haversine にすると `range` の丸めが変わり、地図の初期ズームが変わる（挙動の変更）。`toRadians` だけ共通にする |
| `routePreviewGeometry.ts:131` `distanceToSegment`、`findNearestFix.ts:18` `Math.hypot`、`drawAircraft.ts:656` `Math.sqrt`、`CoordinateManager.ts:87` `distancePx` | 単位は画面ピクセルで、地球上の距離ではない（クリックの当たり判定、ラベル間隔） |
| `CoordinateManager.calculateFuturePositionOnCanvas`（`:164–`）の速度ベクトル | 地表の大圏ではなく、画面上の変位（`heading − 90` の回転、y 下向き）。換算率と度→ラジアンだけ共通の定数・関数を使う |
| `rangeRingsUtils.nmToCanvasRadiusPx` と `nmToKm` | NM→ピクセルの換算で、距離の計算ではない。`NM_TO_KM` の出所だけが変わる。`nmToKm` は `nmToCanvasRadiusPx` と自分のテストが使うので残す |
| `rangeBearing.ts` の `projectOntoApproachCorridor`、`horizontalCpaSeconds`、`relativeEastNorthNm` | すでに同じモジュールの関数を使っている。重複ではない |
| `drawAircraft.ts`、`routeRenderer.ts`、`RoutePreviewMap.tsx` の `ctx.arc(…, 2 * Math.PI)` | キャンバスの全円の定数で、度の換算ではない |
| Backend の `GeodeticUtils`、`PositionUtils` | 別言語。値（6378.1 km、1.852）が同じであることは、`runway-distance-rbl` の golden 値のテストが固定している |

**許容差**（統合前後の差。測定は下の「検証」）

- 画面座標: 1e-6 px 以下（測定 3.2e-10 px）。
- 緯度・経度: 1e-9° 以下（測定 7.1e-14° / 3.7e-13°）。
- km の距離: 相対 1e-12 以下（測定 1.6e-15）。
- 新しいテストの期待値の許容は `toBeCloseTo(…, 9)`（絶対 5e-10）。既存のテスト（`toBeCloseTo(…, 3 / 7)`）は変えない。
- 差が出るのは `toRadians` の式の違い（`deg*(π/180)` と `(deg*π)/180`）と、`NM → km` を経由しなくなることによる最後の桁だけ。

**5. `rangeBearing.ts:5` のコメント**: **削除**する。Backend のクラス名を Frontend のコードに書くと、今回のように Backend 側の変更で古くなる。値が Backend と同じことは、`runway-distance-rbl` の golden 値のテストが固定しているので、名前を指すコメントは要らない。

**6. `resetButton`**: `<button id="resetButton">` を削除する。

- `PAUSE` を囲む `<div className="flex space-x-2">` を無くし、`PAUSE` に `w-full` を付ける（START と同じ幅）。`bg-atc-danger` は他の 2 ファイル（`flightPlanControl.tsx`、`selectFixMode.tsx`）で使われているので、Tailwind の設定は変えない。
- `Frontend/README.md:338` の「START / PAUSE / RESET」から RESET を消し、Backend に reset API が無いことを 1 文で書く。
- Backend に `POST /simulation/reset` を作る案は、**この spec では採らない**（Backend に触れない。意味（機体・ATIS・セッション記録・一時停止の何を戻すか）が `scenario/load` と重なるので、別 spec で決める）。

**7. `eslint-disable` を 4 件とも、コードで消す**

- `useObservedSize.ts`: 依存を `[containerRef]` にする（呼び出し元の `RoutePreviewMap.tsx:96` は `useRef` の結果を渡すので、実行回数は変わらない）。
- `radarCanvas.tsx`（試作の diff は +36 −19）:
  - `canvasRefs` を 2 つの名前付き `useRef`（`primaryCanvasRef`、`secondaryCanvasRef`）と `useMemo(() => [primaryCanvasRef, secondaryCanvasRef], [])` にする（`useRef` の結果は安定なので、配列も 1 回だけ作られる）。
  - 関数をまとめた `latestRef = useRef({ onMouseDown, onMouseMove, onMouseUp, onLabelDoubleClick, updateCanvas, startUpdatingAircraftLocations })` を、関数の定義の後で作り、毎 render で `latestRef.current = { … }` に代入する。このファイルが既に `:139–163` で使っている「render 中に ref を同期する」書き方と同じ。
  - mount effect では、`addEventListener` に渡す関数を `(e) => latestRef.current.onMouseDown(e)` の形にした薄いラッパーにし、`[canvasRefs]` を依存にする。`atsRouteData` の effect は `latestRef.current.updateCanvas()` と `latestRef.current.startUpdatingAircraftLocations()` を呼び、`[atsRouteData]` のまま。
  - **挙動が変わらない理由**: 修正前は、リスナーが「初回 render の関数」、`atsRouteData` の effect が「`atsRouteData` が入った render の関数」を持っていた。これらの関数が捕捉する再レンダーで変わりうる値は、前節のとおり `canvasRefs`（安定になる）、`atsRouteData`（一度入ったら変わらない）、安定な setter だけで、他は `useRef` の `.current` 経由。最新の関数を呼んでも結果は同じ。
- `eslintNoNumberInput.test.ts`: `require` をやめる。`import * as tsParser from "@typescript-eslint/parser"` と `import { TSESLint } from "@typescript-eslint/utils"`（`new TSESLint.Linter()`、`TSESLint.Linter.LintMessage`）にする。手書きの `LinterLike` 型も消える。`@typescript-eslint/utils` は `package.json` の `devDependencies` に `^8.10.0` で足す（lock が既に 8.10.0 を解決しているので、`package-lock.json` の差分は 1 行）。
- **これ以上書けなくする**:
  - `.eslintrc.json` に `"react-hooks/exhaustive-deps": "error"` を足す（今は warn で、落ちない）。
  - `.eslintrc.json` に `"noInlineConfig": true` を足す。`eslint-disable` の指令は無視され（「has no effect」の警告が出る）、元の指摘は error のまま残る。試作で確かめた。fixture 文字列の `eslint-disable` は指令ではないので影響しない。
- 別案（`@types/eslint` を足す）は、`@typescript-eslint/parser` の型が `Linter.ParserModule` と合わず（TS2345）、`as unknown as` が要る。型の断言が 1 つ増えるだけなので採らない。

**8. 回帰の確認**（型で表せない部分だけ、テストにする）

- `test-utils/eslintLayerBoundaries.test.ts`（新規、3 テスト）: `.eslintrc.json` の `overrides` を読み、`TSESLint.LegacyESLint`（`useEslintrc: false`）で、`<layer>/fixture.ts` に 1 行の import を置いて lint する。
  1. 上位レイヤーへの import は、15 通りすべてで `no-restricted-imports` が 1 件出て、メッセージにレイヤー名が入る。
  2. 同じ・下位のレイヤーへの import は、15 通りすべてで 0 件。
  3. 相対パス（`../../context/x`）、`import type`、`export { x } from`、`export * from` も止まる。
- `components/radarCanvas.locationPoll.test.tsx`（既存に 1 テスト追加）: ポーリングで再 render された後も、`loadAtsRoutes` が 1 回しか呼ばれず、canvas の `addEventListener` の回数が増えない。
- `rangeBearing.test.ts`、`CoordinateManager.test.ts`、`routePreviewGeometry.test.ts` に、統合で変更した行を固定するテストを足す（変更行の変異テストが `utility/**` で Survived / NoCoverage を許さないため。試作の最初の実行で 5 件が生き残り、足して 0 件になった）。

**9. コメント**: 新しく足すコメントは、コードから読めない「なぜ」を 1 行で書く場合だけ。試作では、コメントを 1 行も足していない。

### 検討した他案（Alternatives Considered）

- **`eslint-plugin-import` の `no-restricted-paths`、`eslint-plugin-boundaries`、`dependency-cruiser`**: 新しい依存と設定が増える。今の規則は 6 レイヤーの一方向だけで、ESLint の組み込み規則で足りる。`typescript-eslint` を 8.10.0 に固定している事情（8.75.0 で `next lint` が壊れた）もあり、プラグインの組み合わせを増やさない。
- **`.eslintrc.json` を `.eslintrc.cjs` にして、レイヤーの配列から `overrides` を作る**: 設定が短くなる（試作の `.eslintrc.json` は +93 行）が、`eslintNoNumberInput.test.ts` が JSON を直接読んでおり、`AGENTS.md` も `.eslintrc.json` を名指ししている。ファイル形式の変更は、この spec の目的と別。
- **`utility` が使う型だけを `types/` に移す（6 型）**: `RblEndpoint`、`RblLine` が `context/` に残り、「`context/` は型を export しない」が言えなくなる。1 ファイル増えるだけなので全部移す。
- **`context` を `types` だけ import できる葉にする**: 現在の `context/` は何も import しない（移動後は `types` だけ）ので、締めても 0 件。ただし、`context` が `utility` の関数を使う将来の変更を、規則が止めることになる。**PdM 判断**（下）。
- **距離計算を新しい `utility/geo/` に移す**: `rangeBearing.ts` を使う 5 か所の import と、同ディレクトリの既存静的テストの許可リストが変わる。`rangeBearing.ts` はもう「定義源」と名乗っており、そこへ寄せる方が差分が小さい。
- **`resetButton` を `scenario/load` の再実行に配線する**: Frontend は直前に load したシナリオを保持していない。保持する状態が増え、RESET の意味（同じシナリオをやり直す）が Backend の API に無い概念になる。
- **`radarCanvas.tsx` の関数を `useCallback` で包み、依存を正確に書く**: 約 18 個の関数を依存順に並べ替える必要があり、差分が大きい（試作では途中で断念した）。`latestRef` の方が小さく、このファイルの既存の書き方に合う。
- **`@ts-expect-error` やインラインの許可で `react-hooks` を黙らせる**: 例外は足さない。

### トレードオフ（Trade-offs）

- gitignore 形式の glob は、パスに `context` などのセグメントを含む import に当たる。`daaa262` で偽陽性は 0。将来そういう名前のパッケージを入れる場合は、例外ではなく、名前を避ける（`import` の別名など）。
- `latestRef` は「最新の関数」を毎 render 差し替えるので、リスナー内で古い値を見る事故を避けられる一方、ref 経由の呼び出しが 1 段増える。毎フレーム呼ぶ `updateCanvas` のコストは、プロパティ参照 1 回。
- 変更行の変異テストで、`radarCanvas.tsx` のリスナーのラッパー（`components/**` は報告のみ）は Survived のまま残る（マウスイベントを送るテストが無い）。ゲートではないので許容し、未解決事項に書く。
- `noInlineConfig` は、将来どうしても必要になった理由つきの例外も受け付けない。これが狙い。外すには、設定を変える PR が要る。

## 完了条件（Success Criteria）

- [x] `.eslintrc.json` に 5 つのレイヤーの `no-restricted-imports`（`types` / `data` / `utility` / `context` / `components`）があり、`npm run lint` が **例外なし**で 0 件。
- [x] `daaa262` の `.eslintrc.json` を新しいものに差し替えると 23 件・12 ファイルが落ちる（PR 本文に、この実行の件数を貼る）。変更後は 0 件。
- [x] `utility` / `types` / `data` / `context` から、上位レイヤーへの import（テストを含む）が 0 件。`rg "@/(context|components|app)" Frontend/utility Frontend/types Frontend/data` が空。
- [x] `context/*.tsx` に `export interface` と `export type` が無い。
- [x] 地球半径のリテラル `6378`、`NM_TO_KM` / `1.852`、度→ラジアン、haversine 核が production では `rangeBearing.ts` の 1 か所だけであることを `utility/measure/earthRadius.static.test.ts` が固定する（`GLOBAL_CONSTANTS.EARTH_RADIUS_KM` は無い）。
- [x] `CoordinateManager.calculateDistance`、`degToRad`、`routePreviewGeometry.geoDistanceKm` が無い。
- [x] `resetButton` が無い。`rg -n 'resetButton|RESET' Frontend --glob '!node_modules'` が、`README` の「reset API は無い」の 1 文以外で空。
- [x] `rangeBearing.ts` に `GlobalConstants` が無い。
- [x] `rg -n 'eslint-disable' Frontend --glob '!node_modules'` の指令（行頭が `//` または `/*` のもの）が 0 件。`.eslintrc.json` に `noInlineConfig: true` と `react-hooks/exhaustive-deps: error`（`eslintConfigGuards.test.ts` で固定）。`npm run lint` は `--max-warnings 0`。
- [x] 次が合格する: `cd Frontend && npm run knip && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`、`npm run test:mutation:changed -- --base origin/main`（`utility/**` の変更行は全員 killed）、`node scripts/check-doc-facts.mjs`。
- [x] ブラウザの確認（「検証」）で、Controller / Operator / flight-plan-setup の動作が変更前と同じ。

### テスト件数

基準 75 suites / 617 tests（`daaa262`）。PdM の静的テスト +2 を含む。

| ファイル | 内容 | 本数 |
|---|---|---|
| `test-utils/eslintLayerBoundaries.test.ts`（新規） | 上位への import が全 15 通りで落ちる / 同・下位が全 15 通りで通る / 相対・type・再 export | +3 |
| `components/radarCanvas.locationPoll.test.tsx`（既存） | 再 render で `loadAtsRoutes` とリスナー登録が増えない | +1 |
| `utility/measure/rangeBearing.test.ts`（既存） | `NM_TO_KM`、`toRadians`、`haversineDistanceKm`、km と NM の関係、`initialBearingRad` の符号、`destinationPointKm` の東 1°、往復 | +7 |
| `utility/rangeRings/rangeRingsUtils.test.ts`（既存） | `NM_TO_KM` が 1.852 のテストを `rangeBearing.test.ts` へ移す | −1 |
| `utility/coordinateManager/CoordinateManager.test.ts`（既存） | 速度ベクトルの絶対量と向き（60 kt、東・北）。既存は比率しか見ていなかった | +1 |
| `utility/flightPlanSetup/routePreviewGeometry.test.ts`（既存） | `computeBounds` の経度幅が `cos(緯度)` で縮む（60°N で 4° = 222 km → 311） | +1 |
| `utility/measure/earthRadius.static.test.ts`（新規、PdM） | 地球半径・NM↔km・deg→rad・haversine 核が production で `rangeBearing.ts` だけ | +2 |
| `test-utils/eslintConfigGuards.test.ts`（新規） | `noInlineConfig` / `exhaustive-deps: error` / `--max-warnings 0` | +2 |
| `components/simulationControlButtons.test.tsx`（新規） | START / PAUSE のみ（RESET 無し） | +1 |
| **合計** | | **617 → 634**（75 → 79 suites） |

### 既存テストの変更

assert は 1 つも変えない。変えるのは import の行だけ。

- 型の移動: `routeRenderer.test.ts`、`drawRoute.repro.test.ts`、`controlAircraft.test.ts`、`location.controllerPoll.test.ts`、`location.fetchTimeout.test.ts`、`locationAndPanel.repro.test.tsx`（`git mv` を伴う）。
- `NM_TO_KM` の出所: `routeRenderer.test.ts`、`rangeRingsUtils.test.ts`。
- `eslintNoNumberInput.test.ts`: `require` を `import` にし、`LinterLike` を `TSESLint.Linter` にする。assert は同じ（16 テスト）。

### 変異テスト表（反証、R1）

戻したときに、どのチェックが落ちるか。実装後に 1 つずつ戻して確認し、結果を PR 本文に書く。

| # | 戻し方 | 落ちるもの |
|---|---|---|
| 1 | `utility` のファイルに `import { useDisplayRange } from "@/context/displayRangeContext"` を足す（型ではなく値なので `tsc` は通る） | `npm run lint`（`no-restricted-imports`）、`eslintLayerBoundaries` の 1 |
| 2 | `types/coordinate.ts` に `import … from "@/utility/measure/rangeBearing"` を足す | `lint`、同上 |
| 3 | `components` のファイルに `import … from "@/app/page"` を足す | `lint`、同上 |
| 4 | `.eslintrc.json` の `utility` の `files` を `"utilty/**/*.{ts,tsx}"` に誤記する | `eslintLayerBoundaries` の 1（`lint` は 0 件のまま。**規則が効いていないことを検出できるのはこのテスト**） |
| 5 | `utility` の `group` から `**/context/**` を消す | `eslintLayerBoundaries` の 1 と 3 |
| 6 | `utility` から `../../context/displayRangeContext`（相対パス）で import する | `lint`、`eslintLayerBoundaries` の 3 |
| 7 | `context/displayRangeContext.tsx` に `export interface DisplayRange` を書き戻し、`utility` がそれを import する | `lint`（`utility → context`）。`context` の型の export が残ること自体は完了条件の `rg` で検出 |
| 8 | `radarCanvas.tsx` の mount effect の依存を `[canvasRefs, onMouseDown]` にする | `radarCanvas.locationPoll.test.tsx` の追加テスト（`loadAtsRoutes` が 2 回）と既存テスト（試作で 2 件落ちた） |
| 9 | `radarCanvas.tsx` に `// eslint-disable-next-line react-hooks/exhaustive-deps` と `[]` を書き戻す | `lint`（指令が無視され、`exhaustive-deps` が error のまま残る） |
| 10 | `useObservedSize.ts` の依存を `[]` に戻す | `lint`（`exhaustive-deps` error） |
| 11 | `rangeBearing.ts` の `NM_TO_KM` を 1.85 にする | `rangeBearing.test.ts`（`NM_TO_KM` が 1.852）、`rangeRingsUtils.test.ts` |
| 12 | `destinationPointKm` の `/ EARTH_RADIUS_KM` を `* EARTH_RADIUS_KM` にする | `rangeBearing.test.ts`（東 1°、往復）、`CoordinateManager.test.ts` の往復 |
| 13 | `constants.ts` に `EARTH_RADIUS_KM: 6378.1` を書き戻す | `earthRadius.static.test.ts` |
| 14 | `calculateFuturePositionOnCanvas` の `heading - 90` を `heading + 90` にする | `CoordinateManager.test.ts` の追加テスト |
| 15 | `computeBounds` の `Math.cos(toRadians(centerLat))` を `Math.sin(…)` にする | `routePreviewGeometry.test.ts` の追加テスト |

- 13 は PdM 決定により `earthRadius.static.test.ts` で機械検査する（Backend の ArchitectureRulesTest と同趣旨）。
- 試作での `test:mutation:changed -- --base <変更前>` の実測: `utility/**` は 22 killed、Survived 0、NoCoverage 0（最初の実行は 5 件が生き残り、14 と 15 と同様のテストを足して 0）。`components/**`（報告のみ）は 11 件が未検出（`radarCanvas.tsx` 8 = リスナーのラッパー 4、`[canvasRefs]` の依存配列 1、`latestRef` の初期値 1、`canvasRefs` の `useMemo` の配列 2。`RoutePreviewMap.tsx` の `90 − hdg` 2、`useObservedSize.ts` の依存配列 1）。

## 影響範囲

- **新規**（Frontend、9 ファイル）: `types/{coordinate, displayRange, dataBlockDisplaySetting, rangeRingsSetting, routeInfoDisplaySetting, rblTool, instructedVector}.ts`、`test-utils/eslintLayerBoundaries.test.ts`、`utility/measure/earthRadius.static.test.ts`。この spec のフォルダ（`spec/20261213-frontend-boundaries/`）。`spec/spec.md` 変更履歴。ルート `README.md`（lint 対象の事実）。
- **移動**（1）: `utility/api/locationAndPanel.repro.test.tsx` → `components/locationAndPanel.repro.test.tsx`。
- **変更**（Frontend、38 ファイル。試作の実測。合計 47 + この spec 1）:
  - 設定: `.eslintrc.json`、`package.json`（`lint` に `--dir data`、`@typescript-eslint/utils`）、`package-lock.json`（1 行）、`README.md`。
  - `context/`（7）: 型の定義を消し、`@/types/…` を import。
  - `utility/`（20）: `measure/rangeBearing.ts`、`measure/rangeBearing.test.ts`、`coordinateManager/CoordinateManager.ts`（+ `.test.ts`）、`flightPlanSetup/routePreviewGeometry.ts`（+ `.test.ts`）、`globals/constants.ts`、`globals/settings.ts`、`rangeRings/rangeRingsUtils.ts`（+ `.test.ts`）、`api/{controlAircraft, location}.ts` と 3 つのテスト（`controlAircraft.test.ts`、`location.controllerPoll.test.ts`、`location.fetchTimeout.test.ts`）、`AtsRouteManager/{FixNameSearch, routeRenderer}.ts` と `routeRenderer.test.ts`、`aircraft/drawAircraft.ts`、`aircraft/drawRoute.repro.test.ts`。
  - `components/`（6）: `radarCanvas.tsx`、`radarCanvas.locationPoll.test.tsx`、`flight-plan-setup/{RoutePreviewMap.tsx, useObservedSize.ts}`、`routeInfoDisplaySetting.tsx`、`simulationControlButtons.tsx`。
  - `test-utils/eslintNoNumberInput.test.ts`。
- **CI は変えない**: `.github/workflows/ci.yml` の frontend ジョブは `npm run lint` と `npm test` を呼ぶだけで、`--dir data` は `package.json` の script 側で足す。`.husky/pre-push`（typecheck、format:check、knip）と lint-staged（ESLint `--fix`）は、新しい規則を自動で使う。
- **README-TOUCH**:
  - `Frontend/README.md`:
    - `:27` の ESLint の行: 対象に `data` と `test-utils` を足し、`exhaustive-deps` が error であること、`eslint-disable` を書かないこと、レイヤーの向き（`types → data → utility → context → components → app`）、複数のレイヤーが使う型は `types/` に置くことを書く。
    - `:171–172` のディレクトリ図: `types/`、`data/` を足し、`utility`（context / components / app を import しない）と `context` の説明を直す。
    - `:222`: 「計算・書式の定義源は `utility/measure/rangeBearing.ts`」に、地球半径 6378.1 km、1 NM = 1.852 km、距離・方位・目的地の計算が同ファイルだけにあることを足す。
    - `:338`: 「START / PAUSE / RESET」から RESET を消し、Backend に reset API が無く、状態を空にするのはシナリオ load であることを書く。
    - `:454`: `lint` の対象の説明に `data`、`test-utils` を足す。
  - `AGENTS.md`: `:3` が「lint 規則の正は `Frontend/.eslintrc.json`。ここには書かない」とあり、変更不要。
  - `spec/spec.md`: この spec の変更履歴の行を**この PR で足す**（PdM 決定）。
  - ルート `README.md`: `npm run lint` の対象ディレクトリ説明が変わる場合は同じ PR で更新する（PdM: README の事実は同伴。spec もこれを許すよう改正済み）。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Backend/**`（#172 とは別の PR。Frontend の既存静的テストが Backend のファイルを読むが、そのテストは変えない）
  - `.github/**`、`.husky/**`、`scripts/**`、`docs/**`、`.cursor/**`
  - `AGENTS.md`、`Backend/UranosAPI.yml`
  - `Frontend/{knip.json, stryker.config.json, tsconfig.json, jest.config.js, next.config.mjs, tailwind.config.ts}`、`Frontend/public/**`、`Frontend/app/**`（`app/` のファイルはどれも変更しない）

## 範囲外（Out of scope）

- Backend の変更（`POST /simulation/reset` を作るかの検討を含む）。
- `routePreviewGeometry` の平面近似（`KM_PER_DEG_LAT = 111`）を haversine に変える変更（挙動が変わる）。
- `test-utils/` をレイヤーに入れること（プロダクションからの import は 0 で、過去の誤りも無い）。
- `jest.mock` の文字列、`require()`、動的 `import()` の境界検査（`daaa262` で該当は 0 件）。
- `components` 内、`utility` 内のサブディレクトリ間の境界。
- ESLint 9（flat config）への移行。`typescript-eslint` の更新。
- Frontend と Backend の定数の一致を自動で照合するテスト。

## 実装計画

### Phase 1（1 PR）

1. 試作の patch を `git apply -p1` し、`daaa262` と同じ数値（`npm run lint` 0 件、`npm test` 629）を再現する。
2. 先に、規則を入れずに型を移す（`types/` 7 ファイル、import の書き換え、`settings.ts` の重複削除、結合テストの移動）。
3. 距離・方位の統合（`rangeBearing.ts` に関数を足し、`CoordinateManager`、`routePreviewGeometry`、`rangeRingsUtils`、`constants.ts`、`RoutePreviewMap` を書き換える。`calculateDistance`、`degToRad`、`geoDistanceKm` を削除）。
4. `eslint-disable` の除去（`useObservedSize`、`radarCanvas`、`eslintNoNumberInput.test.ts` と `@typescript-eslint/utils`）。
5. `.eslintrc.json`（5 レイヤー、`exhaustive-deps`、`noInlineConfig`）、`package.json` の `--dir data`、`eslintLayerBoundaries.test.ts`。
6. `resetButton` の削除、`simulationControlButtons.tsx` の整形。
7. テストの追加（変更行の変異テストで、`utility/**` が 0 件になるまで）。
8. `Frontend/README.md`、ルート `README.md`（必要なら）、`spec/spec.md` 変更履歴、Status を Done に。`earthRadius.static.test.ts` を追加。

## 検証

1. `cd Frontend && npm ci && npm run knip && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build`。Jest は 79 suites / 634 tests。
2. `npm run test:mutation:changed -- --base origin/main`: `utility/**` は all mutants killed。
3. 変異テスト表の 1〜15 を 1 つずつ戻し、落ちるチェックを確認して元に戻す。結果を PR 本文に書く。
4. `daaa262` の worktree に新しい `.eslintrc.json` だけを入れて `npm run lint`: 23 件・12 ファイル（件数を PR 本文に貼る）。
5. 数値の比較（統合前後）: 統合前の `CoordinateManager.ts` を `zzOld.ts` として写し、乱数（線形合同法、シード 42）の 20 万組で、新旧の `calculateCanvasCoordinates` / `calculateGeoCoordinates` / 距離を比べる（中心: 緯度 −80〜80、経度 −179〜179。点: 中心から ±10°。表示範囲 10〜2010 km。キャンバス 2000×1500）。最大の差が、前記の許容差以下であること。試作の実測は、画面座標 3.2e-10 px、緯度 7.1e-14°、経度 3.7e-13°、距離の相対 1.6e-15、km と NM×1.852 の差 2.3e-13 km。比較用のファイルはコミットしない。
6. **ブラウザの確認**（`bash scripts/dev-up.sh` か、Backend と `npm run dev`。羽田 28 機のサンプルを load して開始）。変更前（`daaa262`）と変更後で、同じ画面を比べる。
   - `/operator`: START と PAUSE だけが並ぶ。PAUSE が START と同じ幅。RESET が無い。時間倍率のボタンが動く。
   - `/controller` と `/operator`: 航空機のシンボルと速度ベクトルが同じ位置に出る。ラベルをドラッグでき、ダブルクリックでデータブロックの位置が戻る。RBL（測距線）が引け、Esc で消える。距離の表示（NM、方位）が同じ。Fix 選択モードでクリックした地点の緯度経度と方位が同じ。範囲リングが同じ半径。
   - `/flight-plan-setup`: プレビュー地図の初期ズームが同じ。地図上のクリックで Fix にスナップする（`nearestCatalogFix`）。機首方向の矢印の向きが同じ。
   - 終了後、ブラウザのコンソールにエラーが無い。
7. `node scripts/check-doc-facts.mjs`。
8. `git diff origin/main --stat` を PR 本文に貼り、触れないファイルが無いことを示す。

## 未解決事項（Unresolved Questions）

- `radarCanvas.tsx` のリスナーのラッパー（変更行の変異テストで Survived、`components/**` は報告のみ）に、マウスイベントを送るテストを足すか。
- Backend に reset API（`POST /simulation/reset`）を作るか。作る場合の意味（機体・ATIS・セッション記録・一時停止の何を戻すか）。
- `utility` 内のサブディレクトリ（`api`、`aircraft`、`measure` など）の境界を、次に規則にするか。

解決済み（PdM 2026-12-13）: context は utility と types を import してよい。地球半径は静的テストで固定。`spec/spec.md` の変更履歴はこの PR で追加。

## 関連ドキュメント

- 整理週計画（G4）
- [20261213-frontend-knip](../20261213-frontend-knip/spec.md)
- [20261213-backend-dedupe](../20261213-backend-dedupe/spec.md)
- [20261122-runway-distance-rbl](../20261122-runway-distance-rbl/spec.md)
- [Frontend README](../../Frontend/README.md)
- ESLint `no-restricted-imports`: <https://eslint.org/docs/latest/rules/no-restricted-imports>
- ESLint 8 の `noInlineConfig`: <https://eslint.org/docs/v8.x/use/configure/rules>

## PdM 決定（2026-12-13 02:13 JST）
1. resetButton は削除する（Backend に reset API がない）。PAUSE は全幅にする。
2. context は utility と types を import してよい（提案どおり）。
3. context/ の型 8 個をすべて types/ へ移す。
4. 重複の集約先は utility/measure/rangeBearing.ts。
5. react-hooks/exhaustive-deps を error にし、noInlineConfig: true にする。
6. radarCanvas は latestRef にまとめる方式にする。
7. @typescript-eslint/utils を devDependency に追加する（lockfile にある ^8.10.0）。
8. 地球半径を 1 か所に保つことは、rg による完了条件ではなく静的テストで固定する。
9. spec/spec.md の変更履歴の行はこの PR で追加する。
参考の試作: spec-45-prototype.patch（daaa262 に適用できる）。そのまま使ってよいが、すべての検証を自分でやり直すこと。
