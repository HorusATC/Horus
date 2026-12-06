# MSAW の境界テストと、 inclusive 半径・予測の穴の修正

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261122-msaw/spec.md](../20261122-msaw/spec.md)、[spec/20261122-initial-climb/spec.md](../20261122-initial-climb/spec.md)、[spec/20261129-vamos-runway-depart/spec.md](../20261129-vamos-runway-depart/spec.md)、[spec/spec.md](../spec.md) フェーズ 4-4、[spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- **リポジトリ配置**: `spec/20261206-msaw-boundary-tests/spec.md`
- **前提 main**: `cb39c3e`（#159 指示入力の拒否ドラフト同期 マージ後）。下記行番号はこの commit のもの。
- **API**: 変えない。エンドポイント・DTO フィールド・既存フィールドの意味は同じ。検出結果は、下記の見つかった不具合を直すときだけ、その境界で変わり得る。
- **並行目標**: Controller 右パネルの重なり解消は Frontend のレイアウトだけを触る。本スライスは Backend に閉じ、`Frontend/app/controller` と Frontend のレイアウトは触らない。

## 概要

MSAW（最低安全高度警報）の簡易版は main にあり、区域 MSA・進入廊の `LOW`・進入端 1.0 NM 未満の抑制・plain DEPART の 5 NM 廊・DEPART+SID の廊外抑制は、既存テストでおおむね動く。しかし README と [20261129-vamos-runway-depart](../20261129-vamos-runway-depart/spec.md) が「完了」と書いている **始端から 8 NM 以内**と **エリア MSA 未満への指示による恒久解除**は、その境界を測るテストが無い。main `cb39c3e` で実測すると、8 NM と進入廊 10 NM の inclusive 上端は、測地計算の丸め（`offsetPointNm(8.0)` の往復が 8.000001 NM）で外側扱いになり、文書の「以内」「最大 10 NM」と食い違う。また、進入廊内でフロア以上でも、45 秒先に廊を出て区域 MSA 未満になる予測は警報されない。

本スライスは、**主張済みの検出規則をテストで固定**し、上記の穴だけを直す。新しい警報種別、公式 MVA、VFR 抑制 UI、音声、Frontend の表示部品は範囲外。1 PR。

## 背景・課題

### 現状（main `cb39c3e`、コードと Gradle で確認）

検出は `MsawDetector`（`:37–67`）が行い、`GET /aircraft/location/all` の `msawAlert` に載せる。カタログは訓練用 `fix/msa-areas.json`（先読み 45 s、進入端抑制 1.0 NM、進入廊幅 1.0 NM・延長 10.0 NM、フロア 300 ft/NM、関東平野 MSA 2,500 ft、RJTT 標高 20 ft、RJAA 標高 140 ft）。公式 MVA / 障害物ではない。

既存テスト（Java 21、`./gradlew test --tests '*Msaw*' --tests '*MsaCatalog*' --tests '*SelectClosestCenterline*'`）は **38 件すべて合格**する。カバーされているもの:

| 領域 | 既存テストが固定していること |
|---|---|
| 区域 MSA | 関東 2,000 ft で `MSA` / `CURRENT`、ちょうど 2,500 ft とそれ以上は出ない、1 ft 下は出る、西山岳 10,000 ft、重なりは高い方、区域外は出ない |
| 先読み MSA | 3,000 ft・−800 fpm で 45 s 後 2,400 ft なら `PREDICTED`（ちょうど 45 s で MSA に着く点は未ピン） |
| 進入廊 `LOW` | 16R 最終 5 NM でフロア（1,520 ft）未満は `LOW` / `CURRENT`、適正 ILS 約 1,600 ft とちょうどフロアは出ない。**`PREDICTED` の `LOW` はテストが無い** |
| 進入端抑制 | 16R 最終 0.9 NM は抑制、2.0 NM は出す（1.1 NM では RWY 22 の 1 NM 円に残る、とコメントあり）。**ちょうど 1.0 NM、および「他末端の円には入っていない 1.0」は未ピン** |
| plain DEPART | 廊内（3 NM）は抑制、廊外（6 NM）は出す。2000 ft 指示で廊外に出ると警報。**ちょうど 5.0 NM は未ピン** |
| DEPART+SID | 到着機には武装しない。手戻し後、始端近く廊外 3 NM・800 ft は抑制。エリア MSA（2,500 ft）到達で恒久解除し、再降下しても再武装しない。針路モードへ離脱すると直ちに解除 |
| 配線 | 位置 API は MSA 未満で `msawAlert` を出し、以上でキーあり・値 `null` |
| カタログ / 中心線 | パラメータと空港・区域、平行滑走路の最寄り中心線（ゴールデン表） |

`isSidDepartureMsawSuppressed`（`MsawDetector.java` `:116–152`）の解除条件は次の 4 つである（README・VAMOS spec `:214` と同じ主張）:

1. 始端からの距離が **8 NM を超える**（定数 `InitialClimbGeometry.MSAW_SID_DEPARTURE_PHASE_RADIUS_NM = 8.0`、`:131`）
2. **指示高度**がエリア MSA 未満（`:141–144`、高度イプシロン 0.5 ft 付き）
3. 現在高度がエリア MSA に達した（`:146–150`）— 既存テストあり
4. 針路 / Direct To / Hold への離脱（`AircraftBase.setNavigationMode`）— 既存テストあり

1 と 2 を、測定した距離・指示高度で直接固定するテストは無い。2 について、既存の「vector heading 250 + descend 1000」は先に `setNavigationMode(HEADING)` しており、指示高度の分岐には到達しない。`setInstructedVector`（`AircraftBase.java` `:984–999`）自体は抑制フラグを消さない。

### 実測した穴（main `cb39c3e`、製品コードを呼んだ探索。探索用テストはリポジトリに残していない）

**（A）8 NM「以内」が測地丸めで外側になる。** RJTT 34L 始端から方位 90° に `offsetPointNm` し、高度 800 ft、DEPART+SID 抑制武装、指示 9,000 ft。

| 指定距離 | 往復で測った距離 | 警報 | 抑制フラグ（detect 後） |
|---|---|---|---|
| 7.9 NM | 7.900001 NM | なし | 残る |
| **8.0 NM** | **8.000001 NM** | **`MSA` / `CURRENT` / 2500** | **消える** |
| 8.1 NM | 8.100001 NM | `MSA` / `CURRENT` / 2500 | 消える |

比較は `distanceNm > 8.0` である。文書は「始端から 8 NM 以内」なので、8.0 NM ちょうど（および往復誤差の 1e-6 NM）は抑制側でなければならない。8.1 NM は解除して警報する。これがテスト未整備のまま残っている本体である。

**（B）進入廊「最大 10 NM」も同じ丸め。** 16R 最終、高度 2,000 ft（5 NM のフロアより上、区域 MSA より下）:

| 指定距離 | 往復距離 | 警報 |
|---|---|---|
| 9.9 NM | 9.900002 NM | `LOW` / `CURRENT`（フロア ≈ 2,990 ft） |
| **10.0 NM** | **10.000002 NM** | **`MSA` / `CURRENT` / 2500**（廊外扱い） |
| 10.1 NM | 10.100002 NM | `MSA` / `CURRENT` / 2500 |

`ClosestCenterlineRunway` `:62` は `alongTrackNm > extensionNm` で除外する。10.0 は inclusive のつもりだが、往復 10.000002 で廊外になり、種別が `LOW` から `MSA` に変わる。plain DEPART の 5 NM 廊（`InitialClimbGeometry.isWithinDepartureCorridor` `:76` / `:85` の `> 5.0`）も同じ形である。

**（C）指示高度が MSA 未満なら解除する、はコードどおり動くが未テスト。** 始端から 3 NM・800 ft、モードは変えず指示だけ変える。

| 指示高度 (ft) | detect 前のフラグ | 警報 | detect 後のフラグ |
|---|---|---|---|
| 9,000 / 2,500 / **2,499.5** | 残る（`setInstructedVector` だけでは消えない） | なし | 残る |
| **2,499** / 2,000 | 残る | `MSA` / `CURRENT` / 2500 | 消える（再武装しない） |

しきい値は `instructedAlt < 2500 - 0.5`。ちょうど MSA とイプシロン内は解除しない。

**（D）進入廊を出て区域 MSA 未満になる予測が落ちる。** 16R 最終 9 NM、2,800 ft（その点のフロア 2,720 ft より上、区域 MSA より上）、針路は進入端から離れる向き、180 kt、−500 fpm。45 s 後の予測高度は **2,425 ft**、進入端距離約 11.29 NM（廊の外、区域 MSA 2,500 未満）。`detectAlert` は **null**。原因は、現在位置が廊内だと `checkApproachFloor`（`:172–196`）だけを見て return し、予測が廊外でも `checkAreaMinimumAltitude` を呼ばないこと。README の「45 s 後の予測高度が区域最低高度未満なら `MSA`」に反する。

ただし、廊内でフロア以上・区域 MSA 未満（例: 5 NM・2,000 ft）に区域 `MSA` を出してはならない。そこは従来どおりフロア判定（`LOW` またはなし）のままにする。

**（E）`PREDICTED` の `LOW` は実装済みで、適切な幾何なら出る。** 例: 16R 最終ちょうど 5 NM・ちょうどフロア 1,520 ft・水平・進入端から離れる針路 150 kt → `LOW` / `PREDICTED`（予測距離 ≈ 6.91 NM のフロア）。既存テストは `CURRENT` の `LOW` だけである。

**（F）進入端抑制 1.0 NM は「未満」（排他）。** これは文書どおりで、丸めバグではない。16R 最終の 1.0 NM 点は他末端（例: RWY 22 が約 0.79 NM）の円に入る。孤立させやすい点として、RJAA 16L から方位 305°・1.0 NM（最短距離 1.000000 NM、最近傍は 16L 自身）では抑制されず、高度 200 ft なら `LOW` が出る。ちょうど 1.0 は抑制しない、0.9 は抑制する、をこの孤立点で固定できる。

既存の「climbing away で警報が消える」テスト（`MsawDetectorTest` `:588–597`）は、名前に反して現在 2,400 ft の `CURRENT` が残ることを見ている。本スライスで直す製品バグではない。名前の訂正は任意。

### 一次資料（範囲の根拠。新機能は足さない）

本スライスは公式装置の再現を増やさない。一次資料は、すでに Horus が主張している「低高度を見落とさない」「抑制範囲を必要以上に広げない」をテストで固定するための定義にだけ使う。

- **国土交通省航空局『航空保安業務処理規程 第５管制業務処理規程』**（JAPA 公開、2026-03 版）: 用語「低高度警報」（LOW = 計器進入経路上、MSA = 進入経路以外の進入管制区、LA = ARTS）、管制方式基準 **(Ⅰ)２(23)** の通報用語 `LOW ALTITUDE WARNING, CHECK YOUR ALTITUDE IMMEDIATELY` / 「低高度警報、直ちに高度を点検してください」。出典: [JAPA PDF（2026-03）](https://www.japa.or.jp/wp-content/uploads/2026/03/c0bc9dbbdfb6437e2c073a0a77617540.pdf)。表示種別と用語は実装済み。本スライスでは変えない。
- **FAA Order JO 7110.65BB Change 3**（発効 2026-07-09）: [2-1-6 Safety Alert](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap2_section_1.html)（MSAW を認識源の一つとする低高度の安全警報）、[5-14-7 Inhibiting MSAW](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_14.html)（VFR / IFR キャンセルの処理抑制、個別 suppress）。Horus は IFR/VFR を区別しない。VFR 抑制や個別 suppress UI は**足さない**（[20261122-msaw](../20261122-msaw/spec.md) の未解決のまま）。
- **FAA Order JO 7210.3EE**（2026-01-22 統合版および Chg 3、2026-07-09）**12-6-7** MSAW and CA: 抑制区域は必要最小に保つ、施設判断の一時 inhibit、公式 GTM の保守。出典: [7210.3EE Basic w Chg 1 and 2](https://www.faa.gov/documentLibrary/media/Order/7210.3EE_Bsc_w_Chg_1_and_2_dtd_1-22-26_Final.pdf)。公式地形図は導入しない。抑制の上端（8 NM・5 NM 廊・10 NM 進入廊）が丸めで広がって警報が消える（または種別が変わる）状態を、テストとイプシロンで止める根拠にする。
- **AIP Japan**（[aisjapan.mlit.go.jp](https://aisjapan.mlit.go.jp/)）: 公式 MVA / MSA の数値は第 1 版どおり使わない。カタログの免責を弱めない。

### 課題（Problem Statement）

- README が完了と書いている 8 NM 半径と「MSA 未満へのクリア」が、境界テストで守られていない。前者は測地丸めで、文書と実際がすでにずれている。
- 進入廊 10 NM（と 5 NM 出発廊）の inclusive 上端も同じずれを持つ。
- 廊を出たあとの区域 MSA 予測が、現在位置が廊内だという理由で落ちる。
- `PREDICTED` の `LOW`、45 s ちょうどで MSA に着く先読み、孤立した 1.0 NM 抑制境界が未固定。

### なぜ今か（Motivation）

所有者の follow-up は「MSAW 8 NM 半径 / MSA 未満許可解除のテスト」を明示している。同時進行のもう一つの目標は Frontend の Controller レイアウトだけを触る。本スライスは Backend の検出に閉じ、衝突しない。検出の主経路は既にテストがあるので、新機能ではなく境界の固定と小さな修正に収まる。

---

## 方針

### 決定方針（Decision）

1. **目標はこのまま MSAW の Backend テスト（と見つかった不具合の修正）にする。** 区域 MSA と `LOW` の主経路、手戻し後の「近くで抑制」「MSA 到達で解除」「針路離脱」は既に強い。だからといって次点（検出器と API の一致、速度ポーリングのタイムアウト、STAR 旋回と TOD バイアス）へ切り替えない。未固定なのは、文書が完了と書いている SID 半径とクリア解除、および実測した inclusive 境界と予測の穴である。

2. **距離の inclusive 上端に、高度と同じ思想のイプシロンを入れる。** 推奨値は **0.001 NM**（約 1.85 m。観測された往復誤差は約 1e-6 NM で、8.002 / 10.002 / 5.002 の「外側」より十分小さい）。次を「境界上およびその内側」とみなす。
   - SID 抑制半径: `distanceNm > 8.0 + ε` のときだけ解除（`MsawDetector` `:131`）
   - 進入廊の沿トラック延長: `alongTrackNm > 10.0 + ε` のときだけ廊外（`ClosestCenterlineRunway` `:62`）。左右幅 1.0 NM も同様に、`|xtk| > 1.0 + ε` のときだけ外
   - 出発廊 5 NM と左右 1.0 NM（`InitialClimbGeometry.isWithinDepartureCorridor`）
   - 進入端抑制 1.0 NM は文書が「未満」なので、**広げない**。`distanceNm < 1.0` のまま（ちょうど 1.0 は抑制しない）

3. **進入廊内でフロア超過でも、予測が廊外かつ区域 MSA 未満なら `MSA` / `PREDICTED` を出す。** `checkApproachFloor` が null のとき即 return しない。現在位置が廊内のあいだ、現在高度に対する区域 `MSA` は出さない（フロア以上の進入を区域 MSA で潰さない）。予測位置が廊内なら、従来どおり予測フロアで `LOW` / `PREDICTED` を判定する。**ただし**予測点が選ばれた進入端より先（沿トラック ≤ 0）または進入端抑制区域に入っているときは、通常の着陸として区域 `MSA` / `PREDICTED` を出さない。

4. **指示高度による解除はコードを変えない。テストだけ足す。** モードを変えず `setInstructedVector` だけで指示を下げ、`detectAlert` を通す。ヘルパーやフラグの直接操作だけで終わらせない。

5. **API・カタログ値・Frontend レイアウトは変えない。** `msawAlert` の形、先読み 45 s、区域ポリゴン、1.0 / 10.0 / 300 ft/NM のカタログ定数は維持する。`Frontend/app/controller`、Operator、レーダー描画、サンプル JSON の diff は空。 Frontend の中心線ヘルパーを本 PR で揃えなくてもよい（差は 1e-6 NM 級の既存近似）。触るなら別 PR。

6. **テストは実測値でピンする。** 「ちょうど X」は、往復距離を先に `assert` してから判定する。`offsetPointNm(..., 8.0)` のように指定 8.0 で測る点が 8.0 ジャストにならないときは、その実測距離を記録し、修正後は抑制側であること（および 8.1 は外側であること）を断言する。期待値を、新しいイプシロン定数自身から作らない。

### 追加するテスト（期待値は main のカタログと上記実測）

いずれも製品の `MsawDetector.detectAlert`（必要なら位置 API）を呼ぶ。座標は `GeodeticUtils.offsetPointNm` と、その点の `calculateHorizontalDistance` で固定する。

**T-R: SID 8 NM 半径（RJTT 34L DEPART+SID、方位 90°、高度 800 ft、指示 9,000 ft、抑制武装済み）**

| ID | 条件 | 期待 |
|---|---|---|
| T-R1 | 指定 7.9 NM（実測 ≈ 7.900001） | 警報なし。抑制は残る |
| T-R2 | 指定 8.0 NM（実測 ≈ 8.000001） | 警報なし。抑制は残る（修正後。修正前は `MSA` / `CURRENT` / 2500 で落ちる） |
| T-R3 | 指定 8.002 NM（実測 ≈ 8.002） | `MSA` / `CURRENT` / `msaFt=2500`。抑制は消え、同じ点では戻らない |
| T-R4 | T-R3 のあと、指定 7.9 NM・800 ft に戻す | 再武装しない。`MSA` / `CURRENT` / 2500 が出る |

半径比較を `>= 8.0` に変える（ちょうど 8.0 を外側にする）、またはイプシロンを外すと T-R2 が失敗すること。外側点は 8.002（0.05 NM イプシロンでは殺せないほど近く）で固定する。

**T-C: MSA 未満への指示（同じ 34L 機体、始端から 3.0 NM・800 ft、航法モードは変えない）**

| ID | 条件 | 期待 |
|---|---|---|
| T-C0 | `setInstructedVector` で指示だけ 2,000 ft にする（まだ `detectAlert` しない） | 抑制フラグは残る |
| T-C1 | 指示 9,000 または **2,500** または **2,499.5** のあと `detectAlert` | 警報なし。抑制は残る |
| T-C2 | 指示 **2,499** または 2,000 のあと `detectAlert` | `MSA` / `CURRENT` / 2500。抑制は消え、再武装しない |
| T-C3 | 位置 API | T-C2 と同じ配置で `GET /aircraft/location/all` の当該機 `msawAlert` が `{ type: "MSA", msaFt: 2500, trigger: "CURRENT" }`。既存フィールドの意味は変わらない |

指示比較の `<` を `<=` にすると T-C1 の 2,499.5 または 2,500 が失敗すること。

**T-P: 先読みの境界と `PREDICTED` の `LOW`**

| ID | 条件 | 期待 |
|---|---|---|
| T-P1 | 関東平野 35.5, 139.5、−800 fpm、45 s。現在 **3,100 ft**（予測ちょうど 2,500.000） | 警報なし |
| T-P2 | 同じ幾何、現在 **3,099 ft**（予測 2,499.000） | `MSA` / `PREDICTED` / 2500 |
| T-P3 | 16R 最終ちょうど 5 NM、高度ちょうどフロア 1,520 ft、垂直速度 0、針路は進入端から離れる向き、150 kt | `LOW` / `PREDICTED`。`msaFt` は予測位置のフロア（実測では予測距離 ≈ 6.91 NM、フロア ≈ 2,092 ft）。値は予測の沿トラックから計算して固定し、適当な定数の焼き写しにしない |
| T-P4 | 16R 最終 9 NM、2,800 ft、針路は進入端から離れる向き、180 kt、−500 fpm（予測高度 2,425 ft、予測距離 ≈ 11.29 NM） | 修正後: `MSA` / `PREDICTED` / 2500。修正前は null で落ちる。現在 2,800 ft・9 NM のまま水平なら、引き続き警報なし |
| T-P5 | 16R 最終 3° パス、130/140/160 kt、1.3–1.9 NM（および LND150: 1.5 NM・497 ft・140 kt・−700 fpm） | 区域 `MSA` / `PREDICTED` は出ない（予測が末端越え／抑制区域） |
| T-P6 | main と同じ `LOW` / `PREDICTED`（例: 130 kt @ 1.6 NM、160 kt @ 2.0 NM） | 種別・トリガは main と同じ `LOW` / `PREDICTED` |
| T-P7 | RJAA 16R/34L、1.5 NM final、200 kt 水平、800 ft と 1500 ft（予測は末端を ~1.04 NM 越え、抑制区域外） | 警報なし。`isPastSelectedApproachThreshold` だけが真。この節を消すと `MSA` / `PREDICTED` |
| T-P8 | RJTT 04、中心線左 0.8 NM・針路 +10°、120 kt、1.6–2.0 NM（予測は廊外かつ抑制区域内、末端越えではない） | 警報なし。`isWithinSuppressionZone(predicted)` だけが真。この節を消すと `MSA` / `PREDICTED` |

T-P4 を入れるとき、5 NM・2,000 ft・水平（フロア 1,520 より上、区域 MSA より下）が **区域 `MSA` を出さない**回帰を必ず残す（既存の適正 ILS テストに加えて明示してよい）。着陸抑制の両節をまとめて外すと T-P5 が失敗する。各節を個別に外すと T-P7 / T-P8 が失敗すること。

**T-E: 進入廊 10 NM と出発廊 5 NM**

| ID | 条件 | 期待 |
|---|---|---|
| T-E1 | 16R 最終、指定 9.9 NM、高度 2,000 ft | `LOW` / `CURRENT`（フロア ≈ 2,990 ft） |
| T-E2 | 指定 10.0 NM（実測 ≈ 10.000002）、高度 2,000 ft | 修正後: `LOW` / `CURRENT`（その点のフロア ≈ 3,020 ft）。修正前は `MSA` / 2500 で落ちる |
| T-E3 | 指定 10.002 NM、高度 2,000 ft | `MSA` / `CURRENT` / 2500（廊外） |
| T-E4 | plain DEPART、滑走路方位に指定 5.0 NM、廊の半幅内、MSA 未満 | 修正後: 抑制（警報なし）。指定 5.002 NM では出す |
| T-E5 | 16R 最終 ~7 NM、中心線から指定 1.0 NM（16R に留まる側）、2,000 ft | `LOW` / `CURRENT`。指定 1.002 NM は `MSA` / 2500 |
| T-E6 | plain DEPART、始端から 3 NM・半幅ちょうど 1.0 NM、MSA 未満 | 抑制。半幅 1.002 NM では出す |

**T-S: 進入端抑制 1.0 NM（排他）**

| ID | 条件 | 期待 |
|---|---|---|
| T-S1 | 他末端の 1.0 NM 円に入らない点。推奨: RJAA 16L から方位 305°、指定 0.9 NM、高度はフロア未満 | 警報なし（抑制） |
| T-S2 | 同じ方位、指定 1.0 NM（実測最短距離 1.000000 NM、最近傍は 16L） | 抑制しない。フロア未満なら `LOW` / `CURRENT` |
| T-S3 | 16R 最終の指定 1.0 NM は、RWY 22 など他末端までの距離が 1.0 未満なら抑制される（マルチ末端の OR）。1.1 NM でも他円に残る点は、既存コメントどおり警報を期待しない |

`< 1.0` を `<= 1.0` にすると T-S2 が失敗すること。抑制半径に 0.001 NM の「以内」イプシロンを誤って足しても失敗すること。

### 検討した他案（Alternatives Considered）

- **案 A: テストだけ書いてコードは触らない。** 却下。指定 8.0 / 10.0 のテストを文書どおり書くと、main のままで失敗する。失敗を隠すために「8.000001 は外側」と期待をずらすのは、README の「以内」を捨てることになる（自己チェック 7）。
- **案 B: 比較を `>= 8.0` にする（ちょうど 8 を外側）。** 却下。文書は以内（inclusive）。
- **案 C: 公式 MVA / AIP ポリゴンや FAA 5-14-7 の VFR 抑制を同時に入れる。** 却下。新機能であり、Horus の第 1 版が明示的に外している。
- **案 D: カバレッジは十分として、検出器と API の一致・WAKE、速度ポーリングのタイムアウト、または STAR 旋回と TOD バイアスへ切り替える。** 却下。主経路のカバレッジは強いが、フォローアップが指している境界が未固定で、実測バグもある。
- **案 E: Frontend の `selectClosestCenterlineRunway` まで同じイプシロンに揃える。** 本スライスでは必須にしない。並行目標とファイルが重ならず、表示差は 1e-6 NM 級。必要なら後続。

### トレードオフ（Trade-offs）

- **メリット**: 文書が完了と書いている抑制の上端とクリア解除が、戻すと落ちるテストで守られる。進入廊を横切って下がる予測が見落とされなくなる。API を増やさない。
- **デメリット / 受容する制約**: 8.0 / 10.0 / 5.0 NM ちょうど（および約 0.001 NM 以内）にいる機体の警報が、修正前と変わることがある。通常のサンプル機の航跡ではまず見えない。カタログは訓練用のまま。音声・個別 suppress・公式地形は入らない。

利用者への見え方: **新しい機能は出さない。** テスト追加が主。利用者に見えるのは、上記境界にいるとき、および進入廊を出て区域 MSA 未満へ向かう予測のときだけ。データブロックのラベル定義や通報用語は変えない。

---

## 完了条件（Success Criteria）

1. **半径。** T-R1–T-R4 が、実測距離付きで合格する。指定 8.0 NM の点は抑制側。8.002 NM は解除して `MSA` / 2500。戻っても再武装しない。T-R2 の往復上限はリテラル（イプシロン定数から作らない）。
2. **クリア解除。** T-C0–T-C3 が合格する。指示 2,499.5 ft では解除せず、2,499 ft では解除して警報する。`setInstructedVector` だけではフラグを消さない。位置 API の配線テストがある。
3. **先読み。** T-P1–T-P8 が合格する。ちょうど MSA に着く 45 s 先読みは出さない。`PREDICTED` の `LOW` がある。廊を出る予測（T-P4）は `MSA` / `PREDICTED` / 2500。通常着陸の短ファイナル（T-P5）は区域 `MSA` / `PREDICTED` を出さない。T-P7 / T-P8 が着陸抑制の各節を個別に固定する。廊内・フロア以上・区域 MSA 未満は区域 `MSA` を出さない。
4. **廊の上端。** T-E1–T-E6 が合格する。指定 10.0 NM・2,000 ft は `LOW`。10.002 NM は `MSA`。plain DEPART の指定 5.0 NM は抑制側、5.002 は外側。進入廊横 1.0 NM と出発半幅 1.0 NM は inclusive。
5. **進入端 1.0 NM。** T-S1–T-S3 が合格する。ちょうど 1.0（他円に入らない点）は抑制しない。0.9 は抑制する。
6. **反証。** 各新しい分岐（半径イプシロンを外す / 8.0 を外側にする、指示の `<` を `<=` にする、廊抜け予測を再び return null にする、着陸抑制の各節を外す、横方向イプシロンを外す、抑制を `<= 1.0` にする）で、上表のどれかが失敗する。PR 本文に `behaviour | how reverted | failing test` を貼る。
7. **既存を緩めない。** 既存 38 件の期待を、本 spec が明示した修正以外の理由で変えない。変更した既存アサーションは PR の「既存テストの変更」に spec 行を引用する。
8. **触れないもの。** `git diff --stat origin/main -- Frontend/app/controller Frontend/app/operator Backend/src/main/resources/fix/msa-areas.json` は空（カタログ値を変えない）。API スキーマと既存位置フィールドの意味は変えない。`UranosAPI.yml` の `msawAlert` 形を変えない。
9. **ドキュメント。** コードを変えたら、ルート README のセーフティネット節と Backend README の MSAW 節に、8 NM / 10 NM / 5 NM が inclusive で測地イプシロン付きであること、廊を出る区域 MSA 予測が出ること、1.0 NM 抑制は未満（排他）であることを、実装した内容だけ書く。未実装を書かない。Frontend README の表示説明は、ラベルや用語を変えないなら無理に触らなくてよい。`spec/20261206-msaw-boundary-tests/spec.md` をリポジトリに置き、実装後 Status を Done にする。`spec/spec.md` の変更履歴に 1 行足す。必要なら [20261122-msaw](../20261122-msaw/spec.md) と [20261129-vamos-runway-depart](../20261129-vamos-runway-depart/spec.md) の該当文を、矛盾しないよう更新する。
10. **ビルド。** 最終ヘッドで `./gradlew spotlessCheck test` が合格し、件数を PR 本文に貼る。Frontend ツリーを触らなければ Frontend のテスト追加は必須ではないが、CI の Frontend ジョブは同じ SHA で合格すること。`--no-verify` は使わない。
11. **ブラウザ。** 本スライスの主完了条件はユニット / 統合テストである。8.000001 NM や廊抜け予測はブラウザで再現しにくい。PdM の確認は、既存の MSAW 表示が壊れていないこと（サンプル機で区域 MSA または `LOW` が従来どおり出ること、または VAMOS 出発で MSA 未満へ指示したとき警報が出ること）で足りる。確認したら結果を PR 本文に貼る。確認していないなら「手動で動作確認した」をチェックしない。

---

## 影響範囲

- **Backend（変えてよい）**: `MsawDetector`（SID 半径比較、廊抜け後の区域予測）、`ClosestCenterlineRunway` の inclusive 上端、`InitialClimbGeometry.isWithinDepartureCorridor` の inclusive 上端、対応するユニット / 統合テスト、Backend README（とコードを変えたときのルート README）、本 spec と `spec/spec.md` の索引。
- **変えないもの**: `Frontend/app/controller` と Frontend のレイアウト、Operator、`msa-areas.json` の数値、位置 API のフィールド集合と既存フィールドの意味、STCA、飛行力学、サンプル JSON、通報用語と Frontend のラベル色。

---

## 実装計画

### Phase 1: 失敗する境界テストを先に書く

1. T-R / T-C / T-P / T-E / T-S を `MsawDetectorTest`（と位置 API が要る T-C3 は `MsawAlertIntegrationTest`）に追加する。座標はカタログの滑走路と `GeodeticUtils` から作る。
2. 修正前に一度走らせ、T-R2・T-E2・T-P4（と T-E4 の指定 5.0 が失敗するならそれ）が main で失敗することを記録する。

### Phase 2: 不具合だけ直す

1. 距離の inclusive 上端に 0.001 NM（または同等の名前付き定数）を入れる。抑制 1.0 NM には適用しない。
2. 廊内でフロア超過のとき、予測が廊外かつ区域 MSA 未満なら `MSA` / `PREDICTED` を返す。廊内の現在高度には区域 `MSA` を出さない。
3. 指示高度の分岐は変えない。

### Phase 3: ドキュメントと検証

1. README と spec 索引を、実装した境界に合わせて更新する。
2. `./gradlew spotlessCheck test` を最終ヘッドで実行し、末尾と件数を PR 本文に貼る。
3. 反証表（完了条件 6）と、触れないパスの `git diff --stat` を本文に貼る。
4. 自己チェック 1–23 のうち、本スライスで特に守るもの: 1 / 3 / 6 / 7 / 10 / 17 / 19 / 20 / 22。入力 UI・矢印キー・type=number・Stryker の Frontend `utility/**` は、Frontend を触らなければ `N/A`。

---

## 検証

- [x] T-R / T-C / T-P（T-P5–T-P8 着陸抑制を含む）/ T-E（T-E5/T-E6 横方向を含む）/ T-S と T-C3 の位置 API
- [x] 修正前に失敗していた T-R2 / T-E2 / T-P4 が、修正後は合格する
- [x] 既存期待を緩めずに Gradle テスト全件合格
- [x] 反証（イプシロン削除、`<`→`<=`、廊抜け予測の削除、着陸抑制の各節削除＝T-P7/T-P8、横方向イプシロン削除、抑制の `<= 1.0`、外側 8.002/10.002/5.002）
- [x] `./gradlew spotlessCheck test`
- [x] 触れないパスの diff が空（`Frontend/app/controller` / Operator / `msa-areas.json`）
- [x] README / spec 索引（着陸抑制・横方向 inclusive を実装どおり記載）

---

## 未解決事項（Unresolved Questions）

本 PR の範囲外（既存の未解決を引き継ぐ）:

- IFR/VFR またはトランスポンダー故障での MSAW 除外（FAA 5-14-7、管制方式基準の対象外機）
- 個別便の suppress UI、音声警報
- 公式 MVA / AIP ポリゴンへの置換、独立した APM
- Frontend 中心線ヘルパーへの同じ距離イプシロンの横展開
- `testClimbingAway` のテスト名が実装と一致していないことの改名（任意）

---

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261122-msaw/spec.md](../20261122-msaw/spec.md)
- [spec/20261129-vamos-runway-depart/spec.md](../20261129-vamos-runway-depart/spec.md)
- [spec/20261122-initial-climb/spec.md](../20261122-initial-climb/spec.md)
- [Backend/README.md](../../Backend/README.md)
- [README.md](../../README.md)
- 国土交通省航空局『航空保安業務処理規程 第５管制業務処理規程』: [JAPA 公開 PDF（2026-03）](https://www.japa.or.jp/wp-content/uploads/2026/03/c0bc9dbbdfb6437e2c073a0a77617540.pdf)（用語「低高度警報」、(Ⅰ)２(23)）
- FAA Order JO 7110.65BB Change 3（発効 2026-07-09）: [2-1-6](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap2_section_1.html)、[5-14-7](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_14.html)、[現行号](https://www.faa.gov/regulations_policies/orders_notices/index.cfm/go/document.current/documentnumber/7110.65)
- FAA Order JO 7210.3EE 12-6-7: [Basic w Chg 1 and 2（2026-01-22）](https://www.faa.gov/documentLibrary/media/Order/7210.3EE_Bsc_w_Chg_1_and_2_dtd_1-22-26_Final.pdf)、[Chg 3（2026-07-09）](https://www.faa.gov/documentLibrary/media/Order/7210.3EE_Chg_3_dtd_7-9-26_Final.pdf)
- AIP Japan: [https://aisjapan.mlit.go.jp/](https://aisjapan.mlit.go.jp/)
