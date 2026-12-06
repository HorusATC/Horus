# MSAW 進入廊の選択を、重なりでは飛行トラックに揃える

## メタデータ

- **Status**: Implemented
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261122-msaw/spec.md](../20261122-msaw/spec.md)、[spec/20261206-msaw-boundary-tests/spec.md](../20261206-msaw-boundary-tests/spec.md)、[spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- **リポジトリ配置**: `spec/20261206-msaw-heading-aligned-corridor/spec.md`
- **前提 main**: `4a00a9f`（#161 MSAW 境界テスト マージ後）。下記行番号はこの commit のもの。
- **API / カタログ値**: 変えない（警報 DTO の形、区域高度、廊の 10 NM・左右 1.0 NM、進入端 1.0 NM 未満抑制、イプシロン、先読み 45 s）。
- **範囲**: Backend（Uranus）と README / spec 索引。**Frontend の製品コードは変えない**（とくに #162 が触る Controller 右パネル一式）。例外は、新しい本 spec のパスを `selectClosestCenterlineRunway` の静的許可リストへ 1 行足すことだけ（#161 と同じ。`Frontend/utility/measure/rangeBearing.ts` の選択アルゴリズムは変えない）。

## 概要

MSAW の `LOW` フロアと「廊抜け」の `MSA` / `PREDICTED` は、点を含む進入廊のうち **|xtk| が最小**の滑走路を選んでいる。羽田では RWY 16L（真方位 149.88°）と交差する RWY 22（215.01°）の廊が重なる。16L ファイナルを平行に飛び、中心線の左（進入機から見て）0.8 NM、進入端から 1.3–1.7 NM にいる機は、16L の廊に入っているのに |xtk| では RWY 22 が選ばれる。#161 の廊抜け予測は、その 22 を選んだまま 45 s 先を見るため、通常のやや外れた 16L 進入で `MSA` / `PREDICTED` が出る（#161 広域プローブの 7 件。main では出ていなかった）。

本スライスは、**複数の進入廊が点を含むとき、機体の対地トラックが進入コースから 30° 以内の滑走路を優先する**。16L に平行な機は 16L（または同じ方位の 16R）を選び、本当に 22 へ入っている機は 22 を選ぶ。並行の 16L / 16R は方位が同じなので、従来どおり |xtk| 最小で分ける。Frontend の進入端距離の選局は位置のみのままにし、この PR では変えない。1 PR。

## 背景・課題

### 現状（main `4a00a9f`、コードと #161 レビューで確認）

`ClosestCenterlineRunway.selectClosestCenterlineRunway`（`:32–95`）は位置だけを見る。着陸可能な末端のうち、点が廊に入るものについて `|crossTrackNm|` 最小、同値なら `alongTrackNm` が短い方を返す。`MsawDetector.checkApproachCorridor`（`:164–186`）はこれに委譲し、選んだ末端の沿トラックで `LOW` フロアを計算する。#161 は、予測点が廊外かつ区域 MSA 未満なら `MSA` / `PREDICTED` を出し、選んだ進入端の先（沿トラック ≤ 0）または進入端 1.0 NM 未満なら通常着陸として出さない。

カタログ（`Backend/src/main/resources/fix/runways.json`、出典は AIP Japan AD 2.12 の非公式写し / AirBinder AIRAC 2611）:

| 末端 | 進入真方位 | 進入端 |
|---|---|---|
| RJTT 16L | 149.88° | 35.56285278 N, 139.78870556 E |
| RJTT 16R | 149.88° | 35.55624167 N, 139.77171944 E |
| RJTT 22 | 215.01° | 35.56746667 N, 139.77711389 E |

実測（16L 進入端から逆方位 329.88° に沿トラック、進入機の左 59.88° に横偏距。コース差 16L–22 は 65.13°）:

| 16L 沿トラック | 左 0.8 NM のとき現在の選択 | トラック 149.88° なら 30° ゲート後 |
|---|---|---|
| 1.3 NM | 22（\|xtk\| ≈ 0.22 < 16L の 0.80） | 16L |
| 1.5 NM | 22（\|xtk\| ≈ 0.40） | 16L |
| 1.7 NM | 22（\|xtk\| ≈ 0.58） | 16L |
| 3.0 NM 以上 | 16L（22 の廊に入らない） | 16L |
| 中心線または左 0.3 NM | すでに 16L | 16L |

#161 r2 広域プローブ（73,722 件）のうち、RJTT 16L・160–180 kt・左 0.8 NM・平行・1.3–1.7 NM の 7 件が、main では警報なし、PR では `MSA` / `PREDICTED` になった。予測点はどの廊にも入らず、選ばれた 22 の進入端も越えていない。16L を選んでいれば、45 s・160 kt で約 2 NM 進み 16L 進入端の先に出るため、#161 の末端越え抑制がかかり、誤警報は出ない。

Backend README（MSAW 節）は、いま「Frontend の進入端距離と同じ最寄り中心線規則」と書いている。

### 一次資料（廊の重なりと「どの進入を見ているか」）

Horus の `LOW` は区域 MSA ではなく、進入経路上の簡略フロアである（[20261122-msaw](../20261122-msaw/spec.md)）。公式の APM ではないが、進入経路を選ぶときの根拠は次による。

- **EUROCONTROL Guidelines for Approach Path Monitor, GUID-162, Edition 1.0, 2017-01-18, Part III**（[PDF](https://www.eurocontrol.int/sites/default/files/2019-09/ectl-guideline-162-apm-part-iii_1.0_0.pdf)）。参照実装は滑走路ごとに進入経路を定義する。フライトプランに目的滑走路があれば、その経路だけを見る。点が水平領域にあり、**機体の針路が公示進入経路から HEADINGTOL 以内**なら final approach とみなす。例のパラメータでは HEADINGTOL = 35°（HORIZONTALANGLE = 40°）としている。概要: [GUID-162 一覧](https://www.eurocontrol.int/publication/eurocontrol-guidelines-approach-path-monitor-apm)。
- **EUROCONTROL Guidelines for MSAW, GUID-160, Edition 1.0, 2017-01-18, Part I**（[PDF](https://www.eurocontrol.int/sites/default/files/2019-09/ectl-guideline-160-msaw-part-i-1.0.pdf)）。MSAW は地形・障害物への接近を知らせる地上セーフティネットであり、空港近傍の最終進入逸脱は APM に任せることを推奨する。Horus の `LOW` はその進入側の訓練近似である。
- **FAA Order JO 7110.65, Chapter 5 Section 9, 5-9-2 / TBL 5-9-1**（[公式 HTML](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_9.html)）。最終進入コースへの会合は、ゲートまで 2 NM 以上なら通常 **30°**（ヘリは 45°、ゲートまで 2 NM 未満または同時進入 3 本は 20°）。進入に乗っているとみなす方位の上限として、本スライスの訓練値 30° の根拠にする（公式 APM の HEADINGTOL そのものではない）。
- **滑走路配置**: カタログの 16L / 22 は交差する。値の由来は AIP Japan RJTT AD 2.12（EFF 28 NOV 2024；写し / AirBinder AIRAC 2611。公式 in force とは未照合）。ポータル: [AIS JAPAN](https://aisjapan.mlit.go.jp/)。
- **日本の MSAW 表示**: 管制方式基準の低高度警報（`LOW` / `MSA` で手順が違う）および運輸安全委員会 AI2016-3（那覇 RWY18 の進入監視エリアは特定の進入に紐づく）。本スライスは通報用語を変えない。

30° は GUID-162 例の 35° より狭い。16L と 22 のコース差は 65° なので、どちらでも交差滑走路は区別できる。30° は FAA の通常会合上限に合わせ、平行滑走路（16L / 16R は同じ 149.88°）は従来の |xtk| で分ける。

### 課題（Problem Statement）

- 16L に平行で、局地的に 22 の中心線のほうが近いだけの機に、22 の廊抜けとして `MSA` / `PREDICTED` が出る。
- 交差する進入廊で「最寄り中心線だけ」だと、飛んでいる進入と選ぶ進入がずれる。
- 選択を変えると、通常の中心線着陸や 22 への本物の進入、#161 の抑制を壊しやすい（自己チェック 24）。

### なぜ今か（Motivation）

#161 が廊抜け予測を入れたことで、この誤った選択が警報として見えるようになった。優先 2（実機のターミナルレーダーとの差）のうち、既にある MSAW の進入紐づけを直す作業である。Backend に閉じ、#162 の Frontend 右パネルとファイルが重ならない。1 人のクラウドエージェントが、固定した幾何と通常運用の退行テストで完了できる。IAS や速度ポーリングは Frontend、STAR / TOD は運動モデルが大きく、今は選ばない。重複条件（`bearingDiff > 90` と `alongTrack <= 0`）の整理は利用者に見えないので、本 PR には含めない。

---

## 方針

### 決定方針（Decision）

1. **選択に対地トラックを渡す。** `selectClosestCenterlineRunway` に機体の `trackDeg`（`AircraftVector.trackDeg`。無風なら針路と同じ）を渡す。現在位置と 45 s 予測位置の両方で、**同じ現在トラック**を使う。
2. **30° 以内を優先する。** 点を含む着陸可能廊のうち、`smallestHeadingDelta(trackDeg, approachCourseHeading) ≤ APPROACH_COURSE_ALIGNMENT_MAX_DEG`（**30.0、inclusive**）の集合を先に取る。その集合が空でなければ、その中で従来どおり `|xtk|` 最小、同値なら沿トラック短い方。空なら、点を含むすべての廊で同じ従来規則（フォールバック）。
3. **定数は 1 か所。** `ClosestCenterlineRunway`（または MSA カタログ）に `APPROACH_COURSE_ALIGNMENT_MAX_DEG = 30.0` を置く。複製しない。
4. **#161 の境界と抑制は変えない。** 廊 10 NM・左右 1.0 NM・SID 8 NM・DEPART 5 NM は inclusive（ε = 0.001 NM）。進入端抑制は 1.0 NM 未満（排他）。通常着陸の末端越え / 抑制区域は維持する。T-P7 / T-P8 を壊さない。
5. **Frontend の進入端距離は変えない。** `rangeBearing.ts` の `selectClosestCenterlineRunway` は位置のみ・|xtk| 最小のまま。同じ 16L 左 0.8 NM の点では、データブロックの進入端距離が今どおり 22 を示すことがある。それは後続とする。本 spec のパスを、Backend と Frontend の静的許可リストへ足す（製品コードは触らない）。
6. **Controller 右パネルを触らない。** `#162` の対象（`controllerSidePanel`、`instructionMemo`、`flightPlanDisplay`、`app/controller/page.tsx` およびそれらのテスト）の差分は空。

### 検討した他案（Alternatives Considered）

- **案 A: |xtk| 最小のまま、README だけ「交差では 22 が選ばれ得る」と書く**: 誤警報が残る。却下。
- **案 B: フライトプランまたは JOIN FINAL の滑走路だけを見る（GUID-162 の「目的滑走路があればそれだけ」）**: 未割当のベクトル進入が廊を失う。第 1 版はトラック方位で足りる。割り当て滑走路の優先は後続でよい。
- **案 C: HEADINGTOL を 35°（GUID-162 の例）にする**: 16L/22 の区別は同じ。本スライスは FAA 5-9-2 の通常 30° に合わせ、境界を 30.0 で固定する。
- **案 D: Frontend の進入端距離も同じ規則にする**: 利用者には揃う。しかし `rangeBearing.ts` は #151 の表示用で、本依頼は Backend + 文書に閉じる。後続に残す。
- **案 E: 検出器と API の WAKE 一致テスト、または STAR / TOD を先にする**: WAKE はテスト中心。STAR / TOD は運動が大きく、過去にレビューが長引いた。交差廊の誤警報のほうが今は利用者に見える。

### トレードオフ（Trade-offs）

- **メリット**: 16L に平行な機が 22 扱いにならず、#161 後の誤った `MSA` / `PREDICTED` が消える。交差する進入でも、飛んでいるコース側の `LOW` フロアを使う。
- **デメリット / 受容する制約**: 30° は訓練値であり、公式 APM の現地最適化値ではない。トラックがどの進入にも 30° 以内でないときは、従来の |xtk| に戻る。Frontend の進入端表示は、しばらく Backend の MSAW 選択とずれることがある。API は変えない。

---

## 完了条件（Success Criteria）

1. **16L 左偏の平行進入は 16L。** RJTT 16L 進入端から沿トラック 1.3 / 1.5 / 1.7 NM、進入機の左 0.8 NM、トラック 149.88°（平行）、160–180 kt。選択は **16L**（22 ではない）。グライドパス相当またはそれ以上の高度では、`detectAlert` は `MSA` / `PREDICTED` を出さない（16L を選べば末端越え抑制がかかるか、廊内に留まる）。
2. **本当の 22 進入は 22。** 同じ重なり得る空域でも、トラック 215.01°、RWY 22 中心線（および ±0.3 NM）、沿トラック 1.3–3.0 NM では選択は **22**。中心線の通常降下では新しい誤警報を出さない。
3. **30° 境界。** 点が 16L と 22 の両方の廊に入る位置（例: 16L 1.5 NM・左 0.8 NM）で、`smallestHeadingDelta` が **ちょうど 30.0°** なら 16L 側を含む集合に入り 16L を選ぶ。**30.0° をわずかに超える**（例: 30.1°）だけ 16L から外れたトラックは、22 が 30° 以内なら 22、どちらも外なら |xtk| フォールバック（この点では 22）。
4. **平行滑走路。** 16L 中心線・左 0.3 NM・トラック 149.88° は 16L。16L の右 0.8 NM（16R に近い）・同じトラックは、従来どおり |xtk| で 16R（方位ゲートでは 16L と 16R が両方残る）。
5. **通常運用で誤警報を増やさない（自己チェック 24）。** 下の試験表の N 行。とくに 16L / 16R / 22 / 34L の中心線ファイナル（1.3–3 NM、120–180 kt、グライドパス）、#161 の T-P7 / T-P8、進入端 1.0 NM 未満、inclusive 境界（8.0 / 10.0 / 5.0 / 左右 1.0）、GO AROUND と DEPART の既存期待を維持する。**受け入れた挙動差（r1 広域 74,712 件）**は「挙動が変わる点」節に件数つきで書く。
6. **触れないもの。** API、カタログ数値、Frontend 製品コード、Controller 右パネル、`InitialClimbGeometry` の意味、#161 のイプシロン。`git diff --stat origin/main -- Frontend/app Frontend/components Frontend/utility/measure/rangeBearing.ts Backend/src/main/resources Frontend/data aip` が空（許可リストのテスト 1 ファイルと、本 spec / README / 索引だけが文書側の例外）。
7. **README / 索引。** Backend README の MSAW 節（現行の「Frontend と同じ最寄り中心線」）を、**MSAW はトラックが 30° 以内の進入を優先し、なければ |xtk| 最小**と直す。ルート README の MSAW 一文も、進入端距離の「位置のみ・|xtk| 最小」と矛盾しないよう書き分ける。未実装を書かない。`spec/spec.md` の変更履歴に 1 行。必要なら [20261122-msaw](../20261122-msaw/spec.md) の廊選択に同じ 1 文を足す。
8. **品質ゲート。** `cd Backend && ./gradlew spotlessCheck test`。Frontend の許可リストだけ触る場合は `cd Frontend && npm test` の当該テストも通す。`--no-verify` は使わない。PR 本文は必須セクションと、下の試験表（境界 + 通常運用）を満たす。

---

## 試験表（自己チェック 24）

各行は名前付きテストで固定する。選択の行は `selectClosestCenterlineRunway`（または検出結果から読める選択）を直接見る。警報の行は `MsawDetector.detectAlert`（または同等の公開経路）。ちょうど境界の行は公差で「ほぼ 30」にしてはならない。

### 境界・狙いどおりの修正（B）

| ID | 配置（RJTT、カタログ座標） | トラック | 期待 |
|---|---|---|---|
| B1 | 16L 沿トラック 1.3 NM、左 0.8 NM | 149.88° | 選択 **16L**（現在は 22） |
| B2 | 同、1.5 NM、左 0.8 NM | 149.88° | 選択 **16L** |
| B3 | 同、1.7 NM、左 0.8 NM | 149.88° | 選択 **16L** |
| B4 | B2 と同じ位置、160–180 kt、フロア以上（グライドパス相当でよい） | 149.88° 平行 | 警報 **なし**（main の交差滑走路由来 `MSA` / `PREDICTED` を消す） |
| B5 | B2 と同じ位置 | 215.01° | 選択 **22**（22 へ乗っている） |
| B6 | B2 と同じ位置、16L コースからの差が **ちょうど 30.0°**（トラック 119.88° または 179.88° のうち、点が両方の廊に入る側） | 30.0° ちょうど | 16L が集合に入り、規則どおり 16L を選ぶ（22 が 30° 超ならなおさら） |
| B7 | B2 と同じ位置、16L からの差 **30.1°**（22 も 30° 超なら \|xtk\| フォールバックで 22。22 が 30° 以内なら 22） | 30.1° | 16L を選ばない。期待する末端と、30° 集合が空かどうかを断言する |
| B8 | 16L 3.0 NM、左 0.8 NM | 149.88° | 選択 **16L**（いまも 16L。退行防止） |

B6 のトラックは、実装前に `smallestHeadingDelta` が 30.0 ちょうどになる値をテストで固定する。期待末端が 16L にならない組み合わせを選んではならない。

### 通常運用の非退行（N）

| ID | 配置 | 期待（main `4a00a9f` と同じ結果、または上の B で許した変更だけ） |
|---|---|---|
| N1 | 16L 中心線、1.5 NM および 3.0 NM、120–180 kt、グライドパス、トラック 149.88° | 選択 16L。**完全 assert**: 1.5 NM @ 120 kt は `LOW`/`PREDICTED`（main と同種の末端手前フロア）。1.5 @ 150/180 と 3.0 @ 120–180 は **none** |
| N2 | 16L 左 0.3 NM、1.5 NM、平行 | 選択 16L。警報 **none** |
| N3 | 16R 中心線、1.5 / 3.0 NM、トラック 149.88°、グライドパス | 選択 16R。警報 **none** |
| N4 | 22 中心線および左右 0.3 NM、1.5 / 3.0 NM、トラック 215.01°、グライドパス | 選択 22。**完全 assert**: 1.5 NM（中心・±0.3）は `LOW`/`PREDICTED`。3.0 NM は **none** |
| N5 | 34L 中心線、1.5 / 3.0 NM、トラック 329.88°、グライドパス | 選択 34L。警報 **none** |
| N6 | #161 T-P7（RJAA 16R / 34L、1.5 NM、200 kt 水平、予測が末端の 1 NM 超先） | 引き続き警報なし。`isPastSelectedApproachThreshold` が効く |
| N7 | #161 T-P8（RJTT 04、左 0.8 NM、+10°、120 kt、1.6–2.0 NM、予測は廊外かつ抑制区域内） | 引き続き警報なし |
| N8 | 進入端から **0.9 NM**（抑制する）と **ちょうど 1.0 NM**（抑制しない、例: RJAA 16L 方位 305°） | #161 T-S と同じ |
| N9 | 進入廊沿トラック **ちょうど 10.0 NM**（inclusive、LOW 側）と **10.002 NM**（外側） | #161 と同じ |
| N10 | 既存の GO AROUND / DEPART / SID 8.0 inclusive / 出発廊 5.0 inclusive の MSAW テスト | 期待値を変えない |
| N11 | 中心線から 0.8 NM、**外向き 10°** で廊を出るケース（交差しない末端、例: 16R または 04） | #161 どおり `MSA` / `PREDICTED` を維持する（横抜けの早め警報を消さない） |

既存テストの期待を変えるときは、PR の「既存テストの変更」に本 spec の行を引用する。B4 以外で main と警報が違うなら、それが N 行で許されていることを本文に書く。

### 挙動が変わる点（r1 広域プローブ 74,712 件・受け入れ）

PdM 決定: 以下は **受け入れ**。飛んでいる進入のフロアを使うため。main も中心線着陸で末端手前に同種の `LOW`/`PREDICTED` を出す。暗黙にしない。

| 方向 | 件数（LAND グライドパス） | 内容 | 代表テスト |
|---|---|---|---|
| **消える警報** | 26 `MSA`/`PREDICTED`→none、410 `LOW`/`PREDICTED`→none、49 `LOW`/`CURRENT`→none、ほか `LOW`/`CURRENT`→`LOW`/`PREDICTED` 143 | 交差滑走路（例: 22）を `|xtk|` 最小だけで選んでいたための警報。機体は自滑走路の 318 ft/NM グライド上。#161 r2 の RJTT 16L 左 0.8・1.3–1.7 NM・7 件を含む | B4 / `clearedCrossingFalseMsawPredicted` |
| **新しい警報** | **54** none→`LOW`/`PREDICTED` | 主に RJTT 16R off=−0.3/−0.8・機首±10° など。予測点が平行末端の廊内・末端手前 0.5–0.8 NM で、選んだ末端の 300 ft/NM フロアを数 ft 下回る | `acceptedNewLowPredictedOnParallelOffset`（16R 左 0.3・2.5 NM・course−10°） |

LOWGLIDE / LEVELLOW / DESC500 / AWAY / GOAROUND / DEPART / FASTLOW / FLYBY 系は main と同一（広域プローブ）。

### 配線ピン（r1 ブロッカー修正）

| ID | 内容 | 落ちる変異 |
|---|---|---|
| W1 | 予測点の `checkApproachCorridor(..., vector.trackDeg)`。16L 2.5 NM 左 0.8・track=course・heading=course+35°・140 kt グライド → **none**。予測点で track 0 / +180 / heading なら 22 選択 | X19 / X22 / X21 |
| W2 | 現在点は track であり heading ではない。16L 1.5 NM 左 0.8・heading=course+35・track=course・高度が 16L フロア未満かつ 22 フロア超 → `LOW`/`CURRENT`（16L フロア） | X20 |
| D | `smallestHeadingDelta` の一周回り（350↔10=20、±360/720） | X11 / X13 |

---

## 影響範囲

- **変えるもの**: `ClosestCenterlineRunway.java`（トラック引数と 30° 優先）、`MsawDetector.java`（`checkApproachCorridor` に `trackDeg` を渡す）、Backend の MSAW / 選択テスト、Backend README、必要ならルート README の MSAW 一文と `spec/20261122-msaw` の 1 文、`spec/spec.md` 変更履歴、本 spec。静的許可リスト 2 ファイルへ本 spec パスを 1 行ずつ。
- **変えないもの**: Frontend の `rangeBearing.ts` と Controller 右パネル、API、区域カタログの数値、#161 の inclusive / 排他境界、`InitialClimbGeometry`、GO AROUND / DEPART の運動。

---

## 実装計画

### Phase 1

1. `selectClosestCenterlineRunway` に `trackDeg` を追加（またはオーバーロード）。30.0 inclusive の集合を先に取り、空なら従来規則。
2. `MsawDetector` は現在・予測の両方で同じ `vector.trackDeg` を渡す。位置だけ見る古い呼び出しが残らないこと。
3. 試験表 B1–B8 と N1–N11 を書く。B を戻す（30° ゲートを消す、常に |xtk| 最小に戻す）と B1–B4 が失敗することを一度確かめる。N を壊していないことを gradle で確認する。
4. README と索引を、実装した規則に合わせて更新する。許可リストに本 spec を足す。
5. `./gradlew spotlessCheck test` の末尾を PR 本文に貼る。

自己チェック 1–24 のうち、本スライスで特に守るもの:

- 1 / 19: 30° ゲートを外す、常に |xtk| 最小に戻す、トラックを無視する、と新しい定数を別の値（例: 0 や 90）にすると、名前付きテストが落ちること。
- 3 / 24: ちょうど 30.0、30.1、通常の中心線着陸、末端越え、抑制区域。
- 6: Frontend 製品・Controller パネル・カタログ数値の diff が空。
- 7: 既存 MSAW テストの期待を、本表が許す範囲以外で緩めない。
- 10: README は最終ヘッドの実装だけを書く。Frontend の進入端表示を「直した」とは書かない。
- 17: ウィキは Agent Store のみ。
- 22: 生存変異を「既存・範囲外」と書く前に `git diff origin/main` で確認する。

適用外（入力の type=number、矢印キー、ブラウザ確認が必須の UI 変更など）は PR 本文に `N/A: <理由>`。Backend のみなのでブラウザ確認は必須にしない。位置 API の `msawAlert` をユニット / 統合テストで見れば足りる。

---

## 検証

- [ ] 試験表 B1–B8、N1–N11
- [ ] 30° ゲートを消すと B が失敗する
- [ ] `./gradlew spotlessCheck test`
- [ ] 許可リストを更新した場合、当該 Frontend テスト
- [ ] 触れないパスの `git diff --stat` が空

---

## 未解決事項（Unresolved Questions）

なし（採用案は上のとおり）。再検討候補（本 PR の範囲外）:

- Frontend 進入端距離にも同じトラック優先を入れる（同じ 16L 左 0.8 NM 点が 22 のまま表示される）
- JOIN FINAL / 使用滑走路があるとき、その末端をさらに優先する（GUID-162 のフライトプラン利用）
- `isPastSelectedApproachThreshold` の `bearingDiff > 90` と `alongTrack <= 0` の重複、使われていない `isInCorridor` ガードの整理
- 検出器と API の WAKE 一致テスト、STAR 旋回と 2 NM TOD バイアス

---

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261122-msaw/spec.md](../20261122-msaw/spec.md)
- [spec/20261206-msaw-boundary-tests/spec.md](../20261206-msaw-boundary-tests/spec.md)
- [spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- EUROCONTROL GUID-162 Part III (2017-01-18): https://www.eurocontrol.int/sites/default/files/2019-09/ectl-guideline-162-apm-part-iii_1.0_0.pdf
- EUROCONTROL GUID-160 Part I (2017-01-18): https://www.eurocontrol.int/sites/default/files/2019-09/ectl-guideline-160-msaw-part-i-1.0.pdf
- FAA Order JO 7110.65 Chapter 5 Section 9 (5-9-2 / TBL 5-9-1): https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_9.html
- AIS JAPAN (AIP Japan): https://aisjapan.mlit.go.jp/
- 再現の参照: `#161` r2 findings（RJTT 16L 左 0.8 NM・平行・1.3–1.7 NM の 7 件）、`ClosestCenterlineRunway.java` `:32–95`（main `4a00a9f`）
