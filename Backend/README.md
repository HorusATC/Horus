# ウラノス (Uranus): ATCレーダーシミュレーションシステム バックエンド

## 概要

ウラノスは、ATCレーダーシミュレーションシステム「Horus」のバックエンドコンポーネントです。クリーンアーキテクチャに基づいて設計されており、Java 21とSpring Boot 4.1.3を使用して実装されています。航空機の位置情報管理、管制指示の処理、シナリオファイルの読み込みと実行、**コンフリクトアラート機能**などの機能を提供します。

## 技術スタック

- **言語**: Java 21 (**Java 22/24 は互換性の問題があるため使用禁止**)
- **フレームワーク**: Spring Boot 4.1.3
- **API仕様**: OpenAPI 3.0.2
- **ビルドツール**: Gradle 8.14.8
- **アーキテクチャ**: クリーンアーキテクチャ + Strategy パターン + Composition
- **コンパイラオプション**: main sources は `-Xlint:all -Werror` (警告ゼロ必須)

## 新機能: コンフリクトアラートシステム

### 概要
航空機間の衝突リスクを評価し、管制官にアラートを発する高精度なコンフリクト検出システムを実装しました。CPA（Closest Point of Approach）分析を基盤とした数学的計算により、最大200機の同時処理が可能です。

### 主な特徴

#### アラートレベル
- **安全** (危険度0-29): 管制間隔が確保されている状態
- **白コンフリクト** (危険度30-69): 5分以内に管制間隔欠如の可能性
- **赤コンフリクト** (危険度70-100): 1分以内に管制間隔欠如の可能性

#### 管制間隔基準（訓練用近似。公式の管制方式基準・RECAT-JP ではない。運航判断に使わない）
- **垂直間隔**: 1,000フィート
- **水平間隔（ペアごと）**:
  - 両機が暫定レーダーサイト（既定: 35.5494 N, 139.7798 E、羽田付近）から **40 NM 以内** → 基数 **3.0 NM**（`TERMINAL`）
  - それ以外 → 基数 **5.0 NM**（`ENROUTE`）
  - 後続幾何（リーダー相対方位 135–225°・針路差 30° 以内・水平 15 NM 以内・垂直 1,000 ft 以内）があるとき、訓練用ウェイク表との **大きい方**を適用。ウェイクが勝つとき kind は `WAKE`
  - ウェイク表（先行→後続、海里。空欄は上乗せなし）: J–H 5 / J–M 7 / J–L 8 / H–H 4 / H–M 5 / H–L 6 / M–L 5。A388 は **Super（J）**（Heavy ではない）。RECAT-JP（A–G）は未実装
- **コンフリクト API 加算フィールド**（既存キーは不変）: `requiredHorizontalSeparationNm`、`horizontalMinimumKind`（`TERMINAL` | `ENROUTE` | `WAKE`）、`wakeLeaderCategory` / `wakeFollowerCategory`（`J`|`H`|`M`|`L`、kind が `WAKE` のとき）、`currentSeparationViolation`（現在の測地水平が適用海里未満かつ垂直 1000 ft 未満。TCPA / EPSILON 非依存）、`currentHorizontalDistance`（NM）/ `currentVerticalDistance`（ft）
- **予測時間**: 最大5分先まで
- **訓練用近似**: 本 STCA はシミュレータの安全ネット近似であり、公式 STCA の再現・運用使用を主張しない。
- **WAKE H-M の再現**（既定到着サンプルは t = 0 で `WAKE` にならない）: [docs/test-data/wake-heavy-medium-intrail.json](docs/test-data/wake-heavy-medium-intrail.json) を `POST /api/scenario/load`（または Frontend の既存「LOAD SCENARIO JSON FILE」）で読む。シミュレーション未開始のままでよい。`GET /api/conflict/all`・`/violations`・`/aircraft/MEDW01` がいずれも `requiredHorizontalSeparationNm = 5.0`、`horizontalMinimumKind = WAKE`、`wakeLeaderCategory = H`、`wakeFollowerCategory = M`、`currentSeparationViolation = true` を返す。検出器の危険度・予測・現在欠如と DTO は同じ `AppliedHorizontalSeparation` を使う（[spec/20261206-wake-detector-api-agreement](../spec/20261206-wake-detector-api-agreement/spec.md)）。

#### リスク合成ポリシー（2026-05 / 現在欠如 2026-11）
- 管制間隔欠如予測（`conflictPredicted`）は **CPA 時点で水平・垂直の両方が不足**し、かつ有限で非負の TCPA（最大 5 分）の場合のみ true。現在欠如は含めない。
- 現在の間隔欠如（`currentSeparationViolation`）は測地の現在水平・垂直を適用基準と比較する。平行同速（TCPA 無限大）や発散中（TCPA 負）でも、現在が基準内なら true。過去の CPA だけが基準内で現在は十分離れているペアは false（CPA 基準の `isSeparationViolation()` を現在信号に使わない）。
- Sep カウント・`/api/conflict/violations`・違反バナーは **現在欠如または予測**のいずれかで発火。現在欠如があるときアラートは SAFE にしない（少なくとも WHITE）。
- `riskLevel` は水平/垂直の各リスクを合成して算出するが、**片側だけが高いケースは抑制**し、両側が同時に高い場合に強く上がるよう調整。

#### パフォーマンス特性
- **処理能力**: 200機同時処理（通常 < 100ms）
- **メモリ使用量**: < 50MB
- **精度**: CPA分析による高精度予測
- **並列処理**: スレッドセーフな実装
- **最適化**: 事前フィルタリングによる高速化

### APIエンドポイント

#### コンフリクト検出API

```http
# 全てのコンフリクトアラートを取得
GET /api/conflict/all

# 指定レベル以上のコンフリクトを取得
GET /api/conflict/filtered?level={SAFE|WHITE_CONFLICT|RED_CONFLICT}

# 緊急度の高いコンフリクト（赤コンフリクト）を取得
GET /api/conflict/critical

# 管制間隔欠如（現在または予測）のコンフリクトを取得
GET /api/conflict/violations

# 特定航空機に関連するコンフリクトを取得
GET /api/conflict/aircraft/{callsign}

# コンフリクトアラートの統計情報を取得
GET /api/conflict/statistics

# システムヘルスチェック
GET /api/conflict/health
```

#### 使用例

```bash
# 全コンフリクトの取得
curl http://localhost:8080/api/conflict/all

# 白コンフリクト以上の取得
curl http://localhost:8080/api/conflict/filtered?level=WHITE_CONFLICT

# 緊急アラートの取得
curl http://localhost:8080/api/conflict/critical

# 統計情報の取得
curl http://localhost:8080/api/conflict/statistics

# WAKE H-M 再現シナリオをロードしたあと（docs/test-data/wake-heavy-medium-intrail.json）
curl -s http://localhost:8080/api/conflict/aircraft/MEDW01
# → requiredHorizontalSeparationNm=5.0, horizontalMinimumKind=WAKE, wakeLeaderCategory=H, wakeFollowerCategory=M, currentSeparationViolation=true
```

#### レスポンス例

```json
[
  {
    "callsignA": "ANA456",
    "callsignB": "JAL512",
    "riskLevel": 75.2,
    "timeToClosest": 45.5,
    "closestHorizontalDistance": 3.2,
    "closestVerticalDistance": 500.0,
    "conflictPredicted": true,
    "currentSeparationViolation": false,
    "alertLevel": "RED_CONFLICT",
    "requiredHorizontalSeparationNm": 3.0,
    "horizontalMinimumKind": "TERMINAL"
  }
]
```

---

## 環境構築

### クイックスタート（ローカル・推奨）

リポジトリルートで Backend + Frontend をまとめて起動できます（Java 21 / Node 18+）:

```bash
cd ..  # リポジトリのルートへ
./scripts/dev-up.sh
```

準備完了後、http://localhost:3333 を開き「**START WITH SAMPLE (サンプルで始める)**」をクリックしてください。詳細は [ルートの README.md](../README.md) を参照。

### クイックスタート（Docker・代替）

```bash
cd ..  # リポジトリのルートへ
docker compose up --build
```

詳細は [ルートの README.md](../README.md) を参照してください。

### 開発環境（ローカル実行・個別）

#### 前提条件

> [!CAUTION]
> Java 22/24では互換性の問題が発生するため、必ずJava 21を使用してください。

- Java Development Kit (JDK) 21
- Gradle 8.14.8以上（8.14.8推奨）

#### インストール手順

1. リポジトリのクローン
```bash
git clone https://github.com/HorusATC/Horus.git
cd Horus/Backend
```

2. アプリケーションのビルド
```bash
./gradlew build
```

> [!NOTE]
> Java 22/24がシステムのデフォルトになっている場合は、以下のように環境変数を設定してください：
> ```bash
> JAVA_HOME=/path/to/java21 ./gradlew build
> ```
> Macの場合は通常 `/Library/Java/JavaVirtualMachines/jdk-21.jdk/Contents/Home` にインストールされます。`./scripts/dev-up.sh` は `JAVA_HOME`・`java_home -v 21`・SDKMAN・`/usr/lib/jvm/*21*`・`~/jdk21`・PATH 上の Java 21 の順で探します。

3. アプリケーションの実行
```bash
./gradlew bootRun
```

4. APIドキュメントへのアクセス（開発者向け）
```
http://localhost:8080/docs.html
```

5. コンフリクトアラート機能のテスト
```bash
# 基本テストの実行
./gradlew test --tests "*ConflictDetectorTest"
```

6. 最適化されたリポジトリのテスト
```bash
# パフォーマンステストを含む全テストの実行
./gradlew test --tests "*AircraftRepositoryInMemoryTest"
```

## 動作確認

### バックエンドの実行

```bash
cd Backend
./gradlew bootRun
```

- 起動後、API ドキュメント: http://localhost:8080/docs.html
- デフォルトポート: **8080**

### フロントエンドの実行

別ターミナルで以下を実行（またはルートで `./scripts/dev-up.sh`）:

```bash
cd Frontend
npm ci
cp .env.sample .env.local   # 初回のみ。サンプル値（localhost:8080）のまま編集不要
npm run dev
```

- ブラウザ: http://localhost:3333
- フロントエンドは同一オリジン `/api/*` を呼び、Next.js の `rewrites` が `BACKEND_SERVER_IP` / `BACKEND_SERVER_PORT` の本バックエンドへ転送する（転送先はビルド時決定。`npm run dev` は起動時の環境変数。`.env.local` で変更可）
- アプリ内使い方ガイド `/help` の画面キャプチャ再生成は Frontend の `npm run help:screenshots`（本 Backend の API 契約は不変。[spec/20261227-help-screenshots](../spec/20261227-help-screenshots/spec.md)）

### 連携確認の手順

1. ルートで `./scripts/dev-up.sh`（または Backend / Frontend を個別起動）
2. ブラウザで http://localhost:3333 を開く
3. 「**START WITH SAMPLE (サンプルで始める)**」をクリックし、Controller に RJTT RNAV STAR 到着 5 機（OSHIMA1A / AKSEL1K / AROSA2C / AKSEL2C / GODIN2A、経路折れ線あり・ATIS 使用滑走路 34L）が表示され、いずれのラベルにも `UNABLE ALT` が無いことを確認。VAMOS 出発は別途「START VAMOS DEPARTURE SAMPLE」（34L 始端から `DEPART`・`DEP` 表示のあと SID）または `Frontend/data/quickstart-departure-sample.json` を JSON 読込

### フライトプラン機能のマニュアルテスト

- **サンプル JSON**: `docs/test-data/`（`scenario-load-minimal.json`、`wake-heavy-medium-intrail.json`、`spawn-with-flightplan-*.json`、quickstart 系など。Swagger は `http://localhost:8080/docs.html`）
- **実装計画・テスト網羅表**: リポジトリルートの [spec/20260509-t3-flight-plan-tests-docs/spec.md](../spec/20260509-t3-flight-plan-tests-docs/spec.md)（T-3）

主な API（全件は `openapi.json`）:

| メソッド | パス | 説明 |
|----------|------|------|
| POST | `/api/scenario/load` | シナリオ一括ロード（空域クリア＋複数機スポーン）。機体ごとの `spawnTime`（シミュレーション秒。`null`/省略/`0` = 即時、`1..86400` = 遅延。範囲外は 400 で空域・ATIS・保留キューを触らない）。応答は既存の `aircraftCount`（受理合計）に加え `spawnedCount`（即時）と `scheduledCount`（保留）。任意で機体ごとの `procedureId` / `transitionId`（`assign-procedure` と同じマッピング）と `atis` シード（例: RJTT `34L`）。省略時の ATIS 既定は 16R のまま。任意の `autoSpawn`（`AutoSpawnStartRequestDto` 同形: interval / maxAircraft / templates / 任意 seed / 任意 `templateWeights`）があるとき、既存 load 検証のあと・pause 前に検証し、`replacePendingDuringReset` 成功後に `/auto-spawn/start` と同ルールで ON（最初のスポーンは load sim 時刻 + interval）。欠如または `null` のときは従来どおり OFF＋リセットのみ。任意の `weather`（`{ cells: [...] }`・最大 20 円セル。各セルは `latitude` / `longitude` / `radiusNm` / `intensity` 必須、任意 `baseAltitudeFt` / `topAltitudeFt`、任意 `driftSpeedKt`（0..150 kt）/ `driftHeadingDeg`（0..360 真方位・進行方向。speed>0 なら heading 必須、heading ありなら speed 必須）。任意 `windProfile` は高度別風レベル最大 10・高度厳密昇順。各レベル `altitudeFt` 0..60000 / `directionDeg` 1..360 / `speedKt` 0..99）は autoSpawn 検証のあと・pause 前に検証し、成功 reset 内でセルとプロファイルを置換（weather 欠如／null、または `windProfile` 欠如／空配列はプロファイルクリア。cells 空はセルクリア。ドリフト elapsed も 0）。不正ブロックは空域・ATIS・auto-spawn・前回気象を触らない。セルは機体運動に影響しない（中心の sim 時刻移流のみ。[spec/20261227-weather-cell-drift-api](../spec/20261227-weather-cell-drift-api/spec.md)）。プロファイル読込中は ATIS セッション風は運動に効かない（[spec/20261227-weather-cells-api](../spec/20261227-weather-cells-api/spec.md)、[spec/20261227-wind-profile](../spec/20261227-wind-profile/spec.md)）。シミュ開始は別途 `POST /simulation/start`。遅延機は tick で `spawnTime` ちょうどにスポーン（`depart` もその時点で開始）。サンプル: [docs/test-data/scenario-load-staggered.json](docs/test-data/scenario-load-staggered.json) |
| GET | `/api/scenario/scheduled` | 遅延スポーンの保留一覧。`simTimeSeconds`（`SessionRecorder` と同じシミュレーション時計）、`scheduledCount`、`scheduled`（`spawnTime` 昇順・シナリオ順。各要素に `callsign` / `spawnTime` / `remainingSeconds` / 任意の `procedureId`・`aircraftType`・`origin`・`destination`） |
| GET | `/api/scenario/weather` | シナリオ合成気象。常に 200。`cellCount` と `cells`（シナリオ順。各要素は `latitude` / `longitude` / `radiusNm` / `intensity`、任意高度・任意 `driftSpeedKt` / `driftHeadingDeg` は null のときキー省略。緯度経度は現在の移流位置）。読込済みのときのみ `windProfile`（レベル配列）。気象なしは `0` / `[]`（`windProfile` キーなし）。リアルタイムフィードなし。Frontend はマウント時＋`LOCATION_UPDATE_INTERVAL` でポーリング（[spec/20261227-weather-refresh](../spec/20261227-weather-refresh/spec.md)、[spec/20261227-weather-cell-drift-api](../spec/20261227-weather-cell-drift-api/spec.md)） |
| PUT | `/api/scenario/weather` | セッション中の合成気象セル置換。ボディ `{ cells: [...] }`（load の `weather.cells` と同検証・最大 20。任意ドリフト欄含む。空配列でクリア）。成功時は GET 同形（`cellCount` / `cells` / 読込済みなら `windProfile`）。提出座標をその時点のアンカーとし elapsed を 0 に戻す。風プロファイルは変更しない（余分な `windProfile` キーは無視）。失敗時は前回セルを保持（[spec/20261227-weather-update-api](../spec/20261227-weather-update-api/spec.md)、[spec/20261227-weather-cell-drift-api](../spec/20261227-weather-cell-drift-api/spec.md)） |
| GET | `/api/scenario/wind-profile` | セッション中の高度別風プロファイル。常に 200。`{ levels: [...] }`（空なら `[]`）。各レベルは load の `weather.windProfile` と同形（[spec/20261228-live-wind-profile](../spec/20261228-live-wind-profile/spec.md)） |
| PUT | `/api/scenario/wind-profile` | セッション中の高度別風プロファイル置換。ボディ `{ levels: [...] }`（load の `weather.windProfile` と同検証・最大 10・高度厳密昇順。空配列でクリア）。成功時は GET 同形。次 tick から機体 GS／トラックに効く。失敗時は前回プロファイルを保持。セルは変更しない（[spec/20261228-live-wind-profile](../spec/20261228-live-wind-profile/spec.md)） |
| GET | `/api/scenario/auto-spawn` | 定期自動スポーンの状態。既定は OFF。`enabled` / `intervalSeconds` / `maxAircraft` / `templateCount` / `spawnedCount` / `skippedCount` / `nextSpawnSimTimeSeconds`（OFF 時 null）/ `simTimeSeconds` / `seed` / 任意 `templateWeights`（未設定時はキー省略） |
| POST | `/api/scenario/auto-spawn/start` | 定期自動スポーンを開始（または設定置換して再開）。ボディ: `intervalSeconds`（5..3600 シミュレーション秒）、`maxAircraft`（1..100・全ライブ機数）、`templates`（1..20・`SpawnWithFlightPlanDto` 形。`spawnTime` は無視。各要素に `initialPosition` 必須）、任意 `seed`、任意 `templateWeights`（templates と同長の整数 1..10。省略／null は従来どおり均等シャッフル周期。指定時は各テンプレを weight 回繰り返してから同一 seeded RNG でシャッフル）。長さ不一致や範囲外は 400。検証はシナリオ load と同じ（不正は 400、未知 procedure は 404）で、失敗時は現状態を触らない。最初のスポーンは `startSimTime + intervalSeconds`、以降はシミュレーション秒間隔。ポーズ中は sim が進まないためスポーンしない。速度倍率は間隔に影響しない。コールサインはテンプレ先頭英字＋900..999（衝突・枯渇はスキップ計上）。上限到達もスキップ（追いつきバーストなし） |
| POST | `/api/scenario/auto-spawn/stop` | 自動スポーンを停止（冪等）。既にスポーン済みの機体は残す。`POST /api/scenario/load` 成功時はいったん OFF＋リセットし、リクエストに有効な `autoSpawn` があればその設定で再 ON |
| POST | `/api/aircraft/spawn-with-flightplan` | 1 機スポーン＋フライトプラン。任意 `procedureId` / `transitionId`（シナリオ load と同じ） |
| POST | `/api/aircraft/{callsign}/flightplan` | 既存機にフライトプランを付与・差し替え |
| GET | `/api/aircraft/{callsign}/flightplan` | ナビモード・残ウェイポイント等 |
| POST | `/api/aircraft/{callsign}/direct-to` | Direct To |
| POST | `/api/aircraft/{callsign}/altitude-constraint` | 残ウェイポイントへの通過高度制限の設定・更新・解除。ボディ: `fix`（残ルートの先頭一致・大文字小文字無視）、`constraint`（`AT` / `AT_OR_ABOVE` / `AT_OR_BELOW` / `NONE`）、`altitudeFt`（非 `NONE` で 1–45000 必須、`NONE` では省略）。`BETWEEN` は 400。航法モード・現在 WP index・手続き垂直誘導はリセットしない。手続き機は `unreachableAltitudeConstraints` を即時再計算。解除も同一パス（セッション `byPathPattern` 一本化）。詳細は [spec/20261220-crossing-altitude-restriction-api](../spec/20261220-crossing-altitude-restriction-api/spec.md) |
| POST | `/api/aircraft/{callsign}/hold` | Hold At Fix。任意の `inboundCourseDeg`（0以上360未満）、`legMinutes` または `legNm`（同時指定不可。省略時 4.0 NM）、`turnDirection` `LEFT`/`RIGHT`（省略時 RIGHT）、任意の `efcTime` / `eatTime`（厳密 4 桁 HHMM `0000`–`2359`。独立。省略 / blank は従来どおりキー省略。不正は 400）、任意の `asPublished`（`true` のとき省略した入方向・旋回・レグのみ STAR 公示ホールディングから埋める。明示フィールド優先。速度制限・最低高度は適用しない。欠落 / null / false と公示なし fix は従来既定。詳細は [spec/20261227-hold-as-published-api](../spec/20261227-hold-as-published-api/spec.md)）。省略時の入方向は Fix 名ハッシュ（運用コースではない）。フィックス到着時の針路で AIM 進入セクター（DIRECT／TEARDROP／PARALLEL）を選び、合流後に標準率（min(3°/s, バンク30°)）のレーストラック。風欠測時は無風と同一。風ありではレーストラックのインバウンド／アウトバウンド直線レグで `TrackCourse`（WCA + cross-track 収束）を使い、旋回は `FlyHeading`。インバウンド通過はフィックスアビームの along-track 交差（\|xtk\|≤1 NM）。時間レグはアビーム／ロールアウト後に計時。風ありの時間レグは AIM 5-3-8 直接フィードバックでアウトバウンド計時を補正し、オーバーレイ出方向長も補正後時間×GSに追従（無風・CALM・距離レグは従来どおり）。詳細は [spec/20261227-hold-leg-timing-wind](../spec/20261227-hold-leg-timing-wind/spec.md)。EFC 詳細は [spec/20261220-hold-efc-api](../spec/20261220-hold-efc-api/spec.md)。EAT 詳細は [spec/20261220-hold-eat-api](../spec/20261220-hold-eat-api/spec.md)。風一貫は [spec/20261123-hold-handoff-wind](../spec/20261123-hold-handoff-wind/spec.md) |
| POST | `/api/aircraft/{callsign}/final-approach` | 最終進入延長線上の会合点へ向かい、到達後に進入コース針路へ移る。横風時は会合後の `HEADING` で WCA を掛け、地上トラックを進入コースに沿わせる（`JOIN FINAL` 要求形は不変） |
| POST | `/api/aircraft/{callsign}/go-around` | 進入復行。滑走路方位のまま上昇（上昇高度は現在高度より 500 ft 以上、末端から 120NM 以内） |
| GET | `/api/procedures?airport=RJTT` | RJTT SID/STAR カタログ一覧（スライス 1 の RNAV STAR 15・VAMOS・VISIP に加え、スライス 3 の RJTT RNAV SID 66。VISIP は一覧に含むが割当不可）。`airport=RJAA` はスライス 3 の 48 本。Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made. |
| GET | `/api/procedures/{id}` | 手続き詳細（レグ・公示真方位・高度。Hold 行はカタログのみ） |
| POST | `/api/aircraft/{callsign}/assign-procedure` | SID/STAR を飛行計画へ割当（ボディ: `procedureId`、任意 `transitionId`、任意 `cruiseAltitude` / `cruiseSpeed`）。成功時に既存 FlightPlanWaypoint 列へ載せる。クルーズ省略時の SID はパス上の最高上昇制約以上をクリア高度にする（既定 10000 ft へ途中降下しない）。割当機は公示高度制約を機種上限率で先読み誘導する（制約なし中間フィックスでも後続 AT / at-or-below があるときはクルーズへ戻さず高度を保持し、先の AT / at-or-below を越えて上昇せず、降下は残パスが 1640 ft/min を要求する just-in-time TOD）。通過は現行 fly-by の初回のみで評価し、遅延通過やフィックスへのループバックはしない。到達不能判定は実際に飛ぶ経路（SID は VA＋旋回幾何、STAR は中間 fly-by コーナーカット）・開始→クルーズの速度プロファイル・通過と同じ許容帯（AT ±100、at-or ±50）で行い、届かない制約だけを位置 API の加算フィールド `unreachableAltitudeConstraints` に載せる（割当で立てたフラグを帯内通過で消す偽陽性は出さない）。手続き外の plain `setFlightPlan` 機は高度制約が満たされるまでウェイポイントに留まる（main とビット同一）。VAMOS 滑走路 SID には TATEYAMA / DRAKY、スライス 3 の SID には同一 family・`connectsAt`＝終端 Fix のトランジションを指定可。VA は公示 AT_OR_ABOVE 到達まで真方位を保持してから DF/TF。飛行計画／STAR の再割当は JOIN FINAL の進入コースを消す。KIAS・VISIP 飛行・公示ホールド自動・1640 ft/min 超の率は未実装 |
| POST | `/api/aircraft/{callsign}/depart` | 出発・初期上昇。カタログ物理進入端（TORA 始端）へ置き、標高+35 ft・滑走路真方位（FLY RUNWAY HEADING）で指定高度へ上昇。任意 `initialHeadingDeg` は DER 標高+400 ft まで滑走路方位を維持してから旋回。地上滑走・SID・V 速度なし。上昇は開始高度より 500 ft 以上（1,000–45,000）。RJTT 05 可。位置 API に `initialClimb`。出典: FAA JO 7110.65 5-8-2 / 5-8-3 NOTE 1。針路は真方位（磁偏差なし）。200 ft/NM 勾配は既存上昇率任せ |
| POST | `/api/aircraft/{callsign}/tower-handoff` | タワー移管。`HEADING` で末端 10NM 以内、かつライブと同じ `KinematicStep`（風・WCA・トラック）で予測した軌道が末端 0.5NM 以内を通ること。末端 0.5NM 以内でも `HEADING` は必須。距離・モード・予測の検証がすべて通ってから `DEPART` 状態を終える（拒否時は `initialClimb`・延期針路・MSAW 廊を残す）。移管後の進入指示は 409。末端 0.5NM 以内でシミュレーションから外れる |
| POST | `/api/aircraft/{callsign}/emergency` | 緊急事態フラグの設定・解除。ボディ: `{ "emergency": "NONE"|"MAYDAY"|"PAN_PAN" }`（trim・大文字化。`NONE` でクリア）。成功時 `EmergencyResponseDto`。不正値は 400、未知機は 404、タワー移管後は 409 `APPROACH_CONTROL_RELEASED`。`squawk` とは独立（相互に書き換え・導出しない）。詳細は [spec/20261220-emergency-flag-api](../spec/20261220-emergency-flag-api/spec.md) |
| POST | `/api/aircraft/{callsign}/sector-handoff` | セクター移管フラグの設定・解除。ボディ: `{ "handedOff": true\|false }`（`@NotNull`。欠落・null は 400）。成功時 `SectorHandoffResponseDto`（`success` / `callsign` / `sectorHandoff`）。空白コールサインは 400、未知機は 404、タワー移管後は 409 `APPROACH_CONTROL_RELEASED`。表示／調整用のみで機体は削除せず、フラグ ON でも高度・速度・針路等の ATC 指示は受け付ける。飛行計画の `WaypointAction.HANDOFF` 通過でも自動で `true`（`REMOVE_AIRCRAFT` の削除挙動は不変）。`towerHandoff` / `emergency` とは独立。詳細は [spec/20261220-sector-handoff-api](../spec/20261220-sector-handoff-api/spec.md) |
| POST | `/api/aircraft/{callsign}/resume-navigation` | フライトプラン経路再開。SID VA 中の Resume は VA を維持し（射影は `HEADING` + `procedureVaActive`）、公示 AT_OR_ABOVE まで次フィックスへ進めない |
| GET | `/api/atis` | 空港ごとの使用滑走路・ATIS 情報識別・合成本文・選択可能滑走路・加算の整数 `revision`（セッション開始は 0。当該空港の GET 表現が変わる成功更新で +1。共有風の更新では風欄／本文が変わる各空港の `revision` も進む）。既定は各空港 16R / A（`DEFAULT_RUNWAY` は変更しない）。風は欠測（`windAvailable: false`）。QNH も欠測（`qnhAvailable: false`、`qnhHpa` 省略）。任意で `windDirectionDeg` / `windSpeedKt`（真方位・ノット。磁方位変換なし）と空港ごとの `qnhHpa`（hPa）。視程・雲等は未実装。シナリオ load は一旦既定に戻したあと、任意の `atis` シードを適用する |
| PUT | `/api/atis/{airportIcao}` | 使用滑走路を更新（`runwayInUse` 必須）。任意 `wind`（`{ directionDeg, speedKt }` / CALM `speedKt: 0` / 欠測 `null`）。任意 `qnhHpa`（整数 850–1100 / 欠測 `null`）。任意 `expectedRevision`（キー省略時は現行どおり無条件更新。キーありで現在の `revision` と不一致なら状態を変えず **409**、本文は現在の空港オブジェクト + `message`）。風の値が変わると両空港の情報識別を 1 つ進める（共有一様風）。QNH が当該空港で変わると**その空港だけ**識別送り。キー省略は既存どおり風／QNH を変えない。範囲外は 400。JOIN FINAL／復行／`DEPART`／タワー移管／Hold／位置 API の契約は変更しない（高度・IAS→TAS・MSAW／STCA の垂直判定は QNH を見ない。RJTT 05 への JOIN FINAL のみ着陸不可で 400） |
| GET | `/simulation/speed` | シミュレーション時間倍率と実時間ティック間隔（ms） |
| PUT | `/simulation/speed` | JSON `{"speedMultiplier": …}`（必須。欠落・`null` は 400）。値は離散プリセットのみ（`0.25` / `0.5` / `1` / `2` / `4` / `10`）。他は 400 |
| GET | `/api/session/tracks.csv` | 現セッションの航跡サンプル（CSV）。シナリオ `POST /api/scenario/load` 成功でリセット。シミュ実行中の tick のみ追記。Frontend の `rewrites` が同じパスで転送し、Operator 画面の SESSION RECORDING から保存できる |
| GET | `/api/session/events.jsonl` | 操作入力と STCA/MSAW/気象アラートの発生・解除・強度・トリガ変化（JSONL。`kind` は `OPERATOR_INPUT` / `CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE` / `WEATHER_ALERT_CHANGE`）。`GET` と `/api/session/**` は記録しない。失敗要求も status 付きで残る |
| GET | `/api/session/summary` | シナリオ名、開始時刻、サンプル/イベント数、捨てた件数、上限。未 load 時は `scenarioName: null`。対応していないメソッドは 405 `METHOD_NOT_ALLOWED`（`Allow: GET`） |
| GET | `/api/session/report` | セッション集計（操作回数・STCA/MSAW/気象アラート・エピソードと継続秒）と `scoring`（v1 整数採点・等級・5 行減点内訳）。加算の `weather`（`episodeCount` / `insideEpisodeCount` / `predictedOnlyEpisodeCount` / `totalAlertSeconds` / `insideSeconds` / `predictedSeconds` / `peakIntensity` / `aircraft[]`。空はゼロ・`peakIntensity: null`・`aircraft: []`。OpenAPI `required` 外）。気象は採点減点に入らない。未 load（`startedAtUtc == null`）はゼロ埋め 200（採点は 100/A）。GET は記録しない。対応していないメソッドは 405 |

セッション記録（v1）は Backend メモリのみ（再起動で消える）。上限は航跡 720,000 サンプル・イベント 100,000 件・要求本文 64 KiB（超過分は古いものから破棄し `dropped*` に計上、本文は切って `bodyTruncated`）。永続化は範囲外。

`GET /api/session/report` は 5-2 の記録から事実の件数・継続秒と、加算の `scoring`（`rulesVersion: "v1"`）を返す。STCA/MSAW/気象は変化イベントからエピソードを再構成し、レベル・トリガ遷移（WHITE↔RED、LOW↔MSA、INSIDE↔PREDICTED・強度変化）ではエピソードを切らない。気象の `weather` は常に返し、INSIDE / PREDICTED 秒と peakIntensity（`MODERATE`|`HEAVY`|`EXTREME`|null）を含む（[spec/20261227-session-report-weather](../spec/20261227-session-report-weather/spec.md)）。採点はエピソードごとの peak 重症度（WHITE vs RED、MSA vs LOW）と間隔違反秒から整数減点し、`score = max(0, 100 - totalDeduction)`・等級 A–F。気象・操作・効率は採点外。操作件数は pathPattern 別の 2xx / 非 2xx を辞書順配列で返す。セッション有無は summary と同じく `startedAtUtc` で表す。

滑走路カタログ（`fix/runways.json`）は RJTT の A/B/C/D（16R/34L、16L/34R、04/22、05/23）と RJAA の A/B（16R/34L、16L/34R）の **12 末端**を調査値で保持する。`heading` は AD 2.12 の **真方位（TRUE BRG）** を `double` で保持（例: RJTT 16R = 149.88）。進入端座標は着陸進入端（変位がある 16R/16L/34R は変位後）。`GET /ats/runways` の既存キーは維持し、件数は 12。任意キーとして `usableForLanding` / `source` / `ldaM` 等を加算する。

**16R 数値の訂正（識別子と ATIS 既定 16R/A は維持）**: 旧 RJTT 16R は方位 163・長さ 3360 m・進入端 35.553/139.781（3360 m は 16L/34R の寸法）だったが、調査値は方位 149.88・長さ 3000 m・着陸進入端 35.55624167/139.77171944。旧 RJAA 16R は方位 155・進入端 35.7647/140.3864、調査値は方位 149.50・進入端 35.77438889/140.36829167（長さ 4000 m は一致）。

**RJTT 05** は AD 2.13 どおり着陸不可（`usableForLanding: false`）。`JOIN FINAL` は 400。復行・`DEPART` の 05 指定は拒否しない。MSAW 進入廊と Frontend の進入端距離は着陸可能末端のみ。

**初期上昇（`DEPART`）** — [spec/20261122-initial-climb](../spec/20261122-initial-climb/spec.md):

- 機体を物理進入端へ**訓練用に移動**して空中開始する（連続タクシーではない）。高度は当該端標高 + 35 ft。
- 既定針路はカタログ真方位。横風では機首は滑走路方位のままトラックが偏流してよい（WCA なし）。
- IAS 指示があれば維持。無ければ指示 GS 180 kt。
- `initialClimb` 中かつ出発端から滑走路方位に沿って 5 NM・左右 1.0 NM の廊内では MSAW を抑制する（plain DEPART はこの廊のみ）。
- シナリオ読込の任意 `depart` シードは、手続き割当のあと既存 `DEPART` 相当を適用し、VA 高度で SID へ自動移行する（`POST /depart` 契約は変えない）。**DEPART+SID（VA 手戻し）** のときだけ、始端から 8 NM 以内かつエリア MSA 未満で廊外も抑制する（上昇距離の導出は `InitialClimbGeometry.MSAW_SID_DEPARTURE_PHASE_RADIUS_NM`。MSA 到達・半径外・SID 離脱・MSA 未満クリアで恒久解除。到着機には武装しない）。
- 拒否されたタワー移管は `DEPART` 状態（延期針路・滑走路方位・MSAW 抑制の根拠）を消さない。[spec/20261123-nav-mode-validate](../spec/20261123-nav-mode-validate/spec.md)。

**航法モード（横方向）** — [spec/20261123-nav-mode-validate](../spec/20261123-nav-mode-validate/spec.md):

- 内部は判別可能な単一モード型（`LateralNavigation`）。位置 API の `navigationMode`（`FLIGHT_PLAN` / `HEADING` / `DIRECT_TO` / `HOLDING`）と `goAround` / `initialClimb` / `towerHandoff`、および飛行計画応答の `procedureVaActive` は射影であり、既存キーの意味は有効指示の経路で変えない。
- 横方向指示は検証してから一度に代入する。拒否された指示は機体スナップショットを変えない。

**対向派生**（`deriveReciprocal`）は、JSON に対向 designator が無いときだけのフォールバック。12 末端が揃っている現行カタログでは派生末端は作らない。

**出典と発効日（公式 AIP in force 未照合）**: 定義源は JCAB AIP Japan AD 2.12 / AD 2.13。本リポジトリの値は、ログイン無しで読める AD 2.12 PDF 写し（RJTT 頁フッタ `EFF: 28 NOV 2024`、RJAA 頁フッタ `EFF: 2 OCT 2025`）と [AirBinder RJTT](https://airbinder.jp/airports/rjtt/) / [RJAA](https://airbinder.jp/airports/rjaa/) の AIRAC 2611（本文 2026-10-29、有効 2026-10-29 00:00 JST 〜 2026-11-26 00:00 JST）から採録した。**公式の AIP in force（AIS JAPAN / SWIM）とは照合していない。公式値であると主張しない。** 詳細と Python クロスチェックは [spec/20261122-runway-catalog](../spec/20261122-runway-catalog/spec.md)。

**一様風と対地速度（フェーズ 6-1）** — [spec/20261122-uniform-wind](../spec/20261122-uniform-wind/spec.md):

- セッション全体で 1 組の水平風（高度差・突風・シアーなし）。既定は **欠測** で、風導入前と同一の位置・針路・GS・待機オーバーレイ・最終進入指示になる。
- 風向は **吹き来る真方位**（METAR 場外と同趣旨。磁偏差モデルなし・自動滑走路選定なし）。
- `WindTriangle` が TAS・針路・風から **GS とトラック** を決め、位置はトラック方向へ進む。`vector.groundSpeed` は常に |GS|。IAS／Mach／GS 指示は無風時と同じ換算境界に風を足すのみ（Mach は ISA の音速×Mach → TAS）。
- **WCA（一次の風向修正角）**: `Guidance.TrackCourse` のときだけ適用（`JOIN FINAL` 会合後、待機レーストラックのインバウンド／アウトバウンド直線レグ）。コース維持時は cross-track も閉じる。旋回は `FlyHeading`（機首方位の標準率）。時間レグのアウトバウンド計時風補正（AIM 5-3-8 直接フィードバック）は [spec/20261227-hold-leg-timing-wind](../spec/20261227-hold-leg-timing-wind/spec.md)。[spec/20261123-hold-handoff-wind](../spec/20261123-hold-handoff-wind/spec.md)。
- ATIS 本文（風×QNH の 4 通り）: 両方欠測 `WIND AND WEATHER NOT AVAILABLE.`／風のみ（または `WIND CALM.`）+ `WEATHER NOT AVAILABLE.`／QNH のみ `WIND NOT AVAILABLE.` + `QNH NNNN.`（4 桁ゼロ埋め）／両方あり 風行 + `QNH NNNN.`（`WEATHER NOT AVAILABLE.` は置かない）。QNH は空港ごと（[spec/20261122-atis-qnh](../spec/20261122-atis-qnh/spec.md)、気象庁 航空気象通報式・FAA 2-9-3 / 3-10-1）。位置 API は任意 `vector.track`（無風では `heading` と一致）。
- PHAK 例の独立対照: `scripts/wind_triangle_reference.py`（Java `WindTriangleTest` と突合）。
- 日本海岸線再生成: `scripts/generate_japan_outline.py`（下記 `japan-outline.json` 節。Natural Earth 1:10m land / public domain）。
- **風場抽象（挙動不変）** — [spec/20261227-wind-field-abstraction](../spec/20261227-wind-field-abstraction/spec.md): 機体運動は `WindField.windAt(lat, lon, altitudeFt)` → `HorizontalWind` を読む。プロファイルなしの本番実装は `UniformWindField`（セッション `UniformWind`）。ATIS の報告風は従来どおり `UniformWind`（`AtisService.getSessionWind` / `UniformWindField.reportedSurfaceWind`）。
- **シナリオ合成気象セル（機体影響なし）** — [spec/20261227-weather-cells-api](../spec/20261227-weather-cells-api/spec.md): `POST /api/scenario/load` の任意 `weather.cells` と `GET /api/scenario/weather`。ドメイン口は `WeatherCellProvider`（実装 `ScenarioWeatherStore`）。合成・シナリオ設定のみ。リアルタイムフィードなし。セルはまだ機体運動に使わない。セッション中のセル置換は `PUT /api/scenario/weather`（[spec/20261227-weather-update-api](../spec/20261227-weather-update-api/spec.md)）。任意ドリフトで中心が sim 時刻とともに移流する（[spec/20261227-weather-cell-drift-api](../spec/20261227-weather-cell-drift-api/spec.md)）。
- **気象セル進入アラート** — [spec/20261227-weather-alert](../spec/20261227-weather-alert/spec.md): `WeatherAlertDetector` が位置応答へ任意 `weatherAlert`（`intensity` / `trigger: INSIDE|PREDICTED`）を載せる。水平は `radiusNm + 0.001` NM inclusive、高度は欠如 base=0 / top=60000。予測は対地トラック直線 120 s（解析掃引。ドリフト中は相対水平速度）。LIGHT は対象外。セッション記録・MSAW・コンフリクト・運動は不変。セルなしはキー省略。Frontend は `WX` / `WX?` と強度色リングで表示（[spec/20261227-weather-alert-display](../spec/20261227-weather-alert-display/spec.md)）。
- **シナリオ高度別風** — [spec/20261227-wind-profile](../spec/20261227-wind-profile/spec.md): 任意 `weather.windProfile`。`AltitudeWindProfileField` が高度で速度線形・方位最短弧補間（端点クランプ、ちょうど 180° は時計回り）。ドメイン口は `WindFieldProvider`（実装 `ScenarioWindProfileStore`）。プロファイル読込中は ATIS 風変更が機体運動に効かない。ATIS GET/PUT 契約は不変。セッション中の差し替えは `GET`/`PUT /api/scenario/wind-profile`（[spec/20261228-live-wind-profile](../spec/20261228-live-wind-profile/spec.md)）。

統合テスト: `src/test/java/.../FlightPlanApiIntegrationTest.java`、`SimulationSpeedIntegrationTest.java`（`fixtures/scenario-load-minimal.json` は [docs/test-data/scenario-load-minimal.json](docs/test-data/scenario-load-minimal.json) と同一内容）、`WakeHeavyMediumIntrailScenarioIntegrationTest.java`（[docs/test-data/wake-heavy-medium-intrail.json](docs/test-data/wake-heavy-medium-intrail.json) の WAKE H-M）。境界・検出器一致は `WakeDetectorApiAgreementTest.java`。200 機 `nextStep` 計測は `NextStepTwoHundredAircraftPerformanceTest.java`（1 ティック平均 100ms 超で失敗。多くの環境で 1ms 未満）。200 機 `getAllConflictAlerts` 計測は `ConflictDetectionTwoHundredAircraftPerformanceTest.java`（API と同経路、平均 100ms 超で失敗。README のコンフリクト目安と整合）。

## プロジェクト構造

プロジェクトはクリーンアーキテクチャに基づき、以下のレイヤーで構成されています：

```
jp.ac.tohoku.qse.takahashi.AtcSimulator/
├── application/                # アプリケーションレイヤー
│   ├── AircraftFactory.java         # DTO→ドメイン変換
│   ├── AircraftRadarService.java
│   ├── ConflictAlertService.java    # ★ コンフリクトアラートインターフェース
│   ├── ConflictAlertServiceImpl.java # ★ コンフリクトアラート実装
│   ├── GetAllAircraftLocationsWithRiskUseCase.java  # 位置情報 JSON 取得ユースケース
│   ├── EtaCalculator.java           # 動的 ETA（残ルート距離 / 対地速度）
│   ├── ScenarioService.java         # シナリオ実行インターフェース
│   ├── ScenarioServiceImpl.java    # シナリオ実行実装
│   └── aircraft/
│       └── AircraftRadarServiceImpl.java
├── config/
│   ├── SimulationState.java           # シミュレーション実行/一時停止（注入可能）
│   ├── SimulationTiming.java          # 速度倍率・ティック間隔
│   ├── SimulationTickScheduler.java   # 壁時計ティック
│   ├── AtcSimulatorApplicationConfig.java
│   ├── AtcSimulatorDomainConfig.java  # ドメイン Bean・スケジューラ設定
│   ├── ConflictDetectionConfig.java
│   └── WebConfig.java
├── domain/model/
│   ├── aggregate/airspace/          # AirspaceManagement（シナリオ駆動）
│   ├── entity/
│   │   ├── aircraft/
│   │   ├── airport/                     # Airport・RunwayDefinition・AirportDirectory・RunwayDataSource
│   │   ├── procedure/                   # InstrumentProcedure・ProcedureDirectory
│   │   └── fix/
│   │       ├── FixPositionRepository.java  # Fix 位置取得インターフェース
│   │       └── RouteDataRepository.java    # 経路提案用（waypoint / ATS・RNAV / 空港 ARP）
│   ├── service/
│   │   ├── conflict/
│   │   │   ├── ConflictDetector.java      # interface（ネスト ConflictPair）
│   │   │   └── ConflictDetectorImpl.java  # CPA 危険度評価実装
│   │   └── msaw/                        # MsawDetector・MsaDataSource・MsaArea・MsaLatLon
│   └── valueObject/
│       ├── Airport/                     # AirportIcao / AirportIata
│       └── Position/GeoPoint.java       # ARP 用（Longitude 正規化なし）
├── infrastructure/
│   ├── fix/
│   │   ├── AirportCatalog.java          # airports.json ⊕ runways.json（AirportDirectory）
│   │   ├── MsaCatalog.java              # msa-areas.json（MsaDataSource）
│   │   ├── RunwayCatalog.java           # runways.json（RunwayDataSource）
│   │   ├── ProcedureCatalog.java        # aip SID/STAR（ProcedureDirectory）
│   │   └── AtsRouteFixPositionRepository.java  # Fix・ATS 経路データ
│   └── persistence/inMemory/
│       └── AircraftRepositoryInMemory.java
├── interfaces/
│   ├── api/
│   │   ├── AtsRouteController.java
│   │   ├── ConflictAlertController.java
│   │   ├── ControlAircraftController.java
│   │   ├── AtcClearanceController.java
│   │   ├── CreateAircraftController.java
│   │   ├── LocationController.java
│   │   ├── ScenarioController.java      # シナリオ一括ロード API ✅
│   │   ├── FlightPlanController.java   # spawn-with-flightplan, flightplan CRUD, direct-to, altitude-constraint, resume-navigation
│   │   └── SimulationController.java
│   └── dto/                             # HTTP 境界専用 DTO（ControlAircraftDto 等）
└── shared/
    ├── dto/                             # application も参照する共有 DTO（AircraftLocationDto・FlightPlanDto 等。T-5 スライス 3）
    ├── constants/AtcSimulatorConstants.java  # EARTH_RADIUS の単一ソース
    └── utility/
        ├── GeodeticUtils.java               # haversine / 短距離は平面近似へ委譲
        └── PositionUtils.java               # 平面近似（east/north）の単一実装
```

### ドキュメント構成

- **設計ドキュメント** (`docs/design/`): 機能の仕様・アーキテクチャを定義
- **実装計画** (`spec/`): 設計に基づくタスク分解と進捗管理（各計画は `spec/{feature}/spec.md`）

**完了済み**: [backend-redesign](../spec/20260308-backend-redesign/spec.md)（クリーンアーキテクチャ再設計、Phase 1〜7 完了）。新機能の実装時は [spec/](../spec/) を参照。

## 主要コンポーネント

### 1. ドメインモデル

#### 航空機エンティティ

航空機の状態と振る舞いを表現します。

**主要クラス**:
- `Aircraft.java` - 航空機インターフェース
- `AircraftBase.java` - 基本的な航空機の実装
- `CommercialAircraft.java` - 商用航空機の実装

**主な機能**:
- 位置情報の更新
- 速度ベクトルの計算
- 管制指示の反映
- 航跡の計算

#### 値オブジェクト

不変の値を表現します。

**主要クラス**:
- `AircraftPosition.java` - 航空機の位置
- `AircraftVector.java` - 航空機の速度ベクトル
- `InstructedVector.java` - 指示された速度ベクトル
- `Callsign.java` - 航空機のコールサイン
- **★ `RiskAssessment.java` - コンフリクトリスク評価結果**
- **★ `AlertLevel.java` - アラートレベル列挙型**

### 2. アプリケーションサービス

ドメインモデルを操作するためのサービスを提供します。

**主要クラス**:
- `AircraftRadarService.java` - 航空機の位置情報取得サービス
- `ScenarioService.java` / `ScenarioServiceImpl.java` - シナリオ実行サービス（`application` 層に配置）
- `AircraftFactory.java` - DTO からドメインオブジェクトへの変換（`shared/dto`。T-5 スライス 3）
- `GetAllAircraftLocationsWithRiskUseCase.java` - レーダー表示用の位置情報（JSON）取得ユースケース（毎ポーリングで動的 ETA を再計算。`shared/dto`）
- `EtaCalculator.java` - フライトプラン残距離と対地速度から ISO-8601 UTC ETA を算出（`HOLDING` / 低速時は empty → 格納 ETA にフォールバック）
- `RouteSuggestionService.java` - 空港間の ATS/RNAV グラフ経路提案（`RouteDataRepository` に依存。T-5 スライス 1）
- `AtisService.java` - ATIS 状態（`AirportDirectory` に依存。T-5 スライス 2）
- `ProcedureSpawnSupport.java` - スポーン時の任意 procedure 解決（`ProcedureDirectory` に依存。T-5 スライス 3）
- **★ `ConflictAlertService.java` / `ConflictAlertServiceImpl.java` - コンフリクトアラート管理**（`shared/dto`。T-5 スライス 5）

### 3. ドメインサービス

- **★ `ConflictDetector.java` / `ConflictDetectorImpl.java` - コンフリクト検出** (`domain/model/service/conflict/`。T-5 スライス 5)
- `MsawDetector.java` - MSAW 検出（`MsaDataSource` / `RunwayDataSource` に依存。T-5 スライス 2）

**共有ユーティリティ** (`shared/utility/`):
- **★ `GeodeticUtils.java` - 測地計算ユーティリティ**（短距離は平面近似、長距離は haversine。haversine の実装はこのクラスのみ）
- **`PositionUtils.java` - 位置・平面近似**（平均緯度で経度を補正する平面近似の唯一の実装。CPA の相対位置もここから取る）
- 地球半径は `shared/constants/AtcSimulatorConstants.EARTH_RADIUS`（6378.1 km）の 1 か所のみ

### 4. インフラストラクチャ

データの永続化とシステムリソースへのアクセスを提供します。

**主要クラス**:
- **★ `AircraftRepositoryInMemory.java`** - インメモリ航空機リポジトリ (`infrastructure/persistence/inMemory/`)
- **`AirportCatalog.java`** - 空港カタログ (`infrastructure/fix/`)。`AirportDirectory` を実装
  - 読み込み元: `fix/airports.json`（104 空港。ARP は AIP Japan AD 2.2 を小数 4 桁 HALF_UP。照合日 2026-12-13。写し: `https://nagodede.github.io/aip/japan/documents/<ICAO>_full.pdf`）。`RunwayCatalog` の滑走路と ICAO で結合して `Airport` を作る
  - 値型: `AirportIcao` / `AirportIata`（HTTP 境界の `parse` のみが trim・大文字化）。ARP は `GeoPoint`（`Longitude` の wrap 正規化を避ける）
  - 起動時に未知の滑走路 ICAO・ICAO 重複・同一 ARP・日本外接矩形外を失敗させる
  - `GET /ats/airports` は `AirportCatalog.toApiMaps()` が組み立てる（`AtsRouteController` が返す）。キー順は `icaoCode`・`latitude`・`longitude`・`name`・（ある場合）`iataCode`、ICAO 昇順
- **`MsaCatalog.java`** / **`RunwayCatalog.java`** - MSAW / 滑走路カタログ。それぞれ `MsaDataSource` / `RunwayDataSource` を実装（T-5 スライス 2）
- **`AtsRouteFixPositionRepository.java`** - Fix 位置・ATS 経路データ (`infrastructure/fix/`)。`FixPositionRepository` と `RouteDataRepository` を実装。経路提案用の空港 ARP 参照はコンストラクタで渡す `AirportCatalog` へ委譲
  - 読み込み元: `fix/waypoints.json`, `fix/radio_navigation_aids.json`, `fix/ats_lower_routes.json`, `fix/rnav_routes.json`, `fix/japan-outline.json`（空港 JSON は読まない）
  - **日本海岸線 (`japan-outline.json`)** — [spec/20261227-japan-coastline-detail](../spec/20261227-japan-coastline-detail/spec.md): Natural Earth 1:10m land（[Natural Earth](https://www.naturalearthdata.com/)、**public domain**）を lon 122–154E / lat 20–46N でクリップし、韓国・中国・ロシア本土、根室海峡以北の千島・樺太、鬱陵島（lat 37.2–37.85 / lon 130.4–131.2）、バタン諸島付近（lat 22.5 未満かつ lon 124 未満）を除外したリング配列 `[[lat, lon], ...][]`。座標は小数 3 桁。再生成（アプリ実行時依存ではない。開発用に `shapely` / `pyshp` が必要）:

```bash
pip install shapely pyshp
python3 Backend/scripts/generate_japan_outline.py
```

既定は tolerance `0.007` deg・min area `0.0008` deg²。生の Natural Earth ZIP はコミットしない。`GET /api/ats/route/all` の `japanOutline` 形は不変。
  - SID/STAR カタログのコミット済み正本は `aip/rjtt-sid-star-20261101.json`（スライス 1）と `aip/slice3-20261101.json`（スライス 3）。`processResources` が両方を classpath の `fix/` へコピーし、`ProcedureCatalog`（`ProcedureDirectory` 実装）が結合して読む（スライス 1 は上書きしない）。Docker はリポジトリルートを build context にし `aip/` を含める
  - 第二スライス目録は `aip/slice2-20261101.json`（レグは空。不足プレート一覧）。利用者向け出発サンプルは `docs/test-data/quickstart-departure-sample.json`（Frontend と同内容）。VISIP・従来方式プレートは未コード
  - SID/STAR 出典: Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made.
  - 経路提案グラフは各ルートの隣接 Fix 同士の辺のみ。ウェイポイントが **ルート定義に一度も出現しない**と最寄り Fix がグラフに載らず A\* が失敗し二点フォールバックになる。欠落は `rnav_routes.json` に **`_HORUS_GAP_*`** のブリッジ区間（各空港の最寄りウェイポイント［`AirportCatalog` の ARP 基準］から、距離最短の既存グラフノードへ 1 本つなぐ訓練用ギャップ埋め）で補う。**テンプレ既定 O/D はすべて連結になるよう一括整備済み**（運航の公式ルート複製ではない）。

### 5. インターフェース

外部とのインターフェースを提供します。

**主要クラス**:
- `ControlAircraftController.java` - 航空機制御APIエンドポイント（パイロット操縦目標）
- `AtcClearanceController.java` - 管制クリアランスメモ記録API（`instructedVector` とは別）
- `CreateAircraftController.java` - 航空機作成APIエンドポイント
- `LocationController.java` - 位置情報取得APIエンドポイント
- `SimulationController.java` - シミュレーション制御APIエンドポイント
- **★ `ConflictAlertController.java` - コンフリクトアラートAPIエンドポイント**

## API仕様

RESTful APIを提供しており、詳細なAPI仕様は`openapi.json`（springdoc の出力のスナップショット。`/v3/api-docs` と同じ）に記載されています。Controller や DTO を変えたら `UPDATE_OPENAPI=1 ./gradlew test --tests '*OpenApiSnapshotTest'` で更新し、Frontend は `npm run api:generate` で型を再生成します。ATIS・手順一覧・assign-procedure・フライトプラン状態など実行時は `Map` のまま返す応答は、OpenAPI 専用 record（`AtisStateDto` など）と `@ApiResponse` でスキーマだけ記述する（シリアライズには使わない）。

主なエンドポイント:

1. **航空機制御**
   - `POST /api/aircraft/control/{callsign}` - 特定の航空機に**パイロット操縦目標**を与える（`instructedVector`）。必須: `instructedHeading` / `instructedAltitude` / `instructedGroundSpeed`。任意の速度モード: `instructedIndicatedAirspeed`（IAS kt、1–600）または **`instructedMach`**（Mach、0.40–0.99。ISA で高度ごとの TAS に換算）。両者の同時指定・範囲外・非数値は **400**（機体状態は変更しない）。省略/`null` の `instructedMach` は既存の GS / IAS 動作を保つ。未知コールサインは 404、タワー移管後は 409
   - `POST /api/aircraft/control/{callsign}/direct/{fixName}` - 特定の航空機を特定のFIXに直行させる
   - `POST /api/aircraft/{callsign}/atc-clearance` - **管制クリアランスメモ**を記録（Body は `ControlAircraftDto` と同型。`GET /aircraft/location/all` の `atcClearance` に反映）
   - `POST /api/aircraft/{callsign}/squawk` - **スクオークコード**を割り当て（Body: `{ "squawk": "1200" }`、4桁オクタル）
   - `POST /api/aircraft/{callsign}/emergency` - **緊急事態フラグ**を設定・解除（Body: `{ "emergency": "NONE"|"MAYDAY"|"PAN_PAN" }`。trim・大文字化。`NONE` でクリア。`squawk` とは独立。タワー移管後は 409）
   - `POST /api/aircraft/{callsign}/sector-handoff` - **セクター移管フラグ**を設定・解除（Body: `{ "handedOff": true|false }`。欠落・null・空白コールサインは 400。未知機は 404。タワー移管後は 409。`HANDOFF` ウェイポイント通過でも自動で `true`。機体は削除しない）

2. **位置情報取得**（JSON 形式）
   - `GET /aircraft/location/all` - 全航空機の現在位置を取得（各要素に `atcClearance`、未割当時は `null` の `squawk`、必須の **`emergency`**（`NONE`/`MAYDAY`/`PAN_PAN`。スコーク表示とは独立）、`navigationMode`、常時の真偽値 `goAround` / `initialClimb` / `towerHandoff`（内部モードの射影。レーダーの `GA` / `DEP` / `TWR` と同意味）、常時の真偽値 **`sectorHandoff`**（セクター移管表示／調整。`towerHandoff` / `emergency` とは独立）、必須の **`eta`**（ISO-8601 UTC。フライトプラン航法中は残ルート水平距離÷対地速度で毎ポーリング再計算。シミュレーション時刻は `SessionRecorder` の `startedAtUtc + simTimeSeconds`。`HOLDING`・無プラン・最終 WP 過ぎ・対地速度 30 kt 未満はスポーン時の格納値にフォールバック）、**`msawAlert`**、および待機中のみ **`holding`** を含む。`instructedVector` は `heading` / `groundSpeed` / `altitude` に加え、任意の **`indicatedAirspeed`**（IAS 指示時）と **`mach`**（Mach 指示時。非指示時は `null`）を含む。`msawAlert` は未警報時 `null`、警報時は `{ type: "MSA"|"LOW", msaFt, trigger: "CURRENT"|"PREDICTED" }`。任意の **`weatherAlert`** はセル進入時のみ（省略可）`{ intensity: "MODERATE"|"HEAVY"|"EXTREME", trigger: "INSIDE"|"PREDICTED" }`（120 s 予測。LIGHT 対象外。[spec/20261227-weather-alert](../spec/20261227-weather-alert/spec.md)）。`holding` は `navigationMode=HOLDING` のときだけ出る指示レーストラック（`fixName` / 入方向 / 旋回 / レグ / `turnRadiusNm` / 閉じた `pattern` 頂点列 / 任意の **`entryProcedure`** `DIRECT`|`TEARDROP`|`PARALLEL` / 任意の **`efcTime`** / **`eatTime`** HHMM）。`entryProcedure` はフィックス到達前は到着針路からの予測、通過後は凍結。`efcTime` / `eatTime` は Hold 指示時のみ（RESUME / DIRECT 等でクリア。未指定時はキー省略）。同一 Backend 幾何が飛行・進入判定・オーバーレイを駆動する。非待機機では `holding` キー自体が無い）
   - `GET /aircraft/location?callsign={callsign}` - 特定航空機の位置を取得

#### ホールディング（標準率レーストラック）

- フィックス到着時の針路で AIM 5-3-8 FIG 5-3-4 の進入セクターを選ぶ（出方向からホールディング側 70°＝ティアドロップ、非ホールディング側 110°＝パラレル、残り＝ダイレクト。境界は決定論的で ±5° の任意選択はしない。左旋回は鏡像）。ダイレクトは到着後すぐ出方向旋回。ティアドロップは出方向±30°を 1.00 分（距離指定なら指示海里）飛んでから入方向へ合流。パラレルは非ホールディング側の出方向を同様に飛び、保護側へ 180° 超旋回して入方向へ戻る。2 回目のフィックス通過からレーストラック開始。
- レーストラックは AIM 5-3-8 / FAA AIP ENR 1.5 にならい、ω = min(3°/s, バンク 30° の旋回率）で 180° 旋回し、出方向レグは旋回直径ぶんオフセットした平行レグを飛ぶ（無風。戦闘機・ヘリの高い `maxTurnRate` も待機中はこの式に落とす）。
- 時間レグのアウトバウンド計時は、機体風が非静穏のとき AIM 5-3-8 の直接フィードバックで補正する（初回アウトバウンドは指示分。インバウンド実測との差を次アウトバウンドへ加算し 0.25〜3 倍にクランプ。無風・CALM・距離レグ・進入レグは不変。オーバーレイ出方向長は補正後時間×GS。[20261227-hold-leg-timing-wind](../spec/20261227-hold-leg-timing-wind/spec.md)）。レーストラック直線レグの WCA + XTK 収束は [20261123-hold-handoff-wind](../spec/20261123-hold-handoff-wind/spec.md)。Frontend AS PUBLISHED UI は [20261227-hold-as-published-ui](../spec/20261227-hold-as-published-ui/spec.md)。Backend EFC API は [20261220-hold-efc-api](../spec/20261220-hold-efc-api/spec.md)。Backend EAT API は [20261220-hold-eat-api](../spec/20261220-hold-eat-api/spec.md)。Backend AS PUBLISHED API は [20261227-hold-as-published-api](../spec/20261227-hold-as-published-api/spec.md)。

#### MSAW（最低安全高度警報・簡易版）

- 検出はドメインサービス `MsawDetector` が行い、位置 API の `msawAlert` に載せる（専用エンドポイントなし）。
- 区域最低高度はクラスパス `fix/msa-areas.json`（訓練用の簡略ポリゴン）。**AIP Japan の公式 MVA / MSA / 障害物データではない。**
- 現在高度、またはカタログ定数の先読み秒数（45 s）後の予測高度が区域最低高度未満なら `MSA`。進入廊内（進入端から外側最大 10 NM=`approachCorridorExtensionNm`・左右 1.0 NM、いずれも **inclusive**。測地往復の丸めは `GeodeticUtils.DISTANCE_INCLUSIVE_EPSILON_NM`=0.001 NM）では簡略フロア未満で `LOW`（現在／予測）。廊内でフロア以上でも、予測位置が廊外かつ区域最低高度未満なら `MSA` / `PREDICTED`（現在高度への区域 `MSA` は廊内では出さない）。ただし予測点が選ばれた進入端より先（沿トラック ≤ 0）または進入端抑制区域（1.0 NM 未満）に入っているときは、通常の着陸として区域 `MSA` / `PREDICTED` を出さない。重なる進入廊では、機体の対地トラックが進入コースから **30° 以内**（inclusive。`ClosestCenterlineRunway.APPROACH_COURSE_ALIGNMENT_MAX_DEG`）の末端を優先し、その集合が空なら従来どおり `|xtk|` 最小（同値なら沿トラック短い方）で選ぶ（`selectClosestCenterlineRunway`。現在位置と 45 s 予測の両方で同じ現在トラックを渡す）。Frontend の進入端距離表示は位置のみの `|xtk|` 最小のままなので、交差廊では MSAW 選択とずれることがある（未対応）。進入端から **1.0 NM 未満**（排他。イプシロンなし）は抑制。
- `initialClimb` が真で、出発物理進入端から滑走路方位に沿って **5 NM 以内・左右 1.0 NM 以内**（inclusive＋同上イプシロン）にいるあいだも抑制（廊の外またはフラグ解除後は通常どおり）。plain DEPART はこれのみ。
- **DEPART+SID（VA 手戻しあり）** のみ: 始端から **8 NM 以内**（inclusive＋同上イプシロン）かつエリア MSA 未満なら廊外も抑制（`(2500−53)/1640×180/3600≈4.5 NM` に VA 旋回余白）。MSA 到達・半径外・SID 離脱・MSA 未満への指示で恒久解除（再武装なし）。到着機には武装しない。
- 境界の固定は [spec/20261206-msaw-boundary-tests/spec.md](../spec/20261206-msaw-boundary-tests/spec.md)。交差廊のトラック優先は [spec/20261206-msaw-heading-aligned-corridor/spec.md](../spec/20261206-msaw-heading-aligned-corridor/spec.md)。詳細は [spec/20261122-msaw/spec.md](../spec/20261122-msaw/spec.md)、[spec/20261122-initial-climb/spec.md](../spec/20261122-initial-climb/spec.md)、[spec/20261129-vamos-runway-depart/spec.md](../spec/20261129-vamos-runway-depart/spec.md)。

3. **シミュレーション・シナリオ**
   - `POST /api/scenario/load` - シナリオ一括ロード（空域クリア＋複数機スポーン）。`spawnTime` で遅延スポーン可。任意 `autoSpawn` で load 成功時に定期自動スポーンを ON にできる。任意 `weather.cells` で合成気象セル、任意 `weather.windProfile` で高度別風を載せる（セルの機体影響は後続）。シミュレーション開始は `POST /simulation/start` で行う ✅。Swagger 用最小例: [docs/test-data/scenario-load-minimal.json](docs/test-data/scenario-load-minimal.json)。段階スポーン例: [docs/test-data/scenario-load-staggered.json](docs/test-data/scenario-load-staggered.json)
   - `GET /api/scenario/scheduled` - 遅延スポーン保留一覧（`simTimeSeconds` / `remainingSeconds`）✅
   - `GET /api/scenario/weather` - シナリオ合成気象（`cellCount` / `cells`。高度・ドリフト null は省略。読込時のみ `windProfile`。ドリフト中は移流後座標）✅
   - `PUT /api/scenario/weather` - セッション中の気象セル置換（`{ cells }`。任意ドリフト。風プロファイル非変更。GET 同形応答。elapsed リセット）✅
   - `GET /api/scenario/wind-profile` / `PUT /api/scenario/wind-profile` - セッション中の高度別風プロファイル読取・置換（`{ levels }`。空でクリア。次 tick から運動に効く。weather PUT / load 非破壊）✅
   - `GET /api/scenario/auto-spawn` / `POST .../start` / `POST .../stop` - オプトイン定期自動スポーン（既定 OFF。load でリセット、または load の `autoSpawn` で ON。任意 `templateWeights` で加重ミックス）✅
   - `POST /simulation/start` - シミュレーションを開始
   - `POST /simulation/pause` - シミュレーションを一時停止
   - `GET /simulation/status` - シミュレーションの状態（`isSimulationRunning`、`speedMultiplier`、`tickIntervalWallMs`）
   - `GET /simulation/speed` / `PUT /simulation/speed` - 時間倍率（プリセットのみ）とティック間隔

4. **★ コンフリクトアラート（新規）**
   - `GET /api/conflict/all` - 全コンフリクトアラートを取得
   - `GET /api/conflict/filtered` - フィルタされたコンフリクトを取得
   - `GET /api/conflict/critical` - 緊急アラートを取得
   - `GET /api/conflict/violations` - 管制間隔欠如予測を取得
   - `GET /api/conflict/aircraft/{callsign}` - 特定航空機のコンフリクトを取得
   - `GET /api/conflict/statistics` - 統計情報を取得

## 開発ガイドライン

### コード規約

1. **クリーンアーキテクチャの原則を遵守**
   - 依存関係は外側から内側に向かうようにする
   - ドメインレイヤーはフレームワークに依存しない

2. **DDD (ドメイン駆動設計) の原則を適用**
   - エンティティ、値オブジェクト、集約、リポジトリの区別を明確にする
   - ユビキタス言語を使用する

3. **SOLIDの原則を遵守**
   - 単一責任の原則
   - オープン・クローズドの原則
   - リスコフの置換原則
   - インターフェース分離の原則
   - 依存性逆転の原則

### コードフォーマット (Spotless)

- **Spotless** で未使用 import の削除、import 順序、末尾空白・改行を統一
- `./gradlew spotlessApply` … 自動整形
- `./gradlew spotlessCheck` … CI で実行（違反があれば fail）
- **Git hooks（自動）**: `Frontend` またはリポジトリルートで `npm ci` / `npm install` すると `.husky` が有効になる。pre-commit は **staged の `.java` のみ** に Spotless IdeHook（`-PspotlessIdeHook=<abs>`）をかけ、unstaged の Java は触らない。Backend 変更の push 前は pre-push で `spotlessCheck`。`--no-verify` は使わない。CI が最終ゲート

### テスト

1. ユニットテスト
   - ドメインモデルのテスト
   - アプリケーションサービスのテスト
   - リポジトリのテスト
   - **★ コンフリクト検出機能のテスト**

2. 統合テスト
   - APIエンドポイントのテスト
   - シナリオのテスト
   - 手動 `tick()` 駆動の auto-spawn / 段階スポーン統合テスト（`ScheduledScenarioSpawnIntegrationTest` / `AutoSpawnIntegrationTest` / `ScenarioAutoSpawnLoadIntegrationTest`）は `@BeforeEach` で背景 `SimulationTickScheduler` を shutdown＋drainし、`@AfterEach` で `reschedule()` する（[spec/20261227-deflake-tick-scheduler-tests](../spec/20261227-deflake-tick-scheduler-tests/spec.md)）
   - `SimulationSpeedIntegrationTest` も同じ隔離＋手動 `tick()` で機体移動を断言する（壁時計 `Thread.sleep` なし。[spec/20261227-test-reliability](../spec/20261227-test-reliability/spec.md)）
   - シミュレーション実行フラグは `SimulationState`（`isRunning` / `start` / `pause`）。統合テストは `@Autowired`、単体は `new SimulationState()`（[spec/20261227-backend-testability-slice4](../spec/20261227-backend-testability-slice4/spec.md)）
   - コンフリクト検出は `ConflictDetector` / `ConflictAlertService` interface。実装は `*Impl`。単体は `new ConflictDetectorImpl()` / `new ConflictAlertServiceImpl(...)`、統合は `@Autowired`（[spec/20261227-backend-testability-slice5](../spec/20261227-backend-testability-slice5/spec.md)）

### ★ コンフリクト検出機能のテスト実行

```bash
# 全テストの実行
./gradlew test

# コンフリクト検出のみ
./gradlew test --tests "*ConflictDetectorTest"

# パフォーマンステスト
./gradlew test --tests "*ConflictDetectorTest.testPerformanceWith200Aircraft"

# シミュ 1 ティック（nextStep）を商業機 200 機で計測（ログに avg ms/tick）
./gradlew test --tests "*NextStepTwoHundredAircraftPerformanceTest"

# 全機コンフリクト評価（ConflictAlertService#getAllConflictAlerts）を 200 機で計測（ログに avg ms/run）
./gradlew test --tests "*ConflictDetectionTwoHundredAircraftPerformanceTest"
```

## 将来の拡張

1. **永続化層の追加**
   - インメモリからデータベースへの移行
   - キャッシュの実装

2. **シナリオ機能の拡張**
   - 複雑なフライトシナリオの追加
   - シナリオエディタの開発

3. **パフォーマンス最適化**
   - 大規模シミュレーションのサポート
   - 分散処理の実装

4. **★ コンフリクト検出機能の拡張**
   - 複数航路での同時検出
   - 予測精度の向上
   - 機械学習による危険度評価の改善
   - リアルタイム通知機能

## 開発コマンド

### アプリケーション実行

```bash
./gradlew bootRun        # 開発サーバー起動 (http://localhost:8080)
./gradlew bootRun -PwpDebug  # フライトプランデバッグログ有効
```

### ビルド・テスト

```bash
./gradlew build          # ビルド (テスト含む)
./gradlew test           # テスト実行
./gradlew compileJava    # main sources のコンパイル (警告ゼロ必須)
./gradlew compileTestJava # test sources のコンパイル (警告許容)
```

### コードフォーマット

```bash
./gradlew spotlessApply  # Spotless 自動フォーマット適用
./gradlew spotlessCheck  # フォーマットチェック (CI用)
```

### 契約テスト

```bash
./gradlew test --tests ApiContractTest  # API契約チェック
```

### PR 作成前のチェック

```bash
./gradlew spotlessCheck && ./gradlew test
```

すべて pass することを確認してください。詳細は [AGENTS.md](../AGENTS.md) を参照。

## コンパイラ警告

- **main sources** (`src/main/java`): `-Xlint:all -Werror` により警告ゼロ必須
- **test sources** (`src/test/java`): `-Xlint:all` で警告は表示されるが fail しない（現在約 100 warnings）

## ライセンス

このプロジェクトは [MIT License](../LICENSE) の下で公開されています。研究・実験向けの改変歓迎の詳細は [ルート README のライセンス](../README.md#ライセンス) を参照してください。

## 実装計画・改善項目

実装計画（フェーズ・技術的負債）の一覧は [spec/spec.md](../spec/spec.md) を参照してください。
