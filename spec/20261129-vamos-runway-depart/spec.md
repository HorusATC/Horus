# VAMOS 出発サンプルを滑走路から DEPART で離陸させる

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261123-sid-star-slice2/spec.md](../20261123-sid-star-slice2/spec.md)（VAMOS 出発サンプル、#145）、[spec/20261122-initial-climb/spec.md](../20261122-initial-climb/spec.md)（`DEPART`、Done）、[spec/20261123-altitude-constraints/spec.md](../20261123-altitude-constraints/spec.md)（#147）、[spec/20261122-runway-catalog/spec.md](../20261122-runway-catalog/spec.md)、[spec/20261129-quickstart-no-unable-alt/spec.md](../20261129-quickstart-no-unable-alt/spec.md)（#148、到着既定。本スライスでは触れない）
- **リポジトリ配置**: `spec/20261129-vamos-runway-depart/spec.md`
- **前提 main**: `3f6a323`（#148 マージ後）
- **触れないもの**: 既定の到着クイックスタート（`quickstart-arrival-sample.json` と `QuickstartStarScenarioIntegrationTest`）は変更しない。`POST /api/aircraft/{callsign}/depart` の既存契約（必須フィールド、400 条件、05 の非対称）は変えない。#147 の到達判定・上限 1640 ft/min・許容帯は緩めない。`waypoints.json` と滑走路カタログの座標は上書きしない。0 kt からの地上滑走モデルは入れない。

## 概要

トップの「**START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)**」を押したとき、JAL900 は TT502 上空 4000 ft に既にいるのではなく、**RJTT 34L の出発始端に置かれ、既存の DEPART と同じ仕組みで離陸し、割り当て済みの VAMOS FOUR（TATEYAMA）を追う**。研究者は最初のクリックで、レーダー上の `DEP` と滑走路方位の上昇、その後の SID 旋回を見る。

現行の `DEPART` は地上滑走を持たない。離陸ロールの代わりに、物理進入端（TORA 始端）の直上、標高 +35 ft、滑走路真方位、既定 180 kt で空中開始する（FAA JO 7110.65 5-8-3 NOTE 1 の「DER を少なくとも 35 ft で通過」に合わせた省略）。本スライスもその開始を「滑走路上」とする。0 kt からの加速・回転は範囲外であり、1 PR に載せない。

不足しているのはサンプルの開始点だけではない。`DEPART`（`InitialClimb`）は SID の VA を上書きし、自動では SID に戻らない。また訓練 MSA（関東平野・東京湾 2500 ft）より低く、700 ft の VA で東へ旋回すると、既存の出発廊（滑走路方位に沿った 5 NM×±1 NM）を外れて MSAW が成り得る。これらを **最小の継ぎ** で解消する。`POST /depart` の形は変えない。

## 背景・課題

### 現状（main `3f6a323`）

**出発サンプル**（`Frontend/data/quickstart-departure-sample.json`、Backend `docs/test-data/` に同期コピー）:

- 1 機 `JAL900`（B787）。`procedureId`: `VAMOS4.RWY34L_34R`、`transitionId`: `VAMOS4.TATEYAMA`。ATIS 使用滑走路 34L。巡航 9000 ft / 250 kt。
- 開始は **TT502**（`waypoints.json`: 35.54011111 N, 139.95575 E）**4000 ft**、針路 191°、対地 250 kt、垂直 1500 ft/min。コメントどおり「VA のあとの最初の SID フィックス、訓練 MSA フロアより上」。
- シナリオ読込は `initialPosition` の座標へスポーンし、`assignProcedureRoute` するだけ。`beginInitialClimb` / `POST /depart` は呼ばない。位置 API の `initialClimb` は false。レーダーに `DEP` は出ない。
- `QuickstartDepartureScenarioIntegrationTest` は経路が TT502 → LOCUP → VAMOS → UTIBO であることと、600 秒の STCA / MSAW 空だけを見る。滑走路開始も UNABLE も見ない。

**VAMOS FOUR（スライス 1 カタログ、出典 AIP Japan AIRAC 1 Nov 2026）** `VAMOS4.RWY34L_34R`:

| 順 | 記述子 | 内容 |
|---|---|---|
| 0 | VA | 真方位 **330.0°**、at-or-above **700 ft**（ウェイポイントなし） |
| 1 | DF | TT502（高度制約なし） |
| 2 | TF | LOCUP、at-or-above **5000 ft**、5.2 NM、真方位 190.9° |
| 3 | TF | VAMOS、at-or-above **9000 ft**、17.3 NM、真方位 209.5° |

`VAMOS4.TATEYAMA`: IF VAMOS +9000、TF UTIBO（16.8 NM、157.0°）。VISIP は割り当てない。

**既存 DEPART**（`POST /api/aircraft/{callsign}/depart`、`DepartRequestDto`: 必須 `airportIcao` / `runwayDesignator` / `climbAltitudeFt`（1000–45000、開始高度 +500 ft 以上）、任意 `initialHeadingDeg`）:

- `RunwayCatalog.resolveDepartureEndpoints` で出発始端（変位があれば `physicalThreshold*`、34L は変位なしなので `threshold*`）へ置き、高度は始端標高 + **35 ft**、機首はカタログ真方位、指示対地速度は既定 **180 kt**（IAS 指示が無ければ）。垂直速度の初期値は 0、その後既存の上昇性能（民間機上限 1640 ft/min）で `climbAltitudeFt` へ上げる。
- 横状態は `LateralNavigation.InitialClimb`。位置 API の `initialClimb: true` に射影され、レーダーラベルに **`DEP`** と出る（`drawAircraft.ts`）。`GA` / `TWR` と排他（sealed 型）。
- 針路が滑走路方位と 0.5° 超異なるときだけ、**対向末端標高 + 400 ft** まで滑走路方位を維持してから deferred 針路へ回る。旋回しても `InitialClimb` のままである。
- **SID には戻らない。** `beginInitialClimb` は `assignProcedureRoute` が置いた `ProcedureVa` / `FlightPlanNav` を上書きする。フライトプランは残るが、自動で VA や次フィックスへ復帰する経路は無い。`Resume` は VA を飛ばして `FlightPlanNav` になる。
- MSAW は、いずれかの進入端から 1.0 NM 以内なら全域抑制。加えて `initialClimb` かつ出発廊（始端から滑走路方位に沿い 5 NM、左右 1.0 NM）にいるあいだ抑制する。廊を出るかフラグが消えたら通常どおり。

**滑走路 34L（カタログ。発明しない）**

リポジトリの `fix/runways.json` と [滑走路カタログ spec](../20261122-runway-catalog/spec.md) が、AIP Japan AD 2.12（EFF 28 NOV 2024；AirBinder AIRAC 2611 で照合）から次を採っている。本サンプルの DEPART 始端はこれを使う。

| 項目 | 値 | 出典 |
|---|---|---|
| 設計標識 | RJTT 34L（通称 A の北向き） | AD 2.12 |
| 真方位 | **329.88°** | 同上（Horus の機首は測地／真。磁差は掛けない） |
| 進入端 | 35°32'11.76"N 139°47'08.41"E ＝ **35.53660000, 139.78566944** | AD 2.12 DMS。十進は同じ値の換算 |
| 進入端標高 | **18.2 ft** | AD 2.12 |
| 変位 | なし（出発始端＝進入端） | AD 2.12。34R は変位あり（混同しない） |
| 寸法 / TORA | 3000×60 m / TORA 3000 m | AD 2.12 |
| DEPART 開始高度 | 18.2 + 35 ＝ **53.2 ft** | カタログ標高 + `InitialClimbGeometry.SCREEN_HEIGHT_ABOVE_THRESHOLD_FT` |
| 配置許容 | 始端から **0.1 NM 以内**、高度は 53.2 ft 付近 | 既存 `InitialClimbApiIntegrationTest` と同じ級 |

VAMOS の VA 真方位 330.0° と 34L の 329.88° の差は 0.12° で、`HEADING_EQUALITY_EPSILON_DEG`（0.5°）以内である。初期は滑走路方位＝ほぼ VA である。

**#147 との関係（KAMAT / LAYER の教訓をこの SID に適用する）**

- KAMAT（TIARA 系、+9000、fly-by 評価点で数十フィート不足）と LAYER 後のクルーズへの中間降下は **VAMOS のフィックスではない**。本サンプルで見る制約は **LOCUP +5000** と **VAMOS +9000**（トランジション IF も +9000）である。
- 同じ規則を守る: 先読みで届く制約は許容内（at-or-above 50 ft 片側、初回 fly-by）で満たす。届かないものだけをフラグする。制約の無いフィックスで巡航 9000 へ「戻して」途中降下しない。1640 ft/min を上げない。許容を 250 ft に広げて隠さない。
- 現行サンプル（TT502・4000 ft）でも、#147 前のスイープでは VAMOS +9000 を数フィート〜数十フィート下回ることがあった。滑走路から始めると、LOCUP までの沿トラックは VA＋DF＋5.2 NM と長くなる一方、開始高度は 53 ft まで下がる。実装後は本番と同じ到達関数で、LOCUP / VAMOS が届くこと（または真に届かないときだけフラグ）をテストする。巡航は既に 9000 で、クリア高度と VAMOS 制約が一致しているので、これを維持する。

**MSAW（継ぎが必要な理由）**

訓練 MSA カタログ（`msa-areas.json`、公式 MVA ではない）の「Kanto Plain and Tokyo Bay」は **2500 ft**。現行サンプルが 4000 ft で始める理由である。進入端 1 NM 抑制と、`initialClimb` 中の 5 NM 廊だけが低高度を許す。

1640 ft/min で 53 ft から 700 ft まで約 24 秒、180 kt なら約 1.2 NM。そこで VA どおり TT502（東、約 8 NM）へ旋回すると、滑走路方位の廊をすぐ外れる。高度はまだ 2500 ft 未満なので、フラグを 700 ft で落とすと **MSAW が成立**し、10 分ガードが落ちる。これが、座標だけを JSON で始端に書き換えて SID を追わせるだけでは足りない理由である。

### 課題（Problem Statement）

- 出発クイックスタートの最初の絵が、既に 4000 ft を飛ぶ SID 機であり、滑走路からの離陸に見えない。`DEPART` は実装済みだが使われていない。
- `DEPART` と SID VA は今、片方ずつしか走れない。そのままつなぐと SID を逃すか、MSAW が鳴る。

### なぜ今か（Motivation）

#148 で到着既定の UNABLE ALT は消えた。残る優先度 1 の次は、第二ボタンの出発を「最初のクリックで滑走路から見える」ようにすることである。カタログ、DEPART、SID、#147 は揃っている。足りないのは開始点と、DEPART→SID と MSAW の最小の継ぎである。

---

## 方針

### 決定方針（Decision）

1. **開始は既存 DEPART と同じである。** JAL900 を RJTT **34L** のカタログ出発始端（35.53660000, 139.78566944、18.2 ft）の直上、**53.2 ft**、真方位 **329.88°** に置く。対地速度は DEPART 既定の 180 kt でよい。0 kt からの滑走・V1/VR は入れない。座標は AIP AD 2.12 由来のカタログ値以外を書かない。34R の変位始端と混同しない。ATIS は 34L のまま。
2. **SID は今どおり割り当てる。** `VAMOS4.RWY34L_34R` + `VAMOS4.TATEYAMA`。経路は VA 330°/700 ft → DF TT502 → LOCUP +5000 → VAMOS +9000 → UTIBO。VISIP は付けない。単機のまま（平行滑走路の同時出発はしない）。
3. **離陸は既存 `beginInitialClimb` / DEPART 機構を使う。** シナリオ読込（テストが叩く `POST /api/scenario/load` を含む）のあと、またはその中で、既存の出発配置を適用する。`POST /api/aircraft/{callsign}/depart` のパス・必須フィールド・400 条件は変えない。フロントが負荷後に同じ POST を足すだけでもよいが、**テストとボタンが同じ結果になるよう、読込側（バックエンド）で DEPART 相当を適用する**ことを既定とする。
4. **最小の継ぎ（これが本スライスの必須実装）**
   1. **SID を消さない。** DEPART 配置のあと、フライトプランと VA（330° / 700 ft）が残る。`InitialClimb` 中の指示高度はクリア高度（巡航 9000）とし、700 ft で水平にしない（#147: 後続の LOCUP / VAMOS に届かなくなる）。
   2. **VA 高度で SID に渡す。** 高度が VA の at-or-above（700 ft）に達したら、横誘導を残してある SID に戻す（VA が未充足なら `ProcedureVa`、充足済みなら `FlightPlanNav` で DF TT502）。`Resume` で VA を飛ばす現行動作を、この自動移行に使ってはならない。
   3. **MSAW を 2500 ft まで落とさない。** VA 旋回で滑走路方位の 5 NM 廊を外れても、出発フェーズ中かつ訓練 MSA（当該位置のエリア最低、ここは 2500 ft）に達するまでは MSAW を出さない。到着機や、DEPART していない低高度機の抑制を広げない。実装は、(a) 位置 API の既存キー `initialClimb` を、安全高度に達するまで真のままにする（キーは変えず、意味を「滑走路からの出発フェーズ」と README に書く）、または (b) 同等の出発フェーズ抑制を MSAW 側に閉じる、のいずれか。いずれも **既存フィールドの削除・改名はしない**。
   4. レーダー: 開始直後（少なくとも滑走路付近・初期上昇中）に **`DEP`** が見える。フェーズが終われば消えてよい（針路指示で消える現行も維持）。
5. **シナリオ JSON の加法フィールドは、必要なときだけ。** 例: 航空機要素に任意の `depart`（`airportIcao` / `runwayDesignator` / `climbAltitudeFt`）。無ければ今日と同じ（座標スポーンのみ）。到着既定には付けない。`POST /depart` 自体は変えない。`initialPosition` は読込契約上まだ必要なので、DEPART で上書きされるプレースホルダでも、始端座標を書いておいてもよい。正の開始点はカタログ＋DEPART であり、JSON の手計算座標を正本にしない。
6. **#147 を守る。** 先読みのまま。LOCUP / VAMOS を許容内で満たすか、真に届かないときだけフラグ。途中の制約なしフィックスで 9000 へ降下して戻さない。巡航 9000 を維持する。

### 検討した他案（Alternatives Considered）

| 案 | 内容 | 判断 |
|---|---|---|
| A. DEPART 配置＋SID 自動継ぎ＋MSA までの MSAW 抑制（採用） | 既存機構を使い、最初の絵が滑走路からの離陸になる。 | 採用。 |
| B. JSON の座標と高度だけを始端 53 ft に書き、DEPART は呼ばない | `DEP` も出発廊もなく、1 NM のあと MSAW が鳴る。VA は追えるがガードが落ちる。 | 却下。 |
| C. 0 kt からの地上滑走・回転をこの PR で入れる | 地表運動と許可の状態機械が要り、初期上昇 spec が意図的に外した範囲。1 PR を超える。 | 範囲外。後続スライス。 |
| D. 700 ft まで回らず 2500 ft まで滑走路方位を維持する | 公示 VA 700 ft を無視する。 | 禁止。 |
| E. 訓練 MSA を下げる、または本機だけ MSAW を無視する | カタログを偽るか、ガードを空にする。 | 禁止。 |
| F. DEPART の climbAltitude を 700 にして水平する | LOCUP +5000 / VAMOS +9000 に遅れる（#147 の失敗モード）。 | 禁止。 |

### トレードオフ（Trade-offs）

- **メリット**: 出発ボタンの 1 クリックで、滑走路・`DEP`・SID が見える。到着既定と DEPART API 契約は壊さない。
- **デメリット / 受容する制約**: 開始は 35 ft AGL・180 kt であり、接地滑走ではない。`initialClimb` の射影期間、または MSAW 抑制の期間を出発フェーズとして文書化する必要がある。単機の VAMOS 34L のみ。

本スライスは **1 PR で実現可能**である。不可能なのは「本 PR で本物の地上滑走を足す」ことだけなので、それは範囲外に切り、残りの離陸＋SID を本ゴールとする。

---

## 完了条件（Success Criteria）

1. **滑走路上で始まる。** 「START VAMOS DEPARTURE SAMPLE」および同じ JSON の `POST /api/scenario/load` の直後、JAL900 は RJTT 34L 出発始端から 0.1 NM 以内、高度 53.2 ft 付近、機首 329.88° 付近にいる。TT502・4000 ft では始まらない。
2. **既存 DEPART 機構で上がる。** 開始時 `initialClimb` が真で、レーダーに `DEP` が出る。滑走路方位で上昇し、高度が単調に増える（700 ft での水平なし）。
3. **SID を追う。** VA 700 ft のあと TT502 へ向かい、LOCUP → VAMOS → UTIBO の順に初回 fly-by する。VISIP は割り当てない。
4. **#147: 誤った UNABLE ALT が無い。** 0〜600 秒、`unreachableAltitudeConstraints` は空。LOCUP +5000 と VAMOS +9000 は、届くなら許容内（50 ft 片側、初回 fly-by）で満たす。制約なしフィックスでの不当な降下がない。
5. **STCA / MSAW が空。** 既存の 600 秒ガードを残し、滑走路開始後も 0〜600 秒で violations と MSAW が空である（VA 旋回後、2500 ft 未満を含む）。
6. **到着既定は無変更。** `quickstart-arrival-sample.json` と `QuickstartStarScenarioIntegrationTest` を本スライスで編集しない。#148 の「UNABLE なし」は保つ。
7. **`POST /depart` の契約は維持。** 必須フィールド、開始 +500 ft、未知滑走路 400、RJTT 05 は DEPART 可 / `JOIN FINAL` 不可。既存の初期上昇テストを緩めない。
8. **Frontend ビルドが通る。** `npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`。
9. **ブラウザで見えること。** 出発サンプルボタン → Controller で JAL900 が 34L 始端付近にあり、`DEP` が見え、滑走路方位で上昇したあと TT502 方向へ旋回し、`UNABLE ALT` が無く、STCA が 0。スクリーンショットを残す（開始直後と、VA 後の旋回が分かる 1 枚以上）。
10. **README**（ルート、Frontend、必要なら Backend）を更新する。出典一行は従来どおり 1 回。UI バナーは出さない。

    > Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made.

11. **範囲外リスト**が実装 PR に残っている。

---

## 影響範囲

- **サンプル**: `Frontend/data/quickstart-departure-sample.json` と `Backend/docs/test-data/quickstart-departure-sample.json`（バイト同期を維持）。説明文を滑走路開始＋DEPART に合わせる。
- **シナリオ読込**: SID 出発に DEPART 相当を適用する最小の加法（任意フィールドまたは読込後の既存 `beginInitialClimb`）。到着読込は変えない。
- **ドメイン（最小の継ぎ）**: InitialClimb から SID VA / フライトプランへの自動移行。出発フェーズ中の MSAW 抑制（2500 ft まで、到着機に広げない）。必要なら `initialClimb` 射影の期間だけ（キーは変えない）。
- **テスト**: `QuickstartDepartureScenarioIntegrationTest` のみ、本目標に必要な断言を追加・更新する。到着クイックスタートテストは触らない。
- **README**: ルート / Frontend / Backend（出発サンプルと DEPART の記述）。
- **変えないもの**: 到着サンプル、`POST /depart` 契約、滑走路・ウェイポイント座標、#147 判定、カタログ手続き、位置 API の既存キー名、手続き外機の運動。

---

## 実装計画

### Phase 1

- 34L 始端への DEPART 配置と SID 割り当てを、読込 1 本の経路でつなぐ。VA 700 ft で SID に戻し、指示高度は 9000 を維持する。
- 出発フェーズ中（少なくともエリア MSA 2500 ft まで）MSAW が出ないことを、単体または統合で先に赤→緑にする。

### Phase 2

- 出発サンプル JSON と説明を更新。`QuickstartDepartureScenarioIntegrationTest` に、始端配置、上昇、SID 通過順、UNABLE 空、STCA / MSAW 空を足す。
- 既存の `InitialClimbApiIntegrationTest` と #147 スイープを緩めずに通す。

### Phase 3

- Frontend の typecheck / lint / format / test / build。README。ブラウザ確認とスクリーンショット。

---

## 検証

- [x] 読込直後、JAL900 が 34L 始端 0.1 NM 以内・53.2 ft 付近・329.88° 付近。`initialClimb` 真、`DEP` 表示
- [x] 700 ft 付近で TT502 へ向かい、LOCUP / VAMOS / UTIBO を順に通過する。700 ft で水平しない
- [x] 0〜600 秒、STCA / MSAW / `unreachableAltitudeConstraints` が空。LOCUP +5000・VAMOS +9000 が許容内（届く場合）
- [x] 到着サンプルと `QuickstartStarScenarioIntegrationTest` が差分なし
- [x] `POST /depart` の既存テストが通る
- [x] Frontend typecheck / lint / format:check / test / build、Backend テスト（`-Werror`）
- [x] ブラウザ: 出発ボタン → 滑走路から `DEP`、上昇、SID 旋回、UNABLE なし、STCA 0。スクリーンショットあり
- [x] README と出典一行

---

## 範囲外（Non-goals）

- 0 kt からの地上滑走、加速、V1/VR/V2、誘導路、ホールディングポイント。
- TIARA / BEKLA など他 SID の出発サンプル。KAMAT / LAYER そのものの再設計（教訓だけ適用する）。
- 既定到着サンプルと #148 のテスト変更。
- `POST /depart` の必須フィールドやステータスコードの変更。位置 API キーの削除・改名。
- 1640 ft/min の引き上げ、#147 許容の緩和、到達不能フラグの隠蔽。
- 平行滑走路の同時出発、ウェイク間隔。
- 訓練 MSA カタログ値の変更。公式 MVA への置き換え。
- `waypoints.json` / `runways.json` の座標上書き。磁方位の適用。
- VISIP、公示ホールド自動、速度制約の自動遵守。
- UI の「運航に使えない」バナー。

---

## README

- **ルート README**: VAMOS 出発サンプルは 34L 始端から既存 DEPART で離陸し、VA のあと SID を追うこと。4000 ft の TT502 開始という記述があれば正す。出典一行は 1 回。
- **Frontend README**: 同様。開始はカタログ 34L（AD 2.12）、標高+35 ft、`DEP` 表示。地上滑走は無いこと。DEPART 操作の説明（始端へ置く、35/400 ft）と矛盾させない。
- **Backend README**: シナリオ読込が出発サンプルで DEPART 相当を適用すること、SID への自動移行、出発フェーズ中の MSAW 抑制を一行で書く。`POST /depart` の契約説明は変えない。

---

## 実装上の決定（本スライスで確定）

- シナリオ JSON に任意の `depart`（`airportIcao` / `runwayDesignator` / `climbAltitudeFt`、任意 `initialHeadingDeg`）を足す。無ければ今日と同じ。到着既定には付けない。
- `DEPART` 後もフライトプランと VA を保持し、VA 高度到達で `ProcedureVa`／`FlightPlanNav` へ自動移行する（`Resume` は使わない）。`DEP` 射影は `InitialClimb` 中のみ（VA 移行で消えてよい）。
- MSAW: **plain DEPART** は既存どおり廊（5 NM×±1 NM、inclusive・測地イプシロン 0.001 NM）のみ。**DEPART+SID（VA 手戻し pending/完了）** だけが、始端から 8 NM 以内（同じく inclusive）かつエリア MSA 未満で廊外も抑制する。恒久解除（再武装なし）: エリア MSA 到達、半径外、SID 離脱（針路／Direct To／Hold 等）、エリア MSA 未満へのクリア。到着機には武装しない。公式 MSAW 出発 inhibit そのものではない（訓練用の狭い継ぎ）。境界の固定は [20261206-msaw-boundary-tests](../20261206-msaw-boundary-tests/spec.md)。
- DEPART の `climbAltitudeFt` は巡航 9000。VA 700 で水平しない。

## 未解決事項（Unresolved Questions）

- なし（上記で本スライスの選択を閉じた）。
