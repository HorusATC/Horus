# 現在の間隔欠如は TCPA に関係なく STCA が警報する

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261129-separation-minimum-indication/spec.md](../20261129-separation-minimum-indication/spec.md)、[spec/20261017-terminal-separation-wake/spec.md](../20261017-terminal-separation-wake/spec.md)、[spec/20260509-phase4-conflict-pair-ui-alerts/spec.md](../20260509-phase4-conflict-pair-ui-alerts/spec.md)
- **リポジトリ配置**: `spec/20261129-stca-current-violation/spec.md`
- **前提 main**: `7bf78e0`（#152 適用水平基準の表示 マージ後）
- **API**: 現在の間隔欠如を既存の予測フラグと区別して返すため、コンフリクト DTO にフィールドを**加算**する（後述。パスと既存フィールドの意味は変えない）。
- **触れないもの**: 既定到着サンプル、VAMOS 出発サンプル、位置 API、適用海里の表そのもの、MSAW、進入端行。予測警報（有限で非負の TCPA に基づく CPA 予測）の条件は変えない。運用使用を主張しない。

## 概要

2 機が同じ速度で平行に飛び、現在の水平距離がターミナル最低（3 NM）を下回り、高度帯も重なっていても、相対速度がほぼゼロだと最接近時刻（TCPA）が無限大になり、STCA は間隔欠如の予測も Sep 警報も出さない。危険度は半分にされ、アラートは SAFE になる。すれ違ったあと（TCPA < 0）でも、まだ最低基準の内側にいるペアは同様に予測されず、危険度減衰で SAFE のままになり得る。

本スライスは、**現在の水平・垂直隔離を TCPA に関係なく常に評価**し、現在の欠如があれば警報する。有限・非負の TCPA に基づく予測警報は、それ以外では変えない。Horus はシミュレータであり、公式 STCA の再現ではない。

## 背景・課題

### 現状（main `7bf78e0` で最小再現して確認）

`ConflictDetector.calculateCPA` は相対速度の大きさ（水平 m/s と垂直 ft/s を同一ノルムに入れている）が `EPSILON`（0.1 m/s、コメントでは約 0.2 kt）未満なら `timeToClosest = POSITIVE_INFINITY` とし、CPA 距離には現在位置を入れる。`predictSeparationViolation` は TCPA が無限大または負なら **必ず false** を返す。`ConflictAlertService.getSeparationViolationAlerts` と統計の `separationViolationCount`、Frontend の違反バナーはすべて **`isConflictPredicted()` だけ**を見る。

`RiskAssessment.isSeparationViolation()` は **CPA 距離**（現在距離ではない）と適用海里・1000 ft を比べる。平行同速では CPA＝現在なので、このメソッド自体は真になり得る。しかし API / Sep / バナーはそれを使わない。

最小再現（RJTT 暫定サイト付近、B738 同士、同高度 5000 ft、針路 090、250 kt、ウェイク無し、適用 3.0 NM TERMINAL。2026-11-29 JST、main `7bf78e0`）:

| ケース | 現在水平 | TCPA | `conflictPredicted` | `isSeparationViolation`（CPA 基準） | risk | alert |
|---|---|---|---|---|---|---|
| 平行同速、間隔 2.805 NM | 2.805 NM / 0 ft | `Infinity` | **false** | true | 12.600 | **SAFE** |
| 交差後、まだ 2.835 NM（TCPA −6.5 s） | 2.835 NM / 0 ft | −6.49 s | **false** | true（CPA は 2.762 NM） | 28.675 | **SAFE** |
| 同上、より過去の CPA（e=0.50 NM） | 2.805 NM / 0 ft | −16.3 s | **false** | true（CPA 2.306 NM） | 17.624 | **SAFE** |

平行経路の危険度は `currentRisk * 0.5` のため、2.805 NM・同高度でも 12.6 で SAFE（閾値 30）。`calculateAllConflicts` には risk > 0 のため載るが、選択パネルに出ても Sep もバナーも出ない。

### 関連ケース

**(1) 現在は最低基準の内側だが発散（TCPA < 0）**

上表のとおり、現在 2.8 NM でも `conflictPredicted` は false、alert は SAFE。`isSeparationViolation()` は CPA（過去の最接近）が基準内なら真になるが、API は見ない。したがって **現在の欠如は警報されない**。

逆に、すでに現在隔離は十分だが、過去の CPA が基準内だったペアでは、`isSeparationViolation()` が真のまま残る（誤った「現在違反」フラグ）。#152 の 5 到着 40 分リプレイ（2400 s、4545 行）では、`pred=false` かつ `viol=true` が 95 行あり、すべて TCPA 負（例: t=338 の JAL202–SKY303、TCPA −460 s、CPA 水平 3.70 NM / 垂直 951 ft、req 5.0、risk ≈ 0.002、SAFE）。Sep 経路はこれらを出していない。本スライスは、これらを新たに警報してはならない（現在隔離が基準外なら現在違反にしない）。

**(2) 相対速度がほぼゼロの数値不安定**

同じ 2.805 NM 平行幾何で、一方の対地速度だけをわずかに変えた:

| ΔGS | TCPA | pred | CPA 基準 viol | risk |
|---|---|---|---|---|
| 0.00–0.19 kt | `Infinity`（EPSILON 未満） | false | true | 12.600 SAFE |
| 0.20 kt 以上 | 約 `−3e-12` s（事実上 CPA 直近、わずかに負） | false | true | **37.800**（WHITE） |

0.19 kt と 0.20 kt の境で、平行用の 50% 割引が外れ、危険度が不連続に跳ねる。どちらも現在は 3 NM 未満なのに、前者は SAFE、後者は WHITE。針路 ±0.02°（相対速度がまだ EPSILON 未満）は無限大側のまま。現在隔離の判定は TCPA / EPSILON に依存させてはならない。リスク式の不連続そのものの再設計は必須にしないが、EPSILON の上下どちらでも、現在欠如は警報され、risk は NaN / Inf にしない。

#152 の 40 分リプレイに TCPA 無限大の行は無かった（0 / 4545）。既定サンプルだけではこの欠陥は見えにくい。

### 一次資料（なぜ現在の欠如も出すか）

Horus は公式 STCA のコピーではない。根拠は「現在の侵害も、予測も、警報対象である」という公開仕様の原則に限る。

- **ICAO Doc 4444 (PANS-ATM) 15.7.2**（Short-term conflict alert）。本文は有償。EUROCONTROL Specification for STCA（SPEC-0108、Edition 1.0、2007-11-22）は改版 0.7 で ICAO ANC の決定に整合したと記し、STCA を「間隔の最低基準に対する **potential or actual infringement**（起こり得る、または実際の侵害）を適時に警報する地上安全ネット」と定義する（緒言および用語）。
- 同仕様の **alert** は「existing or pending situation（現に存在する、または差し迫った状況）の表示」。
- **STCA-05**: 警報が出たら、管制官は遅滞なく状況を評価し、必要なら適用最低基準が **infringed されない、または restored される**よう措置する（すでに欠如している場合を含む）。
- **STCA-14**: 「STCA shall continue to provide alert(s) as long as the alert conditions exist.」（条件があるあいだ警報を継続する）。平行同速で欠如が続くのに TCPA 無限大を理由に出さないのは、この継続要件にも反する。

したがって、予測だけを見て現在の欠如を落とすのは、STCA の訓練モデルとして不足である。

### 課題（Problem Statement）

- 平行同速（および相対速度 ≈ 0）で、すでに 3 NM / 1000 ft を割っていても、Sep もバナーも赤/白コンフリクトも出ない。
- 発散中でも、まだ基準内にいるペアが同様に黙る。
- `isSeparationViolation()` は CPA 距離を見ており、「現在の欠如」の定義源になっていない。API もそれを使っていない。

### なぜ今か（Motivation）

#152 で適用海里は画面に出るようになった。残る穴は、その海里をすでに割っているのに TCPA 不定・負だと警報しないことである。ドメインの現在距離計算は既にあり、判定と API / UI の配線を直す 1 PR に収まる。

---

## 方針

### 決定方針（Decision）

1. **現在の隔離を常に評価する。** 現在の水平距離（測地）が適用海里未満、かつ現在の垂直距離が 1000 ft 未満なら、**現在の間隔欠如**とする。TCPA が無限大、負、ゼロ近傍、または `EPSILON` のどちら側でも、この判定は CPA 時刻に依存しない。
2. **予測警報は変えない。** `predictSeparationViolation`（有限かつ `0 <= TCPA <= MAX_PREDICTION_TIME` で、CPA の水平・垂直が同時に基準未満）の意味は維持する。`conflictPredicted` の既存セマンティクスを広げて現在欠如を載せない。
3. **API は加算する。** `ConflictAlertDto` に現在欠如の真偽を加算する（名前は実装に任せる。例: `currentSeparationViolation`）。既存キー（`conflictPredicted` を含む）の意味・パスは変えない。`isSeparationViolation()` を現在距離基準に直すか、新しい現在フラグを定義源にするかは実装に任せるが、**CPA だけを見て「現在違反」と言ってはならない**。過去の CPA が基準内でも、現在が基準外なら現在欠如は偽。
4. **Sep と画面は、現在欠如または予測のどちらでも警報する。** `getSeparationViolationAlerts` と `separationViolationCount`、Frontend の違反バナー / Sep 表示は、加算フィールド（または現在 ∨ 予測）を見る。選択機ペア行は、現在欠如ならそれが分かる文言を出す（例: `CURRENT` と実距離 / 要距離）。現在欠如だけのとき、アラートレベルを SAFE のままにしない（少なくとも WHITE。公式の CST/STCA 色のコピーはしない）。平行用の 50% 割引やすれ違い減衰が、現在欠如を SAFE に落としてはならない。
5. **予測だけのケースの危険度式は、必須としては変えない。** 現在欠如が無いペアの risk / alert / `conflictPredicted` は、回帰で main と一致させる。
6. **運用使用を主張しない。** README に、訓練用の安全ネット近似であること、公式 STCA ではないことを書く。画面に恒常の運用警告バナーは出さない。

### 検討した他案（Alternatives Considered）

| 案 | 内容 | 判断 |
|---|---|---|
| A. 現在隔離を独立に評価し、予測フラグは変えず、Sep は現在∨予測（採用） | 欠陥を閉じ、既存の予測契約と #152 の DTO を壊さない。 | 採用。 |
| B. `conflictPredicted` を「現在または予測」に再定義する | フィールド名と SemVer 的な意味が変わり、予測だけの回帰が読みにくい。 | 却下。 |
| C. TCPA 無限大のときだけ特別扱いする | 発散中（TCPA < 0）でまだ基準内の欠如を取りこぼす。EPSILON 直上も残る。 | 却下。 |
| D. 相対速度 EPSILON だけを小さくする | 閾値の飛びは残る。同速の平行は永遠に無限大のまま。 | 却下。 |
| E. 危険度式全体を作り直す | 予測側の数値まで変わり、40 分リプレイの一致条件を壊しやすい。 | 本スライスではしない。 |

### トレードオフ（Trade-offs）

- **メリット**: すでに欠如している平行・発散中ペアが画面で分かる。TCPA の不定や符号に左右されない。
- **デメリット / 受容する制約**: DTO にフィールドが足る（加算）。EPSILON 境の risk 不連続は残り得る（両方とも現在警報は出す）。公式の look-ahead 時間や抑制空域は実装しない。垂直速度を ft/s のまま水平 m/s と同一ノルムに足している点は、本スライスの必須修正にしない（現在判定は相対速度を使わない）。

---

## 完了条件（Success Criteria）

1. **平行同速。** ターミナル 40 NM 内、同高度、適用 3.0 NM、現在約 2.8 NM、同一針路・同一対地速度の Medium 同士は、TCPA が無限大でも現在欠如が真、`conflictPredicted` は偽のまま、Sep / 違反 API / アラート（SAFE でない）に出る。
2. **発散中だが現在は基準内。** 現在水平が適用海里未満、垂直 1000 ft 未満、TCPA < 0 のペアは、現在欠如が真、`conflictPredicted` は偽のまま、同様に警報される。
3. **発散して現在は基準外。** 現在隔離が基準以上で、過去の CPA だけが基準内のペアは、現在欠如が偽。新たに Sep に出さない。`conflictPredicted` も偽のまま。
4. **相対速度ほぼゼロ。** 条件 1 と同じ幾何で、対地速度差が EPSILON 未満（0.19 kt 以下）と直上（0.20 kt 以上）の両方で、現在欠如が真。risk は有限で NaN / Inf でない。`conflictPredicted` は、既存の予測定義（非負の有限 TCPA）に従う。
5. **予測は不変。** 接近中（`0 <= TCPA <= 300`）で CPA が基準内のペアの `conflictPredicted` と、現在欠如が無いペアの予測結果は、main と同じ条件で真偽が変わらない。
6. **回帰。** 195 件スイープ（高度制約、`AltitudeConstraintSweep`）の出力は main `7bf78e0` とバイト一致（飛行を変えない）。5 到着 40 分コンフリクトリプレイ（`pr152-tools` のプローブと同等、1 s 刻み 2400 s）は、**新しく現在欠如として立った行を除き** main と一致する。PR はその新規行（時刻・ペア・現在/CPA 距離・TCPA・pred / 現在フラグ）を列挙する。新規がゼロなら、その旨を書く。
7. **ミューテーションで落ちるテスト。**
   - **M1**: 現在欠如を Sep / DTO / 予測以外の経路に出さない（TCPA 無限大なら何も警報しない）→ 条件 1 が失敗する。
   - **M2**: 「現在違反」が CPA 距離のまま、または TCPA ≥ 0 のときだけ現在を見る → 条件 2 または 3 が失敗する。
   - **M3**: EPSILON 直上（微小な ΔGS）だけ現在欠如を落とす → 条件 4 が失敗する。
   - **M4**: `conflictPredicted` を無限大または負の TCPA でも真にする、あるいは接近中の予測条件を変える → 条件 5 または予測回帰が失敗する。
   - **M5**: 現在欠如なのに alert が SAFE のまま、またはバナー / Sep カウントがゼロのまま → 条件 1 の画面 / 統計テストが失敗する。
8. **Frontend の typecheck / lint / format / jest / build が通る。** Backend は spotless と、コンフリクト・クイックスタート関連を含むテストが通る。
9. **ブラウザ。** Controller（および同じバナーを持つ Operator）で、条件 1 相当の 2 機（フライトプラン等で、RJTT 近傍に B738 を 2.8 NM 横並び・同針路同速同高度）を置き、Sep が 0 より増え、違反表示またはペア行に現在欠如と要距離が見える。既定の到着サンプルを通常どおり開始したとき、位置途絶バナーは出ない。公式運用という文言は出さない。

## 影響範囲

- **変えるもの**: `ConflictDetector` の現在隔離評価と、現在欠如時のアラート下限、`RiskAssessment` の現在フラグ（または `isSeparationViolation` の定義源）、`ConflictAlertDto` / `toDto`、`getSeparationViolationAlerts` と統計カウント、Frontend の conflict 型・バナー / Sep / ペア行、テスト、README、本 spec。
- **変えないもの**: 位置 API、適用海里の表と kind、既定サンプル JSON、予測関数の条件（現在フラグを足す以外）、MSAW、クイックスタートの飛行。
- **README**: ルート、`Backend/README.md`、`Frontend/README.md`。

## 実装計画

### Phase 1（本 PR）

1. 現在隔離の定義源を単一にし、テスト（条件 1–4、M1–M3）を先に書く。
2. DTO 加算、サービスと統計を現在∨予測にする。`conflictPredicted` のテストは維持（M4）。
3. 現在欠如時に SAFE で終わらないよう、アラート下限（必要なら risk 下限）を付ける。予測だけの式は触らない。
4. Frontend の型・バナー・Sep・ペア行を更新する。
5. 195 スイープと 40 分リプレイを main と比較し、新規行を PR に列挙する。
6. README を更新し、ブラウザで条件 1 を確認する。

### 範囲外

- 危険度式全体の再設計、EPSILON 値の変更、相対速度の単位混在（m/s と ft/s）の解消。
- 公式 STCA の 2 分 look-ahead、空域抑制、音声、ACAS 連携。
- RECAT-JP、2.5 NM ファイナル。
- 既定サンプルの機種・位置の変更。

## 検証

- Backend 単体: 平行同速、発散中かつ基準内、発散済み基準外、EPSILON 上下。既存の ConflictDetector / ConflictAlertService / #152 の DTO テスト。クイックスタート到着・出発ガード。
- 195 スイープのバイト一致。40 分リプレイの差分は新規現在欠如行のみ。PR 本文にその行を書く。
- Frontend jest（バナー / Sep / ペア書式）と typecheck / lint / format / build。
- ブラウザ: 条件 1 の 2 機。スクリーンショットを残す。
- ミューテーション M1–M5 がテストを落とすこと。

## 未解決事項（Unresolved Questions）

なし。現在欠如のアラート下限は WHITE 以上とする。RED にするか否か（例: すでに大きく割っているとき）は実装の判断でよいが、SAFE は不可。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-separation-minimum-indication/spec.md](../20261129-separation-minimum-indication/spec.md)
- ICAO Doc 4444 15.7.2（STCA、本文は有償）
- EUROCONTROL Specification for Short Term Conflict Alert, SPEC-0108, Edition 1.0（2007-11-22）: 定義（potential or actual infringement）、STCA-05、STCA-14
- 再現の参照: `/workspace/horus-verify-artifacts/pr152-findings.txt`、`pr152-tools/`（40 分プローブ）
