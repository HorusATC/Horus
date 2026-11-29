# 既定クイックスタートで UNABLE ALT を出さない

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261123-star-quickstart-scenario/spec.md](../20261123-star-quickstart-scenario/spec.md)（既定到着サンプル、#140 系）、[spec/20261123-altitude-constraints/spec.md](../20261123-altitude-constraints/spec.md)（#147, `3b30461`）、[spec/20261121-one-command-quickstart/spec.md](../20261121-one-command-quickstart/spec.md)、[spec/20261122-local-quickstart/spec.md](../20261122-local-quickstart/spec.md)、[spec/20261123-sid-star-slice2/spec.md](../20261123-sid-star-slice2/spec.md)（VAMOS 出発サンプル）
- **リポジトリ配置**: `spec/20261129-quickstart-no-unable-alt/spec.md`
- **前提 main**: `3b30461`（#147 高度制約先読み マージ後）
- **セットアップ歩行**: 2026-11-29、Asia/Tokyo。クリーンな worktree（`node_modules` / `.env.local` なし、`JAVA_HOME` 未設定、`java` は PATH に無い）。証拠: `/workspace/horus-ops/setup-walk/`（ランディング、到着サンプル、VAMOS 出発のスクリーンショットと `walk-notes.txt`）
- **触れないもの**: #147 の到達判定・上昇率上限・先読み誘導は緩めない、隠さない。VAMOS 出発サンプル、`DEPART` API、手続き外機の運動、位置 API の既存キーは、本目標が明示しない限り変えない。出典一行は従来どおり。UI バナーで「運航に使えない」とは出さない。

## 概要

研究者が README の最短経路（`./scripts/dev-up.sh` → ブラウザで [http://localhost:3333](http://localhost:3333) → 「**START WITH SAMPLE (サンプルで始める)**」）で最初のシナリオを開いたとき、レーダーに **UNABLE ALT** が出てはならない。

#147 のあとの main `3b30461` を、クリーンな状態から実際に起動して歩くと、起動そのものは 4 ステップで到達できる。しかし既定到着サンプルの JAL505（`GODIN2A`、開始 20000 ft）は、公示の CHIPS at-or-below 13000 ft と COLOR at-or-below 11000 ft に、機種上限 1640 ft/min では物理的に届かない。位置 API は `unreachableAltitudeConstraints: ["CHIPS","COLOR"]` を返し、開始直後のレーダーラベルに `UNABLE ALT` が出る。フラグ自体は #147 として正しい。壊れているのは、最初の訓練絵が「届かない機」で始まることである。

本スライスは、既定到着サンプルの開始状態（必要なら JAL505 の手続き選択だけ）を、現行の到達判定で全制約が届くように直す。誘導を弱めたり、フラグを隠したりはしない。既存の 10 分 STCA / MSAW ガードは緑のまま残し、同じ 10 分で UNABLE が 0 であることを足す。

## 背景・課題

### セットアップ歩行の結果（優先度 1）

ローカル経路（README の第一案内。Docker 不要）を、main `3b30461` のクリーン worktree で実行した。`JAVA_HOME` は未設定、`java` は PATH に無く、`~/jdk21` のみがある状態。Node.js は v24.22.1（18+ 要件は満たす）。Docker はこの箱に無く、compose 経路は実行できなかった（ファイル上の摩擦は後述）。

| ステップ | 操作 | 結果 |
|---|---|---|
| 前提 | Java 21 と Node 18+ | スクリプトが `~/jdk21` を自動検出。README の案内どおり。 |
| 1 | `git clone`（本歩行は同等のクリーン worktree） | 成功。 |
| 2 | `./scripts/dev-up.sh` | `Frontend/.env.local` を `.env.sample` から自動生成。`npm ci`。Backend / Frontend を起動し、`http://localhost:8080/docs.html` と `http://localhost:3333/` を待つ。この箱では Gradle キャッシュありで **約 25 秒**で "Horus is ready" と、サンプルボタンを押す指示を表示。初回マシンでは依存取得で更に待つ。 |
| 3 | ブラウザで `http://localhost:3333` | 200、約 0.9 秒。主ボタンは「START WITH SAMPLE」。 |
| 4 | 「START WITH SAMPLE」をクリック | 約 1.2 秒で `/controller`。到着 5 機が描画され、シミュレーションは既に開始。追加の手続き割当は不要。 |

**残った、最初のシナリオにおける目に見える摩擦:**

1. **（本目標）** 開始直後から JAL505 のラベルに `UNABLE ALT` が出る（`setup-walk/02-controller-sample.png`）。STCA は R 0 · W 0。ATIS は RWY 34L で揃っている。
2. 第二ボタン「START VAMOS DEPARTURE SAMPLE」は、滑走路からの離陸ではなく、TT502 付近の **4000 ft** を 250 kt / 上昇中で開始する（`initialClimb` は false、`DEP` ラベルなし）。`DEPART` API は既にあるが、このサンプルは使っていない（`setup-walk/03-vamos-departure.png`）。
3. 位置ポーリングが失敗しても、#144 / draft-15 どおり最後の機リストは残るが、**画面上の障害表示は無い**（`console.error` のみ）。バックエンドが止まったとき、機が凍って見える。
4. ランディングには「CONTROLLER」への直接リンクもある。サンプルを踏まずに開くと空のレーダーになる（README はサンプルボタンを第一に書いてある）。
5. ルート README の出典一行が連続して二度ある。Operator カードの短い説明には `DEPART` が無い（Frontend README の役割表にはある）。`npm ci` は非推奨パッケージと audit の警告を出すが、起動は止まらない。

Docker 代替経路は未実行。`docker-compose.yml` の Backend ヘルスチェックは `curl -f http://localhost:8080/docs.html` だが、`Backend/Dockerfile` の実行段は `eclipse-temurin:21-jre-jammy` で **curl を入れてない**。`depends_on: condition: service_healthy` のため、イメージに curl が無ければ Frontend が起かない可能性が高い。これは優先度 1 の摩擦候補だが、本歩行では再現確認できておらず、上の UNABLE ALT より後に置く。

### 現状（main `3b30461`）

- 既定サンプルは `Frontend/data/quickstart-arrival-sample.json`。5 機はいずれも RNAV STAR 付き（`OSHIMA1A` / `AKSEL1K` / `AROSA2C` / `AKSEL2C` / `GODIN2A`）。JAL505 は `GODIN2A`、開始座標は GODIN（IF）、高度 **20000 ft**、対地速度 270 kt、巡航 20000 ft、針路 189°。
- `GODIN2A` の次制約は CHIPS `AT_OR_BELOW` 13000（公示距離 11.8 NM、真針路 189.1°）、その次が COLOR `AT_OR_BELOW` 11000（11.7 NM）。
- 民間機の降下率上限は 1640 ft/min のまま（#147 で上げていない）。20000 ft から 13000 ft まで 7000 ft 落とすと 256 秒、270 kt では **19.2 NM** 要る。開始点から CHIPS までは **11.8 NM** しかない。COLOR も 20000→11000 で 24.7 NM 相当に対し大圏 23.5 NM。到達不能フラグは性能モデルどおり正しい。
- `QuickstartStarScenarioIntegrationTest` は 600 秒の STCA / MSAW が空であることを断言するが、**`unreachableAltitudeConstraints` は見ていない**。#147 はサンプル JSON をバイト単位で変えず、このギャップを残した。
- VAMOS 出発サンプルは別ボタンのまま。到着既定には含めない、という既存方針は維持する。

### 課題（Problem Statement）

- 最短セットアップの到達先が、公示高度制約を満たせない機のレーダー画である。研究者はサンプルまたはシミュレータが壊れていると読む。
- 10 分ガードは間隔と MSAW しか見ていないため、この回帰を止められない。

### なぜ今か（Motivation）

優先度 1 は「最初のシナリオまでをできるだけ少ない手順で」。手順数は既に十分短い（前提ツールのあと 2 コマンド + 1 クリック）。残っている具体的な摩擦は、その 1 クリックの結果が UNABLE ALT を見せることである。出発サンプルの滑走路離陸やポーリング障害表示、Docker ヘルスチェック、#147 の TOD バイアス精密化は、この最初の絵より後でよい。

---

## 方針

### 決定方針（Decision）

1. **直すのは既定到着サンプルの開始状態（必要なら JAL505 の STAR 選択だけ）である。** #147 の到達判定、1640 ft/min 上限、先読み TOD、`UNABLE ALT` 表示ロジックは変えない。届かない制約を「出さない」ためにフラグを抑えたり、許容を広げたりしない。
2. **到達の正は本番と同じ関数である。** 大圏距離の手計算だけでなく、実装が使う経路・速度プロファイル・初回 fly-by 通過点・通過許容帯（at-or-below は 50 ft 片側）で、spawn 時点からパス上の全公示制約が到達可能であること。JAL505 については少なくとも CHIPS 13000- と COLOR 11000-、および後続の COACH / EDDIE の AT 8000 が、変更後の開始高度・速度で届くこと。
3. **変更の第一候補は JAL505 の開始高度（および必要なら巡航高度・対地速度）を下げること。** GODIN（IF）の座標と針路は維持してよい。開始を手続きの IF より手前へ発明して延ばさない。1640 ft/min・270 kt・11.8 NM では、バイアス無しでも約 4300 ft しか落とせない（20000 ft 開始は不可）。2 NM の AT_OR_BELOW TOD バイアスが本番判定に残っているなら、それに合わせて更に低くする。他機との垂直間隔 1,000 ft を保つ（SKY303 は 17000、ANA404 は 16000 など）。
4. **下げだけでは 10 分ガード（STCA / MSAW が空）を守れないときだけ、JAL505 の手続きをカタログ内の別の割り当て可能 STAR に差し替える。** 機数 5、すべて STAR 割り当て、ATIS 使用滑走路 34L、レーダー中心 RJTT、という既定の性格は維持する。POLIX 系は CHIPS フィーダー共有で STCA が出るため既定に入れない（既存 README の理由を踏襲）。
5. **受け入れは 10 分ガードを拡張する。** 既存の STCA / MSAW 断言は残す。同じ 0〜600 秒で、5 機すべての `unreachableAltitudeConstraints` が空であることを毎秒断言する。位置 API の既存キーは壊さない（フィールドを足す必要は無い）。
6. **VAMOS 出発サンプルと `DEPART` は本スライスでは触らない。** 滑走路からの離陸サンプルは次点候補として残す。

### 検討した他案（Alternatives Considered）

| 案 | 内容 | 判断 |
|---|---|---|
| A. 既定サンプルの開始状態を、現行判定で全制約が届くように直す（採用） | フラグは正しい。直すべきは最初の絵。 | 採用。 |
| B. #147 の到達判定や TOD を緩めて JAL505 のフラグを消す | 届かない制約を隠す。 | 禁止。 |
| C. レーダーで既定サンプルの UNABLE ALT だけ出さない | 位置 API と画面が食い違う。 | 禁止。 |
| D. 今は出発表本の滑走路離陸やポーリング障害表示を先にする | どちらも優先度 1 の候補だが、最初の 1 クリックの絵より後。 | 本スライスでは却下。次点に残す。 |
| E. JAL505 を既定から外して 4 機にする | 最短では直るが、5 機の STAR 到着という既定の性格を落とす。 | 4 の差し替えでも守れないときの最後の手段に限り、PR で理由を書く。既定方針は 5 機を維持。 |

### トレードオフ（Trade-offs）

- **メリット**: 最短セットアップの到達先が、制約を満たす STAR 到着の訓練絵になる。#147 の「届かないものは見せる」契約は保つ。
- **デメリット / 受容する制約**: 既定サンプル JSON は変わる（本目標がそれに触れることを明示する）。開始高度を変えると間隔が変わるため、10 分ガードの再確認が必須。VAMOS の滑走路離陸とポーリング障害表示、Docker ヘルスチェックは残る。

---

## 完了条件（Success Criteria）

1. **既定「START WITH SAMPLE」の 5 機は、spawn 時点およびその後 600 秒、到達可能な制約をすべて満たし、`unreachableAltitudeConstraints` が空である。** 位置 API とレーダーの `UNABLE ALT` の両方で、5 機のいずれにも出ない。JAL505 を残すなら、CHIPS / COLOR / 後続 AT が現行判定で届く開始状態になっている。
2. **既存の 10 分ガードを残す。** `QuickstartStarScenarioIntegrationTest` の STCA（`conflict/violations` 空）と MSAW なしを、0〜600 秒で引き続き断言する。テストファイルは、UNABLE が空である断言を**足す**ために変更してよい。間隔ガードを緩めない。
3. **#147 の判定を緩めない。** 上昇率上限、先読み、通過点、許容帯、到達不能フラグの意味は main `3b30461` と同一。広域スイープの「届く制約は許容内、届かない制約はフラグ」は回帰する（既存スイープテストを消さない、期待を緩めない）。
4. **フロントエンドビルドが通る。** `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm test && npm run build`。サンプル JSON の型が `ScenarioJson` のままであること。
5. **ブラウザで見えること。** README どおり dev-up（または同等）のあと「START WITH SAMPLE」を押し、Controller レーダーに到着 5 機があり、いずれのラベルにも `UNABLE ALT` が無く、開始時の STCA が 0 であること。スクリーンショットを残す。
6. **README**（ルートと Frontend。Backend が既定サンプルに触れていればそちらも）に、既定サンプルは公示高度制約を機種上限の範囲で満たし、UNABLE ALT を出さないことを短く書く。出典は次の一行だけで、増やさない（ルート README に重複している一行があれば 1 回に直してよい）。

   > Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made.

7. **範囲外リスト**が実装 PR に残っている。

---

## 影響範囲

- **Frontend/data/quickstart-arrival-sample.json**（および同内容の `public/samples/` コピーがあれば同期）: JAL505 の開始高度等、または差し替え STAR。他の 4 機は、間隔を保つために必要なときだけ最小限触る。
- **テスト**: `QuickstartStarScenarioIntegrationTest` に UNABLE 空の断言を追加。開始高度や手続き ID を直接書いている断言があれば追随する。Frontend にサンプル形状のテストがあれば追随する。
- **README**: ルート、Frontend（必要なら Backend）。
- **変えないもの**: 高度制約エンジン、位置 API の既存キーとフラグの意味、VAMOS 出発サンプル、`DEPART` / JOIN FINAL / 復行 / タワー移管、スライス 1・3 のカタログ、`waypoints.json` の座標、手続き外機の運動。

---

## 実装計画

### Phase 1

- 現行の到達判定（本番と同じ）で、JAL505 の開始高度・巡航・速度の候補を試し、CHIPS / COLOR / 後続 AT が届き、他の 4 機との 1,000 ft 垂直間隔を保てる値を選ぶ。
- 届かない、または 10 分で STCA / MSAW が出る場合のみ、JAL505 を別の割り当て可能 STAR に差し替える（POLIX 系は使わない）。

### Phase 2

- サンプル JSON を更新する。`QuickstartStarScenarioIntegrationTest` に 0〜600 秒の UNABLE 空断言を足す。既存の間隔・MSAW 断言は残す。
- 必要なら Frontend のサンプルテストを追随する。

### Phase 3

- Frontend の typecheck / lint / format / test / build。Backend テスト。README。ブラウザ確認とスクリーンショット。

---

## 検証

- [x] 既定サンプルをロードした直後、5 機の `unreachableAltitudeConstraints` が空
- [x] `QuickstartStarScenarioIntegrationTest` が 0〜600 秒で STCA / MSAW / UNABLE いずれも空を断言し、通る
- [x] #147 の既存スイープ／到達不能テストを緩めずに通る
- [x] Frontend の typecheck、lint、format:check、test、build が通る
- [x] Backend のテストが通る（main の `-Xlint:all -Werror`）
- [x] ブラウザ: START WITH SAMPLE → 5 機、`UNABLE ALT` なし、開始時 STCA 0。スクリーンショットあり
- [x] VAMOS 出発サンプルの JSON と 10 分出発ガードを本スライスで変えていない
- [x] ルート / Frontend README の更新と出典一行

---

## 範囲外（Non-goals）

- #147 の到達判定・TOD バイアス・上昇率・先読み誘導の変更。フラグの抑制や許容の拡大。
- VAMOS 出発サンプルを滑走路離陸（`DEPART`）に作り直すこと（次点候補）。
- 位置ポーリング失敗の画面表示（次点候補）。
- Docker ヘルスチェック（JRE イメージの curl 不足）の修正。本歩行では未再現。
- カタログの新規手続き、`waypoints.json` の座標変更、VISIP / 従来方式プレート。
- 速度制約の自動遵守、公示ホールド自動進入、方位目盛、セクター境界。
- 位置 API の既存キーの削除・改名。加算が必要にならない限り API 契約は変えない。
- UI の「運航に使えない」警告バナー。
- 既定サンプルを 4 機に減らすこと（方針 E の最後の手段を除く）。

---

## README

- **ルート README**: 既定「START WITH SAMPLE」が STAR 到着 5 機で、公示高度制約を機種上限の範囲で満たし UNABLE ALT を出さないことを、既存のクイックスタート段落に短く足す。重複している出典一行は 1 回にする。
- **Frontend README**: 既定サンプルの説明（機と STAR、使用滑走路 34L）に、開始状態が現行の到達判定で制約を満たすことを足す。JAL505 の開始高度や手続きを変えたら、その記述を事実に合わせる。
- **Backend README**: 既定到着サンプルやクイックスタートガードに触れている箇所があれば、UNABLE が空であることを一行足す。無ければ変更しない。

---

## 未解決事項（Unresolved Questions）

- ~~JAL505 を GODIN 上に残す場合の具体的な開始高度は、本番の到達関数で決める。~~ → **決定**: GODIN（IF）座標・針路 189°・対地速度 **270 kt** を維持し、開始高度／巡航高度を **15000 ft** に下げる（CHIPS 到達の概算上限 ~17300 ft 未満、SKY303 17000 / ANA404 16000 と 1000 ft 以上の垂直差）。STAR 差し替えは不要。
- 差し替え STAR 候補は本スライスでは未使用。


## 実装メモ（Implementation）

- JAL505 / `GODIN2A`: GODIN（IF）`36.407039N 140.282192E`、針路 189°、対地速度 **270 kt**、開始／巡航高度 **15000 ft**（旧 20000 ft）。
- 両コピー同一: `Frontend/data/quickstart-arrival-sample.json` と `Backend/docs/test-data/quickstart-arrival-sample.json`。
- `QuickstartStarScenarioIntegrationTest` は 0–600 s で STCA/MSAW/UNABLE 空、加えて初回 fly-by で全公示高度制約を `meetsPublishedConstraint` 断言。
- ブラウザ: START WITH SAMPLE 後レーダーに UNABLE ALT なし。10 分位置ポール `unreachableAltitudeConstraints` 空（`/opt/cursor/artifacts/05-ten-min-unable-poll.json`）。
