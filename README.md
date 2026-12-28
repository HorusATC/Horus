# Horus: ATCレーダーシミュレーションシステム

## クイックスタート（ローカル・Docker 不要）

Java 21 と Node.js 18 以上があれば、次だけで最初のサンプルシナリオまで到達できます。

```bash
git clone https://github.com/HorusATC/Horus.git
cd Horus
./scripts/dev-up.sh
```

スクリプトが Backend と Frontend を起動し、準備完了後に URL を表示します。

1. ブラウザで [http://localhost:3333](http://localhost:3333) を開く
2. 「**START WITH SAMPLE (サンプルで始める)**」をクリック

RJTT RNAV STAR（`OSHIMA1A` / `AKSEL1K` / `AROSA2C` / `AKSEL2C` / `GODIN2A`、RWY 34L/34R カタログ）を割り当てた到着機 5 機が読み込まれ、ATIS の使用滑走路は 34L に揃い、シミュレーションが始まり、Controller レーダーへ遷移します。開始状態は機種の上昇・降下率上限の範囲で公示高度制約を満たすため、レーダーに `UNABLE ALT` は出ません。追加の手続き割当は不要です。無操作の 1x 再生では、約 6 分付近で ANA404–SKY303 がターミナル 40 NM 外の航空路最低（5 NM）を現在測地で欠くコンフリクトが出る（訓練に使える。サンプル JSON はそのまま。公式 STCA ではない）。停止は Ctrl-C（両方のプロセスを止めます）。

**VAMOS 出発サンプル（別シナリオ）**: 到着既定はそのままです。出発を試すときはトップの「**START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)**」を押すか、`Frontend/data/quickstart-departure-sample.json`（`VAMOS4.RWY34L_34R` + TATEYAMA、使用滑走路 34L）を「LOAD SCENARIO JSON FILE」で読み込みます。読込時に既存の `DEPART` と同じ配置で **RJTT 34L 始端**（標高+35 ft・滑走路真方位・既定 180 kt、レーダーに `DEP`）から離陸し、VA 700 ft のあと SID（TT502 → LOCUP → VAMOS → UTIBO）を追います。0 kt からの地上滑走はありません。SID/STAR カタログは `aip/rjtt-sid-star-20261101.json`（スライス 1）と `aip/slice3-20261101.json`（スライス 3: RJTT RNAV SID 66・RJAA RNAV SID/STAR 48）を結合して読みます。Operator から RJTT / RJAA を選んで割当できます。割当した SID/STAR 機は機種の上昇・降下率上限の範囲で公示高度制約を先読みして満たします（後続 AT があるあいだは高度を保持し、先の AT を越えて上昇せず、降下は just-in-time TOD。通過は初回 fly-by のみ）。到達不能は実際に飛ぶ経路・速度プロファイル・通過許容帯で判定し、届かない制約だけを位置 API の `unreachableAltitudeConstraints` とレーダーの `UNABLE ALT` 印で示します（上昇率の引き上げや座標改変はしません。手続き外機の垂直運動は main と同一）。既定到着サンプルの開始状態は現行の到達判定で全制約が届くため `UNABLE ALT` を出しません。VISIP と従来方式プレートは未コード（不足プレートの残りは `aip/slice2-20261101.md`）。Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made.

> Java 21 が見つからない場合は、[Eclipse Temurin 21](https://adoptium.net/temurin/releases/?version=21) を入れ、`JAVA_HOME` を指すか `~/jdk21` に展開してください。Java 22 / 24 は使えません。

Windows では WSL 上で同スクリプトを使うか、下の Docker 経路を使ってください。

## クイックスタート（Docker・代替）

Docker がある場合は、依存のインストールなしで試せます。

```bash
git clone https://github.com/HorusATC/Horus.git
cd Horus
docker compose up --build
```

初回はイメージビルドに時間がかかります（約 5〜10 分）。準備ができたら [http://localhost:3333](http://localhost:3333) を開き、「**START WITH SAMPLE (サンプルで始める)**」をクリックします。停止は `docker compose down`。

## システム概要

**Horus**は、日本のレーダー管制システムを対象としたオープンソースのシミュレーターです。バックエンドは**ウラノス** (Uranus) という愛称で、Java言語で実装されています。フロントエンドは**オモテノス** (Omotenus) という愛称で、TypeScriptで書かれています。Horusという名前はエジプト神話の天空の神ホルスに由来し、ウラノスはギリシャ神話の天空の神ウラノスに由来しています。

### 開発背景

欧州にはデルフト工科大学が開発した管制レーダーシミュレーターのオープンソースモデルがありますが、日本では利用が難しい現状があります。さらに、日本には誰でも気軽に利用できるオープンソースのレーダー管制シミュレーターが存在しないため、研究者は安全性向上のための実験を行う際に独自のシミュレーターを作成する必要があります。これが研究のスピードを鈍化させる原因となっています。

このような背景から、Horusは研究者の負担を軽減し、研究のスピードを向上させることを目的に開発されました。Horusを利用することで、日本のレーダー管制システムに関する安全性実験や研究をより効率的に進めることができます。

## システム構成

システムは以下の2つの主要コンポーネントで構成されています：

1. **ウラノス (Uranus)** - バックエンド

   - Java 21 + Spring Boot 4.1.3で実装
   - クリーンアーキテクチャに基づく設計
   - 主要コンポーネント：
     - Domain Layer: 航空機、空域、経路などのドメインモデル
     - Application Layer: 航空機レーダーサービス、シナリオサービス
     - Interface Layer: RESTful API（OpenAPI 3.0.2準拠）
     - Infrastructure Layer: インメモリリポジトリ実装
   - 詳細は `Backend/README.md` を参照

2. **オモテノス (Omotenus)** - フロントエンド
   - TypeScript + Next.js 14.2.35で実装（`rewrites` で Java バックエンドへ転送）
   - Tailwind CSSによるモダンなUI
   - 2つの主要画面（役割分担を想定した訓練シミュレーション）：
     - **Controller（管制官役）**: レーダーを見ながら音声で指示を出す。自分の発出指示をメモとして入力・反映する。航空機の直接操作（API 送信）は行わない。
     - **Operator（パイロット役）**: 管制官の音声指示を復唱しながら入力し、バックエンドへ送信。実際の航空機操作（高度・速度・針路、Direct To、Resume（SID VA 中は VA 維持）、JOIN FINAL／復行／DEPART 初期上昇／タワー移管（拒否時は DEPART 状態を残す）、RJTT / RJAA SID/STAR 割当（空港切替可。VAMOS は TATEYAMA / DRAKY トランジション可。再割当は JOIN FINAL 進入コースを消す）、通過高度制限の設定・解除（`CROSSING ALTITUDE`））を行う。レーダーの `GA` / `DEP` / `TWR` は位置 API 射影のまま。
   - 最初のシナリオはトップの「START WITH SAMPLE (サンプルで始める)」で開始できる（既定サンプルは RJTT RNAV STAR `OSHIMA1A` / `AKSEL1K` / `AROSA2C` / `AKSEL2C` / `GODIN2A`・使用滑走路 34L。開始状態は公示高度制約を機種上限内で満たし `UNABLE ALT` なし。レーダー既定中心は RJTT）。VAMOS FOUR 出発は別ボタン／`quickstart-departure-sample.json` から読込（到着既定は変えない）。スライス 3 の RJTT / RJAA RNAV 手続きもカタログ割当可。VISIP・従来方式プレートは未コード（`aip/slice2-20261101.md`）。独自シナリオは Flight Plan Setup（`/flight-plan-setup`）または JSON アップロードで投入する。
   - アプリ内使い方ガイド `/help`（ja/en）には画面スクリーンショットを埋め込み。気象セクションはトップの気象サンプル開始・Operator WEATHER CELLS（EDIT 含む）・ドリフト予報・`WX` バナー・REPORT の WEATHER ALERTS / WEATHER AIRCRAFT・FPS WEATHER（経路プレビュー地図の保存済みセル・PLACE ON MAP）・Operator WIND PROFILE（APPLY）も説明する（[spec/20261227-help-weather-drift-docs](spec/20261227-help-weather-drift-docs/spec.md)、[spec/20261228-home-weather-sample](spec/20261228-home-weather-sample/spec.md)、[spec/20261228-fps-weather-preview](spec/20261228-fps-weather-preview/spec.md)、[spec/20261228-fps-weather-place](spec/20261228-fps-weather-place/spec.md)）。再生成は `cd Frontend && npm run help:screenshots`（[spec/20261227-help-screenshots](spec/20261227-help-screenshots/spec.md)）
   - 詳細は `Frontend/README.md` を参照

## システムの特徴

- **リアルタイムシミュレーション**: 航空機の位置、高度、速度などをリアルタイムで計算・表示
- **管制指示機能**: 高度、針路、速度などの管制指示を航空機に送信可能。Frontend の管制クリアランス・パイロット高度・復行／出発上昇・巡航高度入力は 100 ft 刻み（指示メモ / パイロット指示の 3 欄は `type="text" inputMode="numeric"` で生文字列を保持し、確定時に十進整数だけを受け付ける。空欄は 0 に化けず拒否。高度は非負 100 ft 倍数だけ通す。ArrowUp / ArrowDown は utility で復元しており、高度は HTML `step="100" min={0}` と同じ lattice snap（on-step ±100、off-step は方向の次の百）、速度と針路は ±1、針路は 0–360 に収める。ICAO Doc 9432 §2.4）。フライトプラン設定の巡航高度は、拒否中の入力とエラーを速度・経路の保存後も残し（機体/O/D 切替・再編集・有効確定で消える）、グループ Apply は部分適用する。開始高度とシナリオ JSON 取り込みは書き換えない（VAMOS 出発サンプルの 53 ft はそのまま）
- **セーフティネット（簡易）**: STCA（航空機間コンフリクト。水平はペアごと 3 NM ターミナル / 5 NM 航空路、後続時は訓練用ウェイク表との大きい方。適用海里と理由はコンフリクト API・選択機パネルに表示（予測のみも現在欠如も `CPA H … V …`）。**現在の測地隔離欠如**（`currentSeparationViolation`）も TCPA に関係なく警報し、Sep / 違反バナーは現在または CPA 予測のいずれかで発火。訓練用の安全ネット近似であり公式 STCA・管制間隔・RECAT-JP ではない。既定到着サンプルは t = 0 で `WAKE` を出さない。`WAKE H-M`（req 5.0 NM）の再現は `Backend/docs/test-data/wake-heavy-medium-intrail.json` を既存の `POST /api/scenario/load` または「LOAD SCENARIO JSON FILE」で読む）に加え、訓練用区域高度に基づく MSAW（`MSA` / `LOW`）。区域値は公式 MVA ではない。`DEPART` の `initialClimb` 中は出発廊（5 NM×±1 NM、inclusive・測地イプシロン 0.001 NM）内で MSAW を抑制する。加えて **DEPART+SID（VA 手戻しあり）** のときだけ、始端から 8 NM 以内（同じく inclusive）かつエリア MSA 未満で廊外も抑制する（MSA 到達・半径外・SID 離脱・MSA 未満へのクリアで恒久解除。到着機や plain DEPART には広げない）。進入廊 10 NM・左右 1.0 NM も inclusive。進入端抑制は 1.0 NM **未満**（排他）。廊内でフロア以上でも、45 s 先が廊外かつ区域 MSA 未満なら `MSA` / `PREDICTED`（外向き・横抜け）。予測が選ばれた進入端より先、または進入端 1.0 NM 未満に入る通常着陸では出さない
- **シナリオベース**: 事前定義されたシナリオファイルを使用して様々な状況をシミュレーション
- **日本海岸線アウトライン**: Flight Plan Setup の経路プレビュー等が `GET /api/ats/route/all` の `japanOutline` を描画する。データは Natural Earth 1:10m land（**public domain**）由来で、鬱陵島とバタン諸島側のクリップ端は除外する。再生成は `Backend/scripts/generate_japan_outline.py`（詳細は [Backend/README.md](Backend/README.md)、[spec/20261227-japan-coastline-detail](spec/20261227-japan-coastline-detail/spec.md)）
- **オープンソース**: [MIT License](LICENSE)。自分の研究・実験のためにコードを書き換えて使うことを歓迎（[ライセンス](#ライセンス)）
- **拡張性**: モジュール化された設計により、新機能の追加が容易
- **双方向インターフェース**: 管制官役（Controller）とパイロット役（Operator）の役割分担。音声による指示出しと復唱のシミュレーションを想定
- **セッション記録**: シナリオ load 以降の航跡・操作・STCA/MSAW/気象アラート変化を Backend メモリに記録し、`http://localhost:8080/api/session/tracks.csv` / `events.jsonl` / `summary` / `report` で取り出せる。Operator 画面の SESSION RECORDING パネルから CSV / JSONL / REPORT JSON を保存でき、折りたたみ REPORT で集計 KPI と整数採点（`SCORING`・等級 A–F・5 行 `DEDUCTIONS`）を表示する（永続化なし。対応していないメソッドは 405）。同パネルの折りたたみ WEATHER ALERTS / WEATHER CHANGES は共有の `events.jsonl` から気象アラート差分と成功した気象操作（weather / wind-profile / load）を一覧し（[spec/20261227-session-weather-alert-timeline](spec/20261227-session-weather-alert-timeline/spec.md)、[spec/20261228-weather-change-timeline](spec/20261228-weather-change-timeline/spec.md)）、続く折りたたみ **INSTRUCTIONS & ALERTS** は指示と STCA/MSAW 変化を時系列一覧する（[spec/20261228-session-action-timeline](spec/20261228-session-action-timeline/spec.md)）。`report` は操作回数と STCA/MSAW エピソード継続秒の集計に加え、加算の `weather`（気象アラート・エピソードと INSIDE/PRED 秒・peakIntensity）と v2 の整数採点（`scoring`）を同梱する（`WEATHER_ALERT_CHANGE` は採点対象外。[spec/20261227-session-report-weather](spec/20261227-session-report-weather/spec.md)）
- **段階スポーン**: シナリオ JSON の `spawnTime`（秒、`null`/`0` = 即時、`1..86400` = 遅延）で航空機を時間差投入できる。Flight Plan Setup（`/flight-plan-setup`）で機体ごとの秒数を編集でき、表に `IMMEDIATE` / `T+MM:SS` バッジと即時・予約の要約が出る。保留中は `GET /api/scenario/scheduled` と Operator の SCHEDULED SPAWNS パネルで確認する。デモは `Frontend/public/samples/tokyo-staggered-arrival.json`（Home カタログ外）
- **Flight Plan Setup の気象オーサリング**: `/flight-plan-setup` の WEATHER セクションで `weather.cells`（任意ドリフト含む）と `weather.windProfile` を GUI 編集できる。空なら `weather` キーは export しない（[spec/20261227-fps-weather-authoring](spec/20261227-fps-weather-authoring/spec.md)）。経路プレビュー地図には保存済みセルをレーダー同色で重ね描きし、ドリフト中は 5 分予報矢印も出す（[spec/20261228-fps-weather-preview](spec/20261228-fps-weather-preview/spec.md)）。PLACE ON MAP でセルを選び、地図クリックまたは円内ドラッグで中心を置ける（[spec/20261228-fps-weather-place](spec/20261228-fps-weather-place/spec.md)）
- **定期自動スポーン**: Operator の AUTO SPAWN パネルから難易度プリセット（EASY / NORMAL / HARD / CUSTOM）・間隔・上限機数・テンプレートセット・テンプレートごとの加重（1..10・既定 1）を選んで開始／停止できる（既定 OFF・DIFFICULTY=NORMAL。シナリオ load で OFF に戻る。load ボディに任意の `autoSpawn` があれば load 成功時に ON。STATUS は実行中値、select 変更は APPLY まで未反映。すべて 1 のとき start は `templateWeights` 省略）。任意 `templateWeights`（1..10・templates と同長）で加重ミックス。`GET`/`POST /api/scenario/auto-spawn`（`start` / `stop`）、`POST /api/scenario/load` の `autoSpawn`。Flight Plan Setup（`/flight-plan-setup`）の AUTO SPAWN セクションでも同じ設定をシナリオ JSON に編集できる（オフなら `autoSpawn` キーなし。[spec/20261228-fps-auto-spawn](spec/20261228-fps-auto-spawn/spec.md)）
- **シナリオ合成気象セル**: load ボディの任意 `weather.cells`（円セル・最大 20）を `GET /api/scenario/weather` で読める。各セルに任意の `driftSpeedKt`（0..150 kt）/ `driftHeadingDeg`（0..360 真方位・進行方向）を付けられる。sim tick で中心が移流し、ポーズで凍結、load / `PUT` でアンカー再設定（[spec/20261227-weather-cell-drift-api](spec/20261227-weather-cell-drift-api/spec.md)）。セッション中のセル置換は `PUT /api/scenario/weather`（風プロファイル非変更。[spec/20261227-weather-update-api](spec/20261227-weather-update-api/spec.md)）。Operator の WEATHER CELLS パネルから ADD / REMOVE / CLEAR ALL / EDIT / DOWNLOAD WEATHER でき、任意のドリフト速度・真方位も入力できる。`DOWNLOAD WEATHER` はクリック時点の移流後 cells と風プロファイルをシナリオ `weather` 同形 JSON（`horus-weather-yyyyMMddTHHmmssZ.json`）として保存する（[spec/20261228-download-weather](spec/20261228-download-weather/spec.md)）。パネル一覧は 1 秒ポールで移流座標を追従し、行 identity は list index のまま保つ。ADD / REMOVE / EDIT は現行セルを再 GET してから PUT するため、座標を編集しない限りドリフト中セルを巻き戻さない（[spec/20261227-weather-cells-drift-consistency](spec/20261227-weather-cells-drift-consistency/spec.md)、[spec/20261227-weather-cell-edit](spec/20261227-weather-cell-edit/spec.md)）。レーダーは既存ポーリングで追従し、ドリフト中セルには 5 分予報の破線円・矢印・`HHH/SS` タグを重ねる（静止セルは従来どおり。[spec/20261227-weather-cells-operator-ui](spec/20261227-weather-cells-operator-ui/spec.md)、[spec/20261227-weather-cell-drift-ui](spec/20261227-weather-cell-drift-ui/spec.md)、[spec/20261227-weather-drift-radar-vector](spec/20261227-weather-drift-radar-vector/spec.md)）。同梱デモ `Frontend/public/samples/tokyo-weather-scenario.json` は Home カタログ 6 本目「START TOKYO WEATHER SAMPLE」から開始できる（JSON 読込も可）。HEAVY セルはドリフト付き（他セルは静止）。`/help` 気象セクションでもパネル・ドリフト・WX バナー・REPORT 気象 KPI・FPS WEATHER・WIND PROFILE を説明（[spec/20261227-help-weather-drift-docs](spec/20261227-help-weather-drift-docs/spec.md)、[spec/20261228-home-weather-sample](spec/20261228-home-weather-sample/spec.md)）。合成・シナリオ設定のみ（リアルタイムフィードなし）。セルは機体運動に影響しない（[spec/20261227-weather-cells-api](spec/20261227-weather-cells-api/spec.md)）。レーダーはマウント取得のあと `LOCATION_UPDATE_INTERVAL` で再取得し、別クライアントのシナリオ差し替えにも追従する（[spec/20261227-weather-refresh](spec/20261227-weather-refresh/spec.md)）。位置ポールの任意 `weatherAlert`（セル内 / 120 s 以内の予測進入。LIGHT 以外。ドリフト中は相対速度）はレーダーに `WX` / `WX?` と強度色リングで出し、Controller / Operator 左上の英語バナー（最大 5 行・MSAW と縦積み）でも一覧する（「WEATHER CELLS」トグルはセル塗りのみで警報に影響しない。[spec/20261227-weather-alert](spec/20261227-weather-alert/spec.md)、[spec/20261227-weather-alert-display](spec/20261227-weather-alert-display/spec.md)、[spec/20261227-weather-alert-banner](spec/20261227-weather-alert-banner/spec.md)）
- **シナリオ高度別風**: 任意 `weather.windProfile`（最大 10 レベル・高度昇順）を load すると、機体は高度で補間した風を使う。プロファイル読込中は ATIS のセッション風変更は運動に効かない。ATIS 報告自体は従来どおり（[spec/20261227-wind-profile](spec/20261227-wind-profile/spec.md)）。セッション中の差し替えは `GET`/`PUT /api/scenario/wind-profile`（`{ levels }`・空でクリア）。次 tick から GS／トラックに効く。Operator の WIND PROFILE パネルから ADD / EDIT / REMOVE / APPLY できる（[spec/20261228-live-wind-profile](spec/20261228-live-wind-profile/spec.md)）
- **シナリオ JSON の `initialPosition` / `flightPlan` / 任意フィールド**: Import / トップの JSON 読込（`parseScenarioJson`）で緯度・経度・高度・針路・地速・垂直速度と、callsign・空港 ICAO 形式・巡航高度/速度・route・機体間の重複 callsign、および任意の `depart` / `procedureId` / `transitionId` / `atis` / `weather`（cells・windProfile）/ `autoSpawn`（interval・cap・templates・seed・templateWeights）を検証する（空オブジェクトや非整数・int32・範囲外は機体 index・callsign または `atis[j]` / `weather.*` / `autoSpawn.*` 付きで拒否。カタログ存在は load 時。[spec/20261220-scenario-initial-position-validation](spec/20261220-scenario-initial-position-validation/spec.md)、[spec/20261226-scenario-flight-plan-validation](spec/20261226-scenario-flight-plan-validation/spec.md)、[spec/20261227-scenario-optional-fields-validation](spec/20261227-scenario-optional-fields-validation/spec.md)、[spec/20261227-scenario-weather-autospawn-validation](spec/20261227-scenario-weather-autospawn-validation/spec.md)）
- **緊急事態フラグ**: `POST /api/aircraft/{callsign}/emergency` で `NONE` / `MAYDAY` / `PAN_PAN` を設定でき、位置 API の `emergency` がレーダーデータブロック（MAYDAY / PAN PAN）と Operator の `EMERGENCY` パネルに反映される。SSR スコーク（7500/7600/7700 の HIJK/RDOF/EMRG 表示）とは独立
- **セクターハンドオフ**: `POST /api/aircraft/{callsign}/sector-handoff` で `sectorHandoff` を設定・解除でき、飛行計画の `HANDOFF` ウェイポイント通過でも自動で立つ。位置 API の `sectorHandoff` がレーダーデータブロック（`H/O`）と Operator の `SECTOR HANDOFF` パネルに反映される。`towerHandoff` / `emergency` とは独立で、機体は削除しない
- **待機 EFC（Expect Further Clearance）**: `POST /api/aircraft/{callsign}/hold` の任意 `efcTime`（厳密 HHMM）を位置 API の `holding.efcTime` に配信する。省略時は従来どおり。RESUME / DIRECT 等で自動クリア。Operator の HOLD フォームで `EFC (HHMM)` を入力でき、レーダーデータブロックに `HLD ... EFC HHMM` を表示する
- **待機 EAT（Expected Approach Time）**: 同じく Hold の任意 `eatTime`（厳密 HHMM）を位置 API の `holding.eatTime` に配信する。`efcTime` と独立（両方・片方・どちらもなし可）。省略時は従来どおり。RESUME / DIRECT 等で自動クリア。Operator の HOLD フォームで `EAT (HHMM)` を入力でき、レーダーデータブロックに `HLD ... EAT HHMM`（EFC があるときはその後）を表示する
- **待機 AS PUBLISHED**: Hold の任意 `asPublished: true` で、省略した入方向・旋回・レグだけを STAR 公示ホールディングから埋める（明示フィールド優先。速度制限・最低高度は未適用）。欠落 / null / false と未公示 fix は従来既定。手続き航法では公示 hold を自動飛行しない。Operator の HOLD フォームに `AS PUBLISHED` チェックボックスがあり、オン時は明示フィールドを送らない（[spec/20261227-hold-as-published-ui](spec/20261227-hold-as-published-ui/spec.md)）
- **動的 ETA**: 位置 API の `eta`（ISO-8601 UTC）はフライトプラン残距離と対地速度から毎ポーリング再計算する（シミュレーション時刻はセッションの `startedAtUtc + simTimeSeconds`）。`HOLDING`・無プラン・低速時はスポーン時の格納値にフォールバック。Frontend のデータブロックでは UTC / JST（固定 UTC+9）を設定パネルで切替表示できる（既定 UTC。[spec/20261220-dynamic-eta-api](spec/20261220-dynamic-eta-api/spec.md)、[spec/20261220-eta-timezone-toggle](spec/20261220-eta-timezone-toggle/spec.md)）

## 開発環境のセットアップ

コンポーネント単位の詳細は `Backend/README.md` / `Frontend/README.md` を参照してください。最短起動はルートの `./scripts/dev-up.sh` です。

### 動作確認

Backend と Frontend を実際に起動し、ブラウザと API で機能を確かめる手順は `.cursor/skills/verify-horus/` にある。1 コマンドで起動・確認・停止まで行う。

```bash
node .cursor/skills/verify-horus/verify.mjs run              # 全機能
node .cursor/skills/verify-horus/verify.mjs run atis-runway  # 1 機能
```

機能の一覧と、コード・テスト・spec の場所は `.cursor/skills/verify-horus/features/README.md`。ポートは `HORUS_BACKEND_PORT`（既定 8080）と `HORUS_FRONTEND_PORT`（既定 3333）で変えられ、`./scripts/dev-up.sh` も同じ変数を読む。Java 21、Node.js 20 以上、Google Chrome が要る。証拠は `.verify/`（gitignore 済み）に残る。

### Git hooks（自動）

`Frontend` で `npm ci`（または `npm install`）すると `prepare` がリポジトリルートの `.husky` を有効化する。ルートで `npm ci` / `npm install` しても同様。pre-commit は staged ファイルに Prettier / ESLint / Spotless をかけ、pre-push は変更があった側で `tsc`・`format:check` または `spotlessCheck` を走らせる。`--no-verify` は使わない。CI が最終ゲート。

## 開発方針

新機能・リファクタリングを実施する際は **必ず spec を作成**してください。形式は `spec/YYYYMMDD-xxxxxx/spec.md`。テンプレートから作成するには `npm run spec:new <スラッグ>` を実行（雛形は `spec/_template/spec.md`）。

実装計画・改善項目（フェーズ・技術的負債）の一覧は [spec/spec.md](spec/spec.md) を参照してください。

## ライセンス

このプロジェクトは [MIT License](LICENSE) の下で公開されています。

研究や実験のために、コードを自由に書き換えて使ってください。たとえば、音声認識ツールと組み合わせていま指示を出している航空機をハイライトする、表示や操作系を認知・ヒューマンファクタ実験向けに変える、といった使い方を歓迎します。手続き・空港データなど AIP Japan 由来の内容は最新でない場合があり、政府作成ではなく、運用には使えません（各 README の AIP 注記を参照）。

## ブラウザからフロントエンドにアクセス

フロントエンドの開発サーバー（`npm run dev` または `./scripts/dev-up.sh`）起動後、ブラウザで [http://localhost:3333](http://localhost:3333) を開く。

| 画面                 | URL                  | 役割                                                                                                                                                                                                                                                                |
| -------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| トップ（オモテノス） | `/`                  | システム概要、サンプル開始、各画面へのリンク                                                                                                                                                                                                                        |
| フライトプラン設定   | `/flight-plan-setup` | シナリオ作成・編集・「これで始める」                                                                                                                                                                                                                                |
| Operator             | `/operator`          | 管制官指示の入力・航空機操作                                                                                                                                                                                                                                        |
| Controller           | `/controller`        | レーダー表示・管制官役（指示メモ。短い画面でも入力欄はスクロールなし。STCA 一覧は内部スクロール。設定はメモの下。表示設定ラベルは英語コンソール表記。[spec/20261227-controller-operator-english-labels](spec/20261227-controller-operator-english-labels/spec.md)） |

レーダー（Controller / Operator 共通）では、進入廊内かつ進入コースへ向かっている機（地表面トラックが進入コースから 90° 未満）に進入端までの沿コース距離・概算時間をデータブロックへ出す（平行滑走路で廊が重なるときは最寄り中心線＝`|xtk|` 最小。選局は位置のみ、トラック条件は表示のみ。[spec/20261129-threshold-readout-inbound](spec/20261129-threshold-readout-inbound/spec.md)）。Backend の MSAW 進入廊選択は対地トラックが進入コースから 30° 以内の末端を優先する（[spec/20261206-msaw-heading-aligned-corridor](spec/20261206-msaw-heading-aligned-corridor/spec.md)）。進入端距離の選局は位置のみのままなので、交差廊では表示滑走路が MSAW とずれることがある（未対応）。位置ポーリングが失敗しているあいだは左下に「POSITION DATA LOST · SHOWING LAST RECEIVED」状態表示を出し、最後に受信した機は残す（成功で消える。詳細は [Frontend/README.md](Frontend/README.md)、[spec/20261129-poll-error-indicator/spec.md](spec/20261129-poll-error-indicator/spec.md)）。キャンバス中心に真方位の方位目盛（10°／30° ティック、`000`‥`330` と `T`。既定 ON。[spec/20261227-compass-rose-true-bearing/spec.md](spec/20261227-compass-rose-true-bearing/spec.md)）。測距線（RBL）ツールで 2 点間の距離と真方位を測れる（詳細は [Frontend/README.md](Frontend/README.md)、[spec/20261122-runway-distance-rbl/spec.md](spec/20261122-runway-distance-rbl/spec.md)、[spec/20261123-frontend-polling-runway/spec.md](spec/20261123-frontend-polling-runway/spec.md)）。データブロックは新規表示時に 8 方位のリーダーオフセットを自動割当し、手動ドラッグで固定できる（API 変更なし。[spec/20261122-leader-line-auto-placement/spec.md](spec/20261122-leader-line-auto-placement/spec.md)）。使用滑走路と ATIS（情報識別つき本文。既定は風・QNH 欠測。Controller が真方位の風と空港ごとの QNH hPa を設定可能。高度モデルは変えない。GET に加算 `revision`、PUT の任意 `expectedRevision` 不一致は 409。Controller パネルは未保存下書きをポーリングで消さない）はレーダー右上パネルで共有する（[spec/20261122-atis-runway-in-use/spec.md](spec/20261122-atis-runway-in-use/spec.md)、一様風 [spec/20261122-uniform-wind/spec.md](spec/20261122-uniform-wind/spec.md)、QNH [spec/20261122-atis-qnh/spec.md](spec/20261122-atis-qnh/spec.md)、revision [spec/20261123-atis-revision/spec.md](spec/20261123-atis-revision/spec.md)）。滑走路カタログは羽田 A/B/C/D・成田 A/B の 12 末端（真方位・変位進入端。値は非公式 AD 2.12 写し／AirBinder AIRAC 2611 由来で公式 AIP in force 未照合。RJTT 05 は着陸不可）（[spec/20261122-runway-catalog/spec.md](spec/20261122-runway-catalog/spec.md)）。

> シミュレーションを動作させるにはバックエンドも必要です。`./scripts/dev-up.sh` は両方を起動します。

# Java環境のセットアップの実行手順

> [!CAUTION]
> このシステムは Java 21 で動作します。Java 22 および Java 24 では互換性の問題が発生するため使用しないでください。

1. **Javaのインストール**

   - [Eclipse Temurin 21](https://adoptium.net/temurin/releases/?version=21)（推奨）または [Oracle JDK 21](https://www.oracle.com/jp/java/technologies/downloads/#java21) をインストールします。
   - インストール後、`JAVA_HOME` を Java 21 に合わせるか、`~/jdk21` に展開すると `./scripts/dev-up.sh` が自動検出します。

2. **Javaの環境設定**

   - `java --version` で major が 21 であることを確認します（22 / 24 は不可）。
   - 複数バージョンがある場合は `JAVA_HOME` を Java 21 に設定してください。

3. **依存関係のダウンロード**

   - Gradle 8.14.8 を使用しています。実行時に自動的にダウンロードされます。

4. **コマンドラインで実行**

`./scripts/dev-up.sh` で Backend + Frontend をまとめて起動するか、手動なら `cd ./Backend` と `./gradlew bootRun` でバックエンドのみ起動します。

> [!NOTE]
> Java 22/24がシステムのデフォルトになっている場合は、`JAVA_HOME`環境変数を設定してJava 21を指定してください：
> `JAVA_HOME=/path/to/java21 ./gradlew bootRun`

API リファレンス（開発者向け）は <http://localhost:8080/docs.html> で確認できます。初回のシナリオ開始にはトップの「START WITH SAMPLE」を使ってください。

## 開発コマンド

### Frontend

```bash
cd Frontend

npm run dev          # 開発サーバー起動 (http://localhost:3333)
npm run build        # プロダクションビルド
npm run lint         # ESLint type-aware (app, components, utility, context, types, data, test-utils; --max-warnings 0)
npm run format       # Prettier で自動フォーマット
npm run format:check # Prettier チェック (CI用)
npm run typecheck    # TypeScript 型チェック (tsc --noEmit)
npm run tailwind:check # Tailwind content カバレッジチェック
npm test            # Jest テスト実行
```

### Backend

```bash
cd Backend

./gradlew bootRun        # アプリケーション起動 (http://localhost:8080)
./gradlew build          # ビルド
./gradlew test           # テスト実行
./gradlew spotlessApply  # コードフォーマット適用
./gradlew spotlessCheck  # フォーマットチェック (CI用)
```

### PR 作成前のチェック

すべてのチェックが pass することを確認してください：

```bash
# Frontend
cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
cd Frontend && npm run test:mutation:changed -- --base origin/main

# Backend
cd Backend && ./gradlew spotlessCheck && ./gradlew test

# 画面や API を変えたとき
node .cursor/skills/verify-horus/verify.mjs run
```

変更行の変異テスト（`test:mutation:changed`）は、CI の required ジョブ `Frontend mutation (changed lines)` が 3 shard の `--scope utility` 結果を集約し、`utility/**` の未検出変異（Survived / NoCoverage）だけを fail にする。shard は変更行レンジを分け、境界をまたぐ変異は開始側 shard が全体を含む。`components|app|context` は並列の report-only ジョブ `Frontend mutation report (non-utility)`（`--scope other`、終了コード 0）に分離する。ローカル既定（`--scope` なし、shard なし）は従来どおり `all`。blocking shard は Stryker incremental を PR ブランチ cache で再利用する。PR 本文には `反証テスト` / `確定経路` / `変異テスト（変更行）` / `既存テストの変更` / `触れないファイル` の見出しが必須（チェックは `pr-body.yml` / `.github/scripts/check_pr_body.py`）。エージェント向けの短い指針は [AGENTS.md](AGENTS.md)。
