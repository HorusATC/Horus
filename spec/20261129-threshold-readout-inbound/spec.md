# 進入端残距離は滑走路へ向かう機にだけ出す

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261122-runway-distance-rbl/spec.md](../20261122-runway-distance-rbl/spec.md)、[spec/20261123-frontend-polling-runway/spec.md](../20261123-frontend-polling-runway/spec.md)、[spec/20261129-vamos-runway-depart/spec.md](../20261129-vamos-runway-depart/spec.md)、[spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- **リポジトリ配置**: `spec/20261129-threshold-readout-inbound/spec.md`
- **前提 main**: `bf2172c`（#150 位置ポーリング失敗表示 マージ後）
- **触れないもの**: 位置 API・BFF・滑走路 API のパスと応答形は変えない。`selectClosestCenterlineRunway` の位置のみの選局規則と、Backend MSAW 進入廊は変えない。既定到着サンプル、VAMOS 出発サンプル、DEPART / SID 引き渡し、#147 の高度制約は触らない。速度ポーリングのタイムアウトは本スライスに含めない。

## 概要

データブロックの進入端残距離（例: `16R 0.2NM 0:04`）は、最終進入コース上またはその近傍にいて、その滑走路へ向かっている機のための補助である。main では位置が進入廊に入っていれば針路を見ない。既定の VAMOS 出発サンプルでは、`DEP` が落ちた直後、34L 出発の JAL900 が対向の 16R（および旋回中の 16L・交差の 22）の進入廊に乗り、誤った残距離が出る。

本スライスは、選んだ進入端に対して機体のトラック（なければ針路）が滑走路へ向かっているときにだけ、その行を出す。API は変えない。フロントエンドの表示条件だけを直す。

## 背景・課題

### 優先度 1 の歩き（main `bf2172c`、2026-11-29 14:53–14:59 JST）

クリーンな worktree（`Frontend/node_modules` も `.env.local` も無し）からルート README の `./scripts/dev-up.sh` を実行した。

1. スクリプトが `JAVA_HOME=/home/box/jdk21` を自動検出する。
2. `Frontend/.env.local` を `.env.sample` から作る（`localhost:8080`）。
3. `npm ci`（既知の deprecation 警告のみ。失敗なし）。
4. Backend → Frontend の順に待ち、約 19 秒で `Horus is ready`（14:53:54 開始、14:54:13 準備完了、JST）。
5. ブラウザで [http://localhost:3333](http://localhost:3333) を開く（HTTP 200）。ボタンは「START WITH SAMPLE」と「START VAMOS DEPARTURE SAMPLE」の二つ。
6. 「START WITH SAMPLE」をクリック → `/controller`、`data-aircraft-count=5`。`POSITION DATA LOST` バナーは出ない。到着既定は第一シナリオとして到達できる。

新しいブロッカーは無い。npm の非推奨警告は手順を増やさない。第一シナリオ経路は #148–#150 で短い。残るユーザー可視の誤情報は、同じトップ画面の第二ボタン（VAMOS 出発サンプル）にある。

### 現状（同じ main で VAMOS を 10 倍速で観測）

- `DrawAircraft.thresholdReadoutLine` は `aircraft.initialClimb` のあいだ行を隠す。VA 700 ft で SID に渡すと `initialClimb` は偽になり、`DEP` が消える（MSAW の出発抑制は別フラグで 2500 ft まで続く。#149）。
- 廊判定は `findThresholdDistance` → `selectClosestCenterlineRunway` → `projectOntoApproachCorridor`。沿トラック正かつ左右 1.0 NM 以内なら選ぶ。トラック／針路は見ない。
- `alongTrackNm < 0` なら隠す、という分岐があるが、廊内は既に `alongTrackNm > 0` が条件なので到達しない（#149 レビューどおりデッドコード）。
- 34L 出発（真方位 329.88°）が 16R 進入端を越え、対向の 16R 進入延長（アウトバウンド 329.88°）に入ると、沿トラックは正になる。進入コース 149.88° へ向かってはいない。

実測（JAL900、10 倍速、位置 API + カタログ幾何。スクリーンショット `setup-walk-22/04-vamos-after-handback.png` および `vamos-samples.json`）:

| 局面 | 高度 | 針路 | 選局（出してはいけない行） |
|---|---|---|---|
| `initialClimb` 中（最後） | 709 ft | 329.88° | 廊外（行なし。ここは正しい） |
| 引き渡し直後 | 764 ft | 335.88° | **16L** 0.033 NM（xtk 0.948、inbound ではない） |
| 直後〜旋回初期 | 819–1174 ft | 341–20° | **16R** 0.065–0.691 NM（inbound ではない） |
| 東旋回中 | 1229–2049 ft | 26–106° | **22** または **16L**（いずれも inbound ではない） |
| その後 | ≥2131 ft | 〜106° | 廊外 |

23 / 28 の引き渡し後サンプルが、位置だけ見ると進入端行の対象になる。滑走路へは向かっていない。既定出発サンプルを最初に押した研究者が、誤った残距離を見ることになる。

### 一次資料（なぜ「向かっている到着」に限るか）

残距離行の意味は「進入端（接地点の代用）まで何海里か」であり、出発機が対向延長にいるときの距離ではない。公式システムのコピー表示にはしない。

- **既存 Horus 仕様**: [20261122-runway-distance-rbl](../20261122-runway-distance-rbl/spec.md) は対象を「最終進入コース上またはその近傍にいる到着機」と書き、ルート README も「進入廊内の到着機」と書く。実装は位置の廊判定だけになっており、対向出発を除外できていない。
- **FAA JO 7110.65BB Change 3**（効力 2026-07-09）**5-12-5**（PAR）: ファイナル上で少なくとも毎海里、「その機の接地点からの距離」を知らせる。用語は `(Number of miles) MILES FROM TOUCHDOWN.` 出発機や、進入コースの逆方向に飛ぶ機への残距離通報ではない。
- **EUROCONTROL** *Continuous Descent Approach — Implementation Guidance Information*（2008-05）は、PANS-ATM（Doc 4444）8.6.4.2 d を引用し、`"(callsign) (distance) MILES FROM TOUCHDOWN"` を精密／捜索レーダー進入向けとする。Doc 4444 本文は有償のため、本 spec ではこの引用経路を使う（RBL spec と同じ）。
- したがって、トラックが進入コースへ向かっていない（接近していない）ときに残距離を出すのは、通報手順の対象外である。Horus は PAR 誘導シミュレータではないが、同じ「進入端までの残距離」を出すなら、少なくとも滑走路へ向かっていることを条件にする。

### 課題（Problem Statement）

- 既定の VAMOS 出発サンプルで、SID 引き渡し直後に `16R` / `16L` / `22` の進入端行が出る。研究者は「16R まで 0.1 NM」を、実際の進入残距離と誤読できる。
- `alongTrackNm < 0` のガードは、この失敗を止めない。
- 第一シナリオ（到着既定）自体は短いが、同じトップ画面の出発サンプルに、ユーザー可視の誤情報がある。

### なぜ今か（Motivation）

#149 で VAMOS はワンクリックの滑走路出発になった。#150 で位置途絶は画面に出る。第一経路に新しい摩擦は無い。残る具体的な誤表示がこの進入端行である。フロントエンドの表示条件だけに閉じ、API を触らず、1 PR に収まる。

---

## 方針

### 決定方針（Decision）

1. **進入端行は、選んだ末端に対して機体が滑走路へ向かっているときにだけ出す。** 位置が進入廊に入って `selectClosestCenterlineRunway` が末端を返したあと、機体の地表面トラック（位置 DTO の `vector.track`、無ければ `vector.heading`。指示針路は使わない）と、その末端の `approachCourseHeading` の最小角差が **90° 未満**のときだけ行を出す。90° 以上（横切る・遠ざかる）は出さない。これは沿コース成分が進入端へ向かって正であることに相当する。
2. **選局関数は変えない。** `selectClosestCenterlineRunway` / `findThresholdDistance` / `projectOntoApproachCorridor` は位置だけの規則のままにする。Backend MSAW 進入廊と同じ選局を保つ。トラック条件は残距離**表示**の層（`thresholdReadoutLine`、または `rangeBearing.ts` の表示専用ヘルパ）に置く。
3. **デッドな `alongTrackNm < 0` 分岐は削除する**（またはテストで到達不能と明示して消す）。意図は本スライスのトラック条件が担う。
4. **`initialClimb` 中は今どおり出さない。** 引き渡し後も、トラック条件で対向・交差滑走路の行を出さない。
5. **API は変えない。** 位置・滑走路・速度のパス、ステータス、DTO キーを変えない。新しいフィールドを必須にしない。`vector.track` は既にある（無ければ heading フォールバック、既存の速度ベクトルと同じ）。
6. **サンプルは触らない。** 既定到着 JSON と VAMOS 出発 JSON、DEPART / SID 継ぎ、高度制約判定は範囲外。
7. **速度ポーリングは折り込まない。** 領域が違う（後述）。

### 検討した他案（Alternatives Considered）

| 案 | 内容 | 判断 |
|---|---|---|
| A. 表示層に「トラックが進入コースへ向かう」条件を足す（採用） | 34L 出発の 16R/16L/22 誤表示を止め、16R ファイナルの到着は残す。選局と MSAW は不変。 | 採用。 |
| B. 速度ポーリングにタイムアウト／飛行中ガードを本 PR に折り込む | #150 レビュー: 位置は 5 秒で中断するが、`fetchSimulationSpeed` は待たず積もる。バックエンドハング時に接続プールを埋め得る。ただし位置途絶バナーは既に出る。幾何の誤表示とは領域が違う。 | 折り込まない。次点として残す。 |
| C. 優先度 2 の最大ギャップ（3 海里・後方乱気流間隔、または方位目盛、公示ホールディング／EAT）を先にする | 第一シナリオ経路に新しい摩擦は無いが、既定出発サンプルの誤った残距離は、今見えている具体的な誤りである。間隔変更はドメインが大きく 1 PR を超えやすい。 | 本スライスでは却下。 |
| D. `selectClosestCenterlineRunway` 自体にトラックを入れて MSAW と揃える | MSAW の選局・警報が変わり、Backend 契約と既存テストに波及する。本スライスの問題は表示の誤読であり、警報ロジックではない。 | 却下。 |
| E. VAMOS / 34L / 対向 16R だけを例外で隠す | 旋回中の 16L と 22 を取りこぼす。一般則にならない。 | 却下。 |
| F. `initialClimb` を 2500 ft まで真のままにして行を隠す | #149 は VA 700 ft で横誘導を SID に戻し、`DEP` を落とす設計である。表示のために射影期間を戻すと、ラベルと航法モードがまたずれる。トラック条件の方が正確。 | 却下。 |

### トレードオフ（Trade-offs）

- **メリット**: 既定出発サンプルの誤読が消える。ファイナル上の到着の表示は維持できる。API と MSAW を触らない。
- **デメリット / 受容する制約**: 進入コースから 90° 以上外れた誘導中の機は、廊内でも行が消える。横切りのベクタ中は残距離が出ない（接近していないので、残距離の意味も薄い）。単発の 90° ちょうどは出さない。速度ポーリングの積もりと方位目盛は残る。

---

## 完了条件（Success Criteria）

測定可能であること。次を満たせば完了。実装の関数名はこの限りではない。

1. **対向出発では出さない。** 34L 出発相当の位置（RJTT 16R 進入廊内、沿トラック正、例: 16R 進入端からアウトバウンド約 0.2 NM）で、トラック／針路が約 330°（16R 進入コース 149.88° から 90° 以上）かつ `initialClimb === false` のとき、`thresholdReadoutLine`（または同等）は `null`。16L・22 の廊に乗って東へ旋回している場合も `null`。
2. **ファイナル到着では出す。** 同じ 16R 進入廊内で、トラックが進入コース 149.88° に 90° 未満で一致する機は、従来どおり `16R …NM`（時間は GS 条件を満たせば付く）。16L / 34L / 34R の既存ゴールデン（最寄り中心線）も、インバウンドなら同じ designator を出す。
3. **`initialClimb` 中は出さない。** 今どおり。
4. **選局は位置のみのまま。** `selectClosestCenterlineRunway` / `findThresholdDistance` の既存テストは通る。静的検査（選局実装が一つ、`findThresholdDistance` は委譲のみ）を壊さない。
5. **デッドコードを残さない。** 表示経路に、到達しない `alongTrackNm < 0` だけで隠す分岐を残さない。
6. **API 不変。** 位置・滑走路 API の契約を変えない。Backend のテストをこの目的で増やさない（触らない）。
7. **フロントの検証が落ちるミューテーションを先に書く。** 少なくとも次は、対応するテストが失敗すること。
   - **M1**: トラック条件を削除する（位置が廊内なら行を出す）→ 条件 1 の 34L 出発フィクスチャが失敗する。
   - **M2**: 角差上限を 180° にする、または指示針路だけを見る、など条件を実質無効化する → 同じく条件 1 が失敗する。
   - 到着ゴールデン（条件 2）を消す、または 16R ファイナルで `null` を返す → 条件 2 が失敗する。
8. **Frontend の typecheck / lint / format / jest / build が通る。**
9. **ブラウザ。** トップから「START VAMOS DEPARTURE SAMPLE」→ Controller（および Operator の同じキャンバス）。`DEP` が消えたあと、JAL900 のデータブロックに `16R` / `16L` / `22` の進入端行（`…NM`）が出ない。Controller で、16R（または 34L）ファイナル相当のインバウンド機を置いたときは、従来の `16R …NM`（または該当末端）が見える。位置途絶バナーは通常時出さない。

## 影響範囲

- **変えるもの**: Frontend の進入端行の表示条件（`drawAircraft.ts` の `thresholdReadoutLine`、必要なら `utility/measure/rangeBearing.ts` の表示ヘルパとテスト）。ルート README と `Frontend/README.md` の「進入廊内の到着機」の一文を、トラック条件まで明示する。本 spec。
- **変えないもの**: Backend、位置 API、滑走路 API、MSAW、選局関数の意味、既定サンプル JSON、クイックスタート読込、速度ポーリング、STCA、位置途絶バナー、RBL 測距線そのもの。
- **README**: ルート `README.md`、`Frontend/README.md`。`Backend/README.md` は API を変えないので更新不要（触らない旨を PR に書く）。

## 実装計画

### Phase 1（本 PR）

1. 表示専用の「トラックが進入コースへ向かう」判定を単一の定義源に置く（角差 90° 未満。360° 正規化）。
2. `thresholdReadoutLine` で、選局結果にこの判定を適用する。トラックは `vector.track ?? vector.heading`。`alongTrackNm < 0` の到達不能分岐は削除する。
3. テスト: 条件 1 の 34L 出発フィクスチャ（本調査の 16R 0.17 NM / 針路 347.88° など実測点を使ってよい）、16L/22 の非接近、条件 2 のインバウンドゴールデン、`initialClimb`、選局の既存テスト。M1/M2 が落とすテストであること。
4. README を更新する。
5. ブラウザで VAMOS 引き渡し後と、インバウンド進入の行を確認する。

### 範囲外

- 速度ポーリングの `AbortController` / タイムアウト / 飛行中ガード（#150 レビューの非ブロッキング指摘）。
- 方位目盛、3 海里・後方乱気流間隔、公示ホールディング／EAT、セクター境界（Deferred）。
- MSAW 選局の変更、公式 MILES FROM TOUCHDOWN 手続きの再現、磁方位への変換。
- 既定サンプルの開始位置や SID の変更。

## 検証

- Frontend 単体テスト（上記ミューテーションを殺すもの）と既存の `rangeBearing` / `geometry.repro` / `selectClosestCenterlineRunway.static`。
- `npm` の typecheck、lint、format:check、jest、build。
- ブラウザ: VAMOS 出発サンプル（1 倍または 10 倍）。引き渡し後に対向・交差の進入端行が無いこと。インバウンド機では行があること。
- Backend は実行しなくてよい（変更しない）。回帰のために既存 Backend テストを壊さないことだけを見る。

## 未解決事項（Unresolved Questions）

なし。角差は 90° 未満で固定する。風があるときは `vector.track` を優先する（既存の速度ベクトルと同じフォールバック）。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261122-runway-distance-rbl/spec.md](../20261122-runway-distance-rbl/spec.md)
- [spec/20261123-frontend-polling-runway/spec.md](../20261123-frontend-polling-runway/spec.md)
- [spec/20261129-vamos-runway-depart/spec.md](../20261129-vamos-runway-depart/spec.md)
- [spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
