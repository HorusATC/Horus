# オモテノス (Omotenus): ATCレーダーシミュレーションシステム フロントエンド

## 概要

オモテノスは、ATCレーダーシミュレーションシステム「Horus」のフロントエンドコンポーネントです。Next.js 14.2.35とTypeScriptを使用して実装されており、航空管制レーダーとして洗練された UI とリアルタイムな航空機情報の表示を提供します。

### 想定ワークフロー（訓練シミュレーション）

| 画面                  | 役割         | 操作                                                                                                                                                                                                                                             |
| --------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Controller**        | 管制官役     | レーダーを見ながら音声で指示を出す。発出した指示をメモとして入力・反映する。航空機の直接操作（API 送信）は行わない。                                                                                                                             |
| **Operator**          | パイロット役 | 管制官の音声指示を復唱しながら入力し、バックエンドへ送信。航空機の実際の操作（高度・速度・針路、Direct To、Hold、最終進入、進入復行、出発初期上昇（`DEPART`）、タワー移管、Resume、RJTT / RJAA SID/STAR 割当、通過高度制限の設定・解除）を行う。 |
| **Flight Plan Setup** | シナリオ準備 | 機体選択で経路編集（Suggest / ATS）、`spawnTime` 編集、WEATHER（cells・drift・windProfile・PLACE ON MAP）編集、AUTO SPAWN（難易度・テンプレート・加重・seed）編集、任意で O/D バルク同一化、JSON 入出力、シナリオ投入。                          |

**SID / STAR 割当**: Operator の `procedureAssignControl` から空港（RJTT / RJAA）を選んで割当。スライス 1 の RJTT RNAV STAR / VAMOS FOUR に加え、スライス 3 の RJTT RNAV SID と RJAA RNAV SID/STAR も選択可。VAMOS 各滑走路 SID には **TATEYAMA / DRAKY**、TETRA / ROVER / OLVAN 系には公示トランジションが選べる。割当経路は飛行計画パネル（割当直後に更新）とレーダー折れ線に出る。VA は公示高度到達まで真方位を保持してから DF/TF。割当機の垂直誘導は公示高度制約を機種上限の範囲で先読みする（後続 AT があるあいだはクルーズへ戻さず保持し、先の AT を越えて上昇せず、降下は just-in-time TOD。通過は初回 fly-by のみ）。到達不能は実際に飛ぶ経路（SID は VA＋旋回、STAR は fly-by カット）・開始→クルーズ速度プロファイル・通過許容帯で判定し、届かない制約だけを位置ポーリングの `unreachableAltitudeConstraints` とレーダーラベルの短い `UNABLE ALT` 印で示す（割当フラグの帯内クリア偽陽性は出さない。運航不可バナーは出さない。手続き外機は main と同一）。VISIP・公示ホールド自動・KIAS 自動適用は未実装。出典は README / データファイルのみ。Derived from AIP Japan (AIRAC 1 Nov 2026), may not be current, edited by the Horus project and not government-made.

最初のシナリオはトップの「**START WITH SAMPLE (サンプルで始める)**」で開始できる。既定サンプル（`data/quickstart-arrival-sample.json`）は RJTT RNAV STAR **`OSHIMA1A` / `AKSEL1K` / `AROSA2C` / `AKSEL2C` / `GODIN2A`**（RWY 34L/34R）到着 5 機で、シナリオ読込時に ATIS 使用滑走路を **34L** に揃える。各機の開始状態は現行の到達判定（1640 fpm・実際の飛行経路）で公示高度制約を満たすため、位置 API の `unreachableAltitudeConstraints` は空でレーダーに `UNABLE ALT` は出ない（JAL505 / `GODIN2A` は GODIN で 15000 ft・270 kt）。無操作 1x では約 6 分で ANA404–SKY303 が航空路 5 NM の現在欠如を起こす（ストック到着サンプルで観測されるコンフリクトで、訓練に使える。サンプルは変更しない）。POLIX 系は CHIPS フィーダー共有による STCA を避けるため既定に含めない。レーダー既定中心は RJTT。VAMOS 出発機は到着既定に含めない。出発を試すときはトップの「**START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)**」、または `data/quickstart-departure-sample.json`（`VAMOS4.RWY34L_34R` + TATEYAMA、使用滑走路 34L、任意 `depart` シード）を JSON アップロードで読む。読込でカタログ 34L 始端（AD 2.12・標高+35 ft）から既存 `DEPART` 相当で離陸し `DEP` が表示され、VA のあと SID を追う（地上滑走なし）。カタログはスライス 1＋スライス 3（`types/rjttProcedureIds.ts`）。VISIP・従来方式プレートは未コード（不足プレートの残りは `aip/slice2-20261101.md`）。旧い空ルートサンプルは `data/quickstart-arrival-open-vector.json`（および `public/samples/`）に残しており、JSON アップロードで読める。独自シナリオは **Flight Plan Setup**（`/flight-plan-setup`）またはトップの JSON アップロードで投入する。

## 技術スタック

- **フレームワーク**: Next.js 14.2.35
- **言語**: TypeScript (strict mode + 追加フラグ有効化)
- **スタイリング**: Tailwind CSS with ATC Theme（Industrial / Utilitarian）
- **状態管理**: React Context API
- **ビルドツール**: esbuild
- **TypeScript Flags**: noImplicitReturns, noUnusedLocals, noUnusedParameters, noUncheckedIndexedAccess, forceConsistentCasingInFileNames, etc.
- **ESLint**: `next/core-web-vitals` + `next/typescript` + `plugin:@typescript-eslint/recommended-type-checked-only`（`parserOptions.project` / `projectService`）。`@typescript-eslint/switch-exhaustiveness-check` は error。テストファイル（`**/*.{test,spec}.{ts,tsx}`）でのみ `unbound-method` を off。対象ディレクトリは `app` / `components` / `utility` / `context` / `types` / `data` / `test-utils`。`react-hooks/exhaustive-deps` は error（`eslint-disable` で消さず、コードを直す。`noInlineConfig: true`）。`npm run lint` は `--max-warnings 0`。import の向きは `types` → `data` → `utility` → `context` → `components` → `app` の一方向で、逆向きは `no-restricted-imports` が error にする（例外なし）。複数のレイヤーが使う型は `types/` に置く。

## 🎨 デザインシステム

### ATC テーマ（Industrial / Utilitarian）

航空管制レーダーとして洗練された見た目を目指し、ネオンやグローを廃止。本物の ATC コンソールに近い控えめなパレットを採用しています。

#### カラーパレット（atc-\*）

- **背景**: `atc-bg` #0d1117, `atc-surface` #161b22, `atc-surface-elevated` #21262d
- **ボーダー**: `atc-border` #30363d
- **テキスト**: `atc-text` #c9d1d9, `atc-text-muted` #8b949e
- **アクセント**: `atc-accent` #238636, `atc-accent-hover` #2ea043
- **警告・危険**: `atc-warning` #9e6a03, `atc-danger` #cf2222

### コンポーネント設計原則

1. **統一されたテーマ**: 全コンポーネントで一貫した ATC テーマ（atc-\* パレット）を使用
2. **インタラクティブフィードバック**: ホバー・フォーカス時は `transition-colors` による控えめな反応
3. **アクセシビリティ**: キーボードナビゲーションとスクリーンリーダー対応
4. **パフォーマンス**: CSS-in-JSではなくTailwindによる最適化されたスタイリング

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

- Node.js 18.0.0以上
- npm 9.0.0以上
- Java 21（Backend を別途起動する場合。`./scripts/dev-up.sh` 利用時はスクリプトが解決）

#### インストール手順

1. リポジトリのクローン

```bash
git clone https://github.com/HorusATC/Horus.git
cd Horus/Frontend
```

2. 依存関係のインストール

```bash
npm ci
# または npm install
```

`prepare` によりリポジトリルートの Git hooks（`.husky`）が自動で有効になる。pre-commit は staged の Frontend ファイルに Prettier / ESLint `--fix` を適用する。pre-push は Frontend 変更時に `npm run typecheck` と `npm run format:check` と `npm run knip` を実行する（`Frontend/node_modules` が無い場合は `cd Frontend && npm ci` を促して失敗する）。`--no-verify` は使わない。CI が最終ゲート。`./scripts/dev-up.sh` は `node_modules` が無い／古いときだけ `npm ci` を実行する。

3. 環境変数の設定

```bash
cp .env.sample .env.local
```

サンプルの値は次のとおりです（**編集不要**。別ホストの Backend に繋ぐときだけ変更）:

```
BACKEND_SERVER_IP=localhost   # Java バックエンドのホスト（サーバー側のみ、クライアントに公開されない）
BACKEND_SERVER_PORT=8080      # Java バックエンドのポート
```

フロントエンドは同一オリジン（`/api/*`）経由で API を呼び出し、Next.js の `rewrites`（`utility/api/backendRewrites.mjs`、`next.config.mjs` から読み込み）が Java バックエンドへ転送します。転送先は **ビルド時**に決まる（Docker は `Frontend/Dockerfile` のビルド引数 `BACKEND_SERVER_IP` / `BACKEND_SERVER_PORT`、`npm run dev` は起動時の環境変数）。Route Handler が残るのは、入力検証と応答整形がある `app/api/aircraft/[callsign]/squawk` と、`app/api/simulation/[action]`（`start` / `pause` 以外は 400）だけ。`middleware.ts` は `/api/*` の Origin ヘッダを転送しない（Route Handler は転送していなかった。Backend の CORS は `localhost:3333` / `localhost:4507` 以外の Origin を 403 にする）。`NEXT_PUBLIC_SERVER_*` は廃止済みです。

4. 開発サーバーの起動

```bash
npm run dev
```

開発中に `.next/server` のチャンク欠損（`Cannot find module './xxx.js'`）で API Route が 500 化する場合は、キャッシュを消して再起動する:

```bash
npm run dev:clean
```

再発時は Node / Next のバージョンと発生した API パス（例: `/api/aircraft/location/all`）をログに残して切り分けする。

5. ブラウザでアクセス

```
http://localhost:3333
```

トップの「START WITH SAMPLE (サンプルで始める)」で RJTT RNAV STAR 到着サンプル 5 機（OSHIMA1A / AKSEL1K / AROSA2C / AKSEL2C / GODIN2A、使用滑走路 34L、開始状態は公示高度制約を満たし UNABLE ALT なし）を開始できます。

6. テストの実行

```bash
npm test  # Jest によるテストを実行 (jsdom environment)
```

テストは Jest で実行されます。コンポーネントテストと App Router の route handler tests (`route.test.ts`) は既定の jsdom 環境で実行され、ESLint 設定を検証する `test-utils/eslint*.test.ts` のみ `@jest-environment node` を指定します。

## プロジェクト構造

```
Frontend/
├── app/                    # Next.jsのアプリケーションルート
│   ├── api/               # Route Handler 2 本（squawk、simulation の action）。他の /api/* は rewrites
│   ├── controller/        # コントローラー画面
│   ├── operator/          # オペレーター画面
│   ├── flight-plan-setup/ # フライトプラン一括設定画面
│   ├── help/              # アプリ内使い方ガイド（/help）
│   └── layout.tsx         # 共通レイアウト（LocaleProvider）
├── components/            # 再利用可能なコンポーネント
│   ├── radarCanvas.tsx    # レーダー表示キャンバス（状態・イベント・rAF オーケストレーション）
│   ├── positionDataLostBanner.tsx # 位置ポーリング失敗時の途絶表示（レーダー左下）
│   ├── conflictSummaryStrip.tsx # STCA 統計をレーダー左上にポーリング表示
│   ├── radarLeftAlertStack.tsx # MSAW / WX バナーの縦積み（STCA ストリップ直下）
│   ├── msawAlertBanner.tsx # MSAW 通報用語バナー（Controller・スタック内）
│   ├── weatherAlertBanner.tsx # 気象進入アラート一覧バナー（Controller / Operator）
│   ├── atisPanel.tsx      # 使用滑走路・ATIS 本文（Controller 編集可 / Operator 読取専用）
│   ├── separationViolationAlerts.tsx # 新規違反ペア / Sep 増のバナー（レーダー下）
│   ├── selectedAircraftConflictsPanel.tsx # 選択機の STCA ペア数値（サイドパネル）
│   ├── controlAircraft.tsx # 航空機制御パネル（Operator 専用）
│   ├── altitudeConstraintControl.tsx # 通過高度制限の表示・SET / CLEAR（Operator 専用、折りたたみ）
│   ├── scheduledSpawnsPanel.tsx # 段階スポーン保留キュー（Operator 専用。scheduledCount=0 では非表示）
│   ├── autoSpawnPanel.tsx # 定期自動スポーンの開始・停止・加重・状態表示（Operator 専用。常時表示）
│   ├── sessionRecordingPanel.tsx # セッション記録の要約表示と CSV / JSONL / REPORT JSON ダウンロード（Operator 専用）
│   ├── weatherCellsPanel.tsx # ライブ気象セルの ADD / REMOVE / CLEAR / EDIT / 任意ドリフト / DOWNLOAD WEATHER（Operator 専用。1 s ポール・行 identity は index・変異前再 GET・PUT /api/scenario/weather）
│   ├── windProfilePanel.tsx # ライブ高度別風の ADD / EDIT / REMOVE / APPLY（Operator 専用。安定行 id・APPLY 前再 GET・PUT /api/scenario/wind-profile）
│   ├── sessionReportSection.tsx # SESSION RECORDING 内の折りたたみ REPORT（集計 KPI・採点 SCORING/DEDUCTIONS・任意 WEATHER ALERTS KPI / WEATHER AIRCRAFT・JSON 保存）
│   ├── sessionWeatherEventsSections.tsx # SESSION RECORDING 内の WEATHER ALERTS / WEATHER CHANGES（共有 events.jsonl 取得）
│   ├── sessionWeatherAlertSection.tsx # WEATHER ALERTS 一覧表示（親が渡す解析結果）
│   ├── sessionWeatherChangeSection.tsx # WEATHER CHANGES 一覧表示（CELLS / WIND PROFILE / SCENARIO LOAD）
│   ├── sessionActionTimelineSection.tsx # SESSION RECORDING 内の折りたたみ INSTRUCTIONS & ALERTS（指示 OPERATOR_INPUT と STCA/MSAW 変化の時系列）
│   ├── controllerSidePanel.tsx # Controller 右パネル（短い画面でもメモ入力可視、設定は下）
│   ├── instructionMemo.tsx # 指示メモ（Controller 専用）
│   ├── selectFixMode.tsx  # Fix選択モード
│   ├── routeInfoDisplaySetting.tsx # 経路情報表示設定（カスタムチェックボックス）
│   ├── flight-plan-setup/ # フライトプラン設定用（AircraftRouteEditor, OdGroupSection, AtsRouteSearch）
│   ├── sectorSelector.tsx # セクター選択
│   ├── languageSwitcher.tsx # 日本語 / EN 切替（トップ・/help）
│   ├── helpGuide.tsx    # /help の静的使い方ガイド本文（セクション画像付き）
│   ├── displayRangeSetting.tsx # 表示範囲設定（テキスト数値＋レンジバー）
│   ├── NumericTextInput.tsx # 共有数値テキスト入力（Enter/blur 確定）
│   ├── velocityVectorLookaheadSetting.tsx # 速度ベクトル予測時間（スライダー、0.5～10 分）
│   └── ...
├── types/                # 共有する型（Context の値の型を含む。他のレイヤーを import しない）。API DTO は api.generated.ts（openapi.json から生成）を元にする
├── data/                 # 同梱サンプルのカタログ（types のみ import）
├── context/              # React Context定義（utility / types を import できる）
├── utility/             # ユーティリティ関数（context / components / app を import しない）
│   ├── i18n/              # ロケール辞書・翻訳ヘルパー（npm 依存なし。ja/en）
│   ├── radar/             # レーダー描画レイヤーレジストリ・フレーム・ポーリング・ヒットテスト（T-9）
│   └── input/             # NumericTextInput 用パーサ・numericFieldRules
├── tailwind.config.ts   # ATC テーマ設定
└── public/             # 静的ファイル（help/ に使い方ガイド用 WebP）
```

**STCA（コンフリクト）BFF**: `rewrites` が Java `ConflictAlertController` の `/api/conflict/all`・`filtered`・`critical`・`violations`・`statistics`・`health`・`aircraft/{callsign}` へプロキシする。クライアント型・取得ヘルパーは `utility/api/conflict.ts`。

**ATIS / 使用滑走路・風・QNH BFF**: `rewrites` が `/api/atis`（GET）と `/api/atis/{airportIcao}`（PUT）を Backend `/api/atis` へ転送する（409 も透過）。クライアントは `utility/api/atis.ts`。レーダー右上の `atisPanel.tsx` が Controller（滑走路切替・**風向真方位／風速 kt**・**空港ごとの QNH hPa** の入力、CALM／欠測へ戻す）と Operator（読取専用）に ATIS 本文と使用滑走路を表示する。Controller ではサーバ状態と風・QNH の未保存下書きを分離し、ポーリングはサーバ側だけを更新する（下書きは消えない。保存成功後に入力をサーバ値へ戻す）。GET/PUT 応答はパネル内の通し番号で順序付けし、遅れた GET は捨てる。更新 PUT には直前の `revision` を `expectedRevision` として付け、409 なら「ATIS changed by another controller」を出しサーバ表示を同期する（下書きは残す）。小数の風・QNH は切り捨てず既存の範囲メッセージで拒否する（[spec/20261123-atis-revision](../spec/20261123-atis-revision/spec.md)）。風はセッション一様、QNH は空港ごと。本文は両方欠測／風のみ／QNH のみ／両方ありの 4 通り（Backend 合成）。高度・IAS・警報の垂直判定は QNH を見ない（[spec/20261122-atis-qnh](../spec/20261122-atis-qnh/spec.md)）。視程・雲は未実装。選択可能滑走路は Backend カタログの調査値末端（RJTT 8・RJAA 4）。既定は各空港 16R / A・風欠測・QNH 欠測。`JOIN FINAL`／復行／`DEPART`／タワー移管の送信契約は明示フィールドのまま。RJTT 05 は着陸不可のため `JOIN FINAL` は Backend が 400 を返す（`DEPART` は 05 可）。

**速度ベクトル（トラック）**: レーダーの速度ベクトル線・STCA／RBL の直線予測は、位置 API の `vector.track` があれば **トラック＋GS** を用い、無ければ従来どおり `vector.heading` を用いる（`drawAircraft.ts` / `utility/radar` の `aircraft`・`rbl` レイヤー）。

**STCA 距離の単位（UI と一致）**: バックエンド `RiskAssessment` に合わせ、**水平隔離 `closestHorizontalDistance` は海里（NM）**、**鉛直隔離 `closestVerticalDistance` はフィート（ft）**、**最接近までの時間 `timeToClosest` は秒**。選択機のペア一覧は `selectedAircraftConflictsPanel.tsx`（`fetchAircraftConflicts`、位置更新と同じ 1s 間隔）。API は `pairId` 文字列ではなく `callsignA` / `callsignB` を返すため、相手機表示は構造化データで解決できる。各行は実距離に加え **適用水平基準**（`requiredHorizontalSeparationNm`・`horizontalMinimumKind`・WAKE 時はカテゴリ）を `formatConflictPairLine` で表示する（例: `CPA H 4.2 NM V 800 ft / req 5.0 NM WAKE H-M · …`）。**現在の測地隔離欠如**（`currentSeparationViolation`）がある行は `CURRENT · now H … V …`（`currentHorizontalDistance` / `currentVerticalDistance`）を出し、CPA 距離は別に `CPA H … V …` と明示する。予測のみの行も同じ CPA 断片で `CPA H … V … / req …` と出す（垂直を `req` の後ろに置かない）。Sep ストリップと違反バナーは `conflictPredicted` または `currentSeparationViolation` で発火する。数値は訓練用の安全ネット近似であり、公式 STCA・管制間隔・RECAT-JP ではない。**違反・高リスクの強通知**は `separationViolationAlerts.tsx` が `/api/conflict/all` の差分から新規ペアを検知してレーダー下にバナーを出す（約 10s で自動消去。バナー文言も同じフォーマッタ）。同一ペアは **30s クールダウン**で連打を抑制。Controller / Operator でそれぞれマウントするため通知は画面ごとに独立。

## 主要コンポーネント

### 0. トップページ (Home)

初回訪問ユーザー向けのオンボーディングハブ。システムの概要、同梱サンプルの 1 クリック開始、Controller（管制官役）/ Operator（パイロット役）/ Flight Plan Setup の役割説明を提示。サンプルボタンは `utility/scenario/sampleScenarios.ts` の `SAMPLE_SCENARIOS` から描画する（[spec/20261206-sample-scenario-catalog](../spec/20261206-sample-scenario-catalog/spec.md)）。

| ボタン文言                                             | 機数 | 元ファイル                                    | 用途                                        |
| ------------------------------------------------------ | ---- | --------------------------------------------- | ------------------------------------------- |
| START WITH SAMPLE (サンプルで始める)                   | 5    | `data/quickstart-arrival-sample.json`         | 既定。RJTT RNAV STAR 到着・ATIS 34L         |
| START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)       | 1    | `data/quickstart-departure-sample.json`       | VAMOS FOUR 出発・ATIS 34L                   |
| START OPEN-VECTOR ARRIVALS (経路なし到着・誘導練習)    | 5    | `data/quickstart-arrival-open-vector.json`    | 経路なし到着（旧形式。ATIS 既定 16R）       |
| START TOKYO APPROACH SAMPLE (東京アプローチ 3 機)      | 3    | `public/samples/tokyo-approach-scenario.json` | 東京アプローチ訓練（旧形式。ATIS 既定 16R） |
| START HANEDA 28-AIRCRAFT SAMPLE (羽田 28 機・混雑)     | 28   | `data/haneda-template.json`                   | 羽田混雑・開始直後から STCA                 |
| START TOKYO WEATHER SAMPLE (東京アプローチ 3 機・気象) | 3    | `public/samples/tokyo-weather-scenario.json`  | 気象セル＋windProfile デモ（secondary）     |

`public/samples/quickstart-arrival-open-vector.json` は `data/` 版のバイト一致の写し（ダウンロード用）で、カタログには載せない。`public/samples/tokyo-staggered-arrival.json` は段階スポーン（`spawnTime` 0 / 60 / 120）デモ用で、Home カタログには載せず `BUNDLED_JSON_NOT_IN_CATALOG` に登録する（「LOAD SCENARIO JSON FILE」または Flight Plan Setup の Import から読む。Setup 上では `IMMEDIATE` / `T+01:00` / `T+02:00` バッジと `SpawnTimeEditor` で編集できる）。`public/samples/tokyo-weather-scenario.json` は東京アプローチ交通に気象セル（強度混在・一部に高度帯）と `windProfile`（高度昇順）を載せたデモで、Home カタログ 6 本目（`tokyo-weather`・secondary）から 1 クリック開始できる（JSON 読込も可）。HEAVY セルのみ `driftSpeedKt: 30` / `driftHeadingDeg: 90`（他セルは静止）。レーダーの気象セル塗り・ドリフト予報ベクター・風プロファイル読出し・`weatherAlert` を確認できる（[spec/20261227-sample-weather-scenario](../spec/20261227-sample-weather-scenario/spec.md)、[spec/20261228-home-weather-sample](../spec/20261228-home-weather-sample/spec.md)）。

**デザイン特徴**:

- HORUS ロゴ＋1文のシステム説明
- 言語切替（日本語 / EN）と `/help` への「使い方 / HOW TO USE」リンク
- 同梱サンプル 6 本の開始ボタン（既定のみ主ボタン色）＋ JSON ファイル読み込み
- Operator / Controller / Flight Plan Setup の3カード（役割説明付きリンク）
- ATC テーマに統一したカード型レイアウト
- staggered フェードインアニメーション

表示文言は `utility/i18n` の辞書経由（既定ロケール `ja`）。サンプルのラベル／要約キーは `SAMPLE_SCENARIOS` が持ち、画面側で翻訳する。

### 0b. 使い方ガイド (/help)

アプリ内の静的ガイド（`app/help/page.tsx` + `components/helpGuide.tsx`）。Horus の概要、はじめ方、役割、Operator 操作概要、レーダーの読み方、気象、Flight Plan Setup、セッション記録、オープンソースと改変についてを ja/en で表示する（9 トピック）。気象セクションはセル塗り・高度帯・風読出しに加え、トップの気象サンプル開始、Operator の WEATHER CELLS（ADD / EDIT / REMOVE / CLEAR・任意ドリフト）、レーダー上の 5 分予報ベクター（破線円・矢印・`HHH/SS`）、`WX` / `WX?` と WX バナー（訓練用）、REPORT の WEATHER ALERTS / WEATHER AIRCRAFT、Flight Plan Setup の WEATHER（経路プレビュー地図への保存済みセル描画・PLACE ON MAP による中心配置を含む）、Operator の WIND PROFILE（ADD / EDIT / REMOVE / APPLY）も説明する（UI ラベルは英語のまま日本語文中でも引用。[spec/20261227-help-weather-drift-docs](../spec/20261227-help-weather-drift-docs/spec.md)、[spec/20261228-home-weather-sample](../spec/20261228-home-weather-sample/spec.md)、[spec/20261228-fps-weather-preview](../spec/20261228-fps-weather-preview/spec.md)、[spec/20261228-fps-weather-place](../spec/20261228-fps-weather-place/spec.md)）。目次アンカーとトップへの戻るリンク、言語切替を備える。metadata title は `Help`。言語切替の対象はトップ・`/help`・Flight Plan Setup（[spec/20261227-i18n-flight-plan-setup](../spec/20261227-i18n-flight-plan-setup/spec.md)）。Controller / Operator は実際の管制卓に合わせて意図的に英語のままとする（表示設定パネル名も `RADAR DISPLAY` / `DATA BLOCK` / `RANGE RINGS` / `TRACK HISTORY` / `VELOCITY VECTOR LOOKAHEAD` / `WEATHER CELLS` など。[spec/20261227-controller-operator-english-labels](../spec/20261227-controller-operator-english-labels/spec.md)）。

該当セクションには `public/help/*.webp` のスクリーンショットを埋め込む（トップと Flight Plan Setup は ja/en 別画像、Controller / Operator / レーダー系は共有画像。Operator は操縦入力と AUTO SPAWN の 2 枚）。再生成はリポジトリルートで Backend/Frontend を起動した状態（またはスクリプトにスタック起動を任せる）で:

```bash
cd Frontend
npm run help:screenshots
```

Playwright（`.cursor/skills/verify-horus` の stack/harness）が同梱サンプルで画面を開き、確定ファイル名で WebP を書き出す（[spec/20261227-help-screenshots](../spec/20261227-help-screenshots/spec.md)）。表示寸法は `helpScreenshotDimensions.json` をロケールごとに参照する（[spec/20261227-test-reliability](../spec/20261227-test-reliability/spec.md)）。

### 1. レーダー表示画面 (RadarCanvas)

航空機の位置情報をリアルタイムで表示するキャンバスコンポーネント。描画は `utility/radar` の順序付きレイヤー（`background` → `map` → `weather` → `rangeRings` → `runways` → `compassRose` → `aircraft` → `rbl`）が 1 フレームを構成する。新オーバーレイはレジストリへ挿入する（[spec/20261227-radar-canvas-layers](../spec/20261227-radar-canvas-layers/spec.md)、T-9）。

**主な機能**:

- 航空機の位置表示
- **履歴ドット**: 位置更新のたびに直前の緯度・経度・高度（WGS-84）をクライアント側に蓄積（最大 **120** 点）。**描画**はシミュレーション時間で `(i+1)×間隔` 秒前に相当するサンプルを最大「点数」まで各 1 点選ぶ（既定 **3 点・10 秒** → 10s / 20s / 30s。点数 0 で非表示）。`RADAR DISPLAY` の「TRACK HISTORY」で点数（0/1/2/3/4/5/6/8）と間隔（5/10/15/20/30 秒）を変更（非永続）。`GET /api/simulation/speed` の倍率で壁時計の遡り幅を補正（例: 既定・10× なら約 1s / 2s / 3s 前の受信サンプル）。`CoordinateManager.calculateCanvasCoordinates` でキャンバス座標へ変換する（パン・中心座標・表示範囲の変更後も軌跡がずれない）。点の半径は `TRACK_DISPLAY_DOT_RADIUS_PX`（既定 **2px**、機体マーカー 5px より小さく）（[spec/20261227-radar-ring-label-and-track-history-setting](../spec/20261227-radar-ring-label-and-track-history-setting/spec.md)）。
- **速度ベクトル線**（位置 API の `vector.track` と GS で引く白線。`track` が無ければ `vector.heading`）の長さは、地速に対し **速度ベクトル予測時間（分）** に比例。`RADAR DISPLAY` パネルのスライダーで **0.5～10 分・0.5 分刻み**（既定 1 分）。表示のみでシミュレーション計算は変更しない（[spec/20260404-velocity-vector-line-duration/spec.md](../spec/20260404-velocity-vector-line-duration/spec.md)）。値は `localStorage` に保存し、Controller / Operator で共有。
- **レンジリング**: キャンバス中心から NM 間隔の同心円と距離ラベル（例: `10 NM`）。`RADAR DISPLAY` で ON/OFF と間隔（5/10/20/50 NM）。ラベルは既定で東端。**方位目盛 ON のときは北東 45°**（半径 + 4px・中心揃え）に移し、ローズの `090` と重ならない。ローズが過小キャンバスで無描画でも、配置は方位目盛の enabled に従う（[spec/20260318-range-rings-display](../spec/20260318-range-rings-display/spec.md)、[spec/20261227-radar-ring-label-and-track-history-setting](../spec/20261227-radar-ring-label-and-track-history-setting/spec.md)）。
- **滑走路描画**: `GET /api/ats/runways`（BFF → Backend `/ats/runways`）の 12 末端（羽田 A/B/C/D・成田 A/B）を地図に描画。真方位・変位進入端・長さは Backend カタログに従う（値は非公式 AD 2.12 写し／AirBinder AIRAC 2611 由来で、公式 AIP in force 未照合。詳細は Backend README と [spec/20261122-runway-catalog](../spec/20261122-runway-catalog/spec.md)）。
- **進入端までの距離・時間**: 着陸可能末端の進入廊（進入端から外側 0 NM 超〜 10 NM、左右 1.0 NM）内で、かつ機体の地表面トラック（`vector.track`、無ければ `vector.heading`）が選んだ末端の進入コースへ **90° 未満**で向かっているときだけ、データブロックの対地速度／目的地行の次に `16R 8.2NM 3:00` 形式で表示（横切る・遠ざかる機や `initialClimb` 中は出さない。`usableForLanding: false` の RJTT 05 は対象外）。距離は進入端までの**沿コース投影**（接地点そのものではない）。平行滑走路で廊が重なるときは `|xtk|` 最小、同値なら沿トラックが短い末端を `selectClosestCenterlineRunway` で選ぶ（位置のみ。Backend MSAW は対地トラック 30° 以内を優先するため、交差廊では進入端表示の滑走路が警報側とずれることがある。未対応）。トラック条件（90° 未満）は表示層のみ。時間は現在対地速度の単純割り（1 kt 未満または 60 分以上は省略）。計算・書式の定義源は `utility/measure/rangeBearing.ts`（地球半径 6378.1 km、1 NM = 1.852 km、距離・方位・目的地の計算はこのファイルだけに書く）（[spec/20261129-threshold-readout-inbound](../spec/20261129-threshold-readout-inbound/spec.md)）。16R の進入端・真方位は調査値へ訂正済み（旧 163°／35.553/139.781 依存のテストも更新）。
- **方位目盛（真方位コンパスローズ）**: キャンバス中心まわりに 10° ティック（30° ごと長ティック）、三桁ラベル `000`‥`330`、000 付近に小さな `T`（true）。north-up のスクリーン空間オーバーレイ（パン／セクターでも中心固定。磁差なし）。`RADAR DISPLAY` の「COMPASS ROSE」チェックで ON/OFF（既定 ON、非永続。レンジリング・表示範囲と独立）。地図・レンジリングの後・機体の前に描画。色はレンジリングと同系。有効時はレンジリング距離ラベルを北東へ移す（[spec/20261227-compass-rose-true-bearing](../spec/20261227-compass-rose-true-bearing/spec.md)、[spec/20261227-radar-ring-label-and-track-history-setting](../spec/20261227-radar-ring-label-and-track-history-setting/spec.md)）。
- **気象セル**: `utility/radar/weatherPollLoop` がマウント時に即時 1 回 `GET /api/scenario/weather` を取り、以降は位置更新と同じ `LOCATION_UPDATE_INTERVAL`（1000 ms）で再取得する（マウント用の別 fetch は置かず同一ループ）。シナリオ定義の円セルを地図とレンジリングのあいだに描画する。強度色は LIGHT `#2ea043` / MODERATE `#d29922` / HEAVY `#f85149` / EXTREME `#bc8cff`（塗り alpha ≈ 0.35）。`RADAR DISPLAY` の「WEATHER CELLS」チェックで ON/OFF（既定 ON、非永続。方位目盛と同型。トグルは描画のみで位置 API の `weatherAlert` には影響しない）。トグル直下の「ALTITUDE BAND」`<select>`（ALL / SFC–10000 / 10000–FL200 / FL200–FL300 / FL300–FL400 / FL400+。既定 ALL・非永続）はセル塗り／輪郭の描画対象だけを帯で絞る（`utility/radar/weatherAltitudeBand.ts` の inclusive overlap。欠如 base=0 ft / top=60000 ft。FL400+ は上限開。警報タグ・風読出し・ポーリングは非連動。[spec/20261227-weather-altitude-band-filter](../spec/20261227-weather-altitude-band-filter/spec.md)）。初回失敗・空配列は無描画。ポーリング失敗（HTTP・ネットワーク・不正ボディ）は前回成功セルを保持し、成功した空応答だけクリアする。飛行中リクエストがある tick はスキップし、アンマウントで interval 停止と abort（遅延解決は適用しない）。クライアントは `utility/api/weather.ts` の厳格パーサ（生成型は手編集しない）（[spec/20261227-weather-radar-layer](../spec/20261227-weather-radar-layer/spec.md)、[spec/20261227-weather-refresh](../spec/20261227-weather-refresh/spec.md)）。同一応答の任意 `windProfile`（高度昇順の読取専用。例: `3000ft 240° 15kt`）は「WEATHER CELLS」設定の直下に表示する。欠如・`null`・空・不正プロファイルは無描画でセル表示は変えない（[spec/20261227-wind-profile-readout](../spec/20261227-wind-profile-readout/spec.md)、Backend 契約は [spec/20261227-wind-profile](../spec/20261227-wind-profile/spec.md)）。
- **測距線（RBL）**: `RADAR DISPLAY` パネルのレンジリング設定の近くでツールをオンにし、2 クリックで始点・終点を取る（機体シンボル半径 30 px 内ならスナップ、そうでなければ緯度経度固定）。線ラベルは水平距離（小数 1 桁 + `NM`）と始点→終点の**真方位**（3 桁 + `T`）。両端が機体のときだけ水平 CPA 時間を付ける。同時表示は 1 本。解除ボタンまたは Escape で取り消し。ツールオン中はラベルドラッグを開始しない（オフ時は従来どおり）。
- **データブロック／リーダー線の自動配置**: 新規表示時に 8 方位（N〜NW、基準長 50 px）から重なりの少ないオフセットを割り当てる（定義源 `utility/aircraft/labelPlacement.ts`）。未固定ラベルだけが他ラベル・他機シンボル・画面外と重なったときに再配置する。手動ドラッグしたラベルは `labelPinned`（`client` 所有）で固定し、以後の自動配置では動かない。ラベルのダブルクリック、またはレーダー左上の **Reset label offsets** で固定解除して再配置する。位置 API／DTO は変更しない（[spec/20261122-leader-line-auto-placement](../spec/20261122-leader-line-auto-placement/spec.md)）。
- 経路情報の表示
- マウスインタラクション
- ズーム/パン機能

**データブロック（ラベル）の ETA**: バックエンドの `eta` は ISO 8601（UTC インスタント）。ラベル上ではデータブロック設定の **`etaTimeZone`（既定 UTC）** に従い **UTC または JST（固定 UTC+9）の `HH:mm`** で表示し、ブラウザのローカルタイムゾーンには依存しない（`formatEtaHhMm`。[spec/20260318-data-block-display-items/spec.md](../spec/20260318-data-block-display-items/spec.md)、[spec/20261220-eta-timezone-toggle/spec.md](../spec/20261220-eta-timezone-toggle/spec.md)、[Issue #91](https://github.com/HorusATC/Horus/issues/91)）。

### 2. 航空機制御パネル (ControlAircraft)

Operator 専用。管制官の音声指示を復唱した内容を**パイロット操縦目標**（高度・速度・針路）としてバックエンドへ送信し、シミュレーション上の機体がその目標に向かう。API / DTO 上のフィールド名は `instructedVector` だが、意味は**パイロットが適用した目標**であり、管制官がストリップに書くクリアランス記録とは別データである（後者は [spec/20260326-instruction-memo-radar-label/spec.md](../spec/20260326-instruction-memo-radar-label/spec.md)）。**速度モード**は GS (kt) / IAS (kt) / MACH の 3 択（`role="radiogroup"` `aria-label="Speed mode"`）。GS/IAS 時の速度欄ラベルは `Speed (GS)` / `Speed (IAS)`（単位 kt）、MACH 時は `Speed (MACH)`（単位 M、`inputMode="decimal"`）。Mach 下書きは整数速度下書きと分離し、既定 `0.78`、範囲 0.40–0.99・最大 2 小数（`utility/display/machInstructionInput.ts`）。アクティブな Mach は欄下に `Active: M0.78`、レーダーデータブロック同一スロットに `M78`（IAS の `Ixx` と相互排他。[spec/20261220-mach-speed-instruction-ui](../spec/20261220-mach-speed-instruction-ui/spec.md)）。**高度・速度・針路**は `type="text"` の下書きを EXECUTE / CONFIRM 時に検証し、前後空白を除いた十進整数だけを受け付ける（`1e3`・`250.5`・`100.0`・`0x10`・`abc`・`1e`・空欄は拒否し、丸め・切り捨てしない。共通パーサは `utility/display/parseWholeNumberString.ts`）。高度はさらに非負 100 ft 倍数（メッセージ例: `Altitude must be a multiple of 100 ft`。ICAO Doc 9432 §2.4。`utility/display/atcAltitudeStep.ts`）。速度は 0 以上の整数 kt、針路は 0–360 の整数（361 はクランプせず拒否）。ArrowUp / ArrowDown は utility で再実装してあり、高度は HTML `step="100" min={0}` と同じ lattice snap（on-step ±100、off-step は押した方向の次の百。例: 3050↑→3100、0 未満にしない）、速度と針路は ±1、Mach は ±0.01（0.40–0.99 クランプ）、空欄から ArrowUp は高度 100 / 速度 1 / 針路 1、針路は 0–360 に収める（360 の ArrowUp は 360 のまま、001 の ArrowDown は 0）。不正な文字列が入っている間は、矢印キーでも値を変えない。明示的な `"0"` は従来どおり送れるが、空欄は 0 に化けず拒否される。空欄は空に見え、プレースホルダに 0 は出さない。エラーは欄ごとに出し、その欄の編集・機体切替・成功で消える。拒否中の下書きは同じ機体への新しい `instructedVector` でも残る。すべての欄エラーを編集で消したあと（まだ送信していないとき）は保護が下り、同じ機体の新しい `instructedVector` に追従する。

**デザイン特徴**:

- `atc-surface` 背景と `atc-border` ボーダー
- 単位表示付きの入力フィールド（Altitude / Speed / Heading）
- ホバー・フォーカス時のスケーリングとグローエフェクト
- `button-gradient` による実行ボタン

### 2-1. スコーク制御パネル (SquawkControl)

Operator 専用。選択中の航空機にトランスポンダコード（スコーク）を割り当てる。`POST /api/aircraft/{callsign}/squawk` を呼び出し、Backend の `squawk` フィールドを更新する。

**主な機能**:

- **4桁入力**: 8進数（0-7）のみ受付、手動で任意のスコークを設定
- **緊急コードクイックボタン**:
  - `7500 HIJK` — 不法干渉（ハイジャック）、赤ボタン
  - `7600 RDOF` — 無線通信喪失、橙ボタン
  - `7700 EMRG` — 一般緊急、赤ボタン
- **CLEAR (1200)**: 通常のVFRスコーク（1200）に戻す

**レーダー表示**:

- 緊急スコーク設定中の機体は、データブロックに **HIJK** / **RDOF** / **EMRG** を赤または橙で表示
- シンボルに色付きリング（7500/7700 は赤、7600 は橙）を描画
- STCA 赤点滅（`riskLevel >= 70`）が発生している場合は、STCA 強調を優先
- 通常のスコーク値は、設定で squawk 表示を有効にしている場合のみデータブロックに表示

詳細は [spec/20261121-emergency-squawk/spec.md](../spec/20261121-emergency-squawk/spec.md) を参照。

### 2-1b. 緊急事態フラグ (EmergencyControl)

Operator 専用。選択中の航空機に訓練用の緊急事態フラグ（`NONE` / `MAYDAY` / `PAN_PAN`）を付ける。`POST /api/aircraft/{callsign}/emergency` を呼び出し、Backend の `emergency` を更新する。SSR スコーク（7500/7600/7700）とは完全に独立し、相互に導出・書換しない。

**主な機能**:

- **MAYDAY** / **PAN PAN** / **CLEAR**（`NONE`）の 3 ボタン（数値入力なし）
- 未選択時は `"Select aircraft to set emergency flag"`
- `409`（タワー移管後）・`404`（機体なし）・通信エラーを `role="alert"` で表示。レーダーは楽観更新せず、位置ポーリングの `AircraftLocationDto.emergency` を反映

**レーダー表示**（Operator / Controller 共通）:

- データブロックに **MAYDAY**（マゼンタ `#ec4899`）または **PAN PAN**（紫 `#c084fc`）を、緊急スコーク行（HIJK/RDOF/EMRG）の直前に表示
- `NONE` のときは行を出さない。シンボルリング優先度は変更しない（STCA / 緊急スコーク / MSAW / スコークフィルタのまま）

詳細は [spec/20261220-emergency-flag-ui/spec.md](../spec/20261220-emergency-flag-ui/spec.md) を参照。

### 2-1c. セクターハンドオフ (SectorHandoffControl)

Operator 専用。選択中の航空機にセクター間移管の表示用フラグ（`sectorHandoff`）を付ける。`POST /api/aircraft/{callsign}/sector-handoff` を呼び出し、Backend の `sectorHandoff` を更新する。`towerHandoff`（進入端への移管・削除）および `emergency` とは完全に独立する。

**主な機能**:

- 現状バッジ: **HANDED OFF**（`sectorHandoff === true`）/ **IN SECTOR**（それ以外）
- **HAND OFF TO SECTOR**（`handedOff: true`）/ **CLEAR HANDOFF**（`handedOff: false`）の 2 ボタン（数値入力なし）
- 既に目標状態のときは該当ボタンを無効化。`towerHandoff === true` のときは両ボタン無効＋説明ヒント（Backend は 409）
- 未選択時は `"Select aircraft to set sector handoff"`
- `409`（タワー移管後）・`404`（機体なし）・通信エラーを `role="alert"` で表示。レーダーは楽観更新せず、位置ポーリングの `AircraftLocationDto.sectorHandoff` を反映

**レーダー表示**（Operator / Controller 共通）:

- データブロックに **H/O**（スカイシアン `#38bdf8`）を `TWR` 行の直後に表示（`sectorHandoff === true` のときのみ）
- シンボルリング優先度は変更しない（STCA / 緊急スコーク / MSAW / スコークフィルタのまま）

詳細は [spec/20261220-sector-handoff-ui/spec.md](../spec/20261220-sector-handoff-ui/spec.md) を参照。

### 2-2. MSAW（最低安全高度警報・簡易版）

Backend の `msawAlert` をデータブロックに表示する。定義源は `utility/aircraft/msawAlert.ts`（ラベル `MSA` / `LOW`、琥珀 `#f59e0b`、通報用語）。EMRG の赤や STCA の黄／赤点滅とは色で区別する。

**レーダー表示**:

- データブロックに `MSA`（進入経路外）または `LOW`（進入廊内）を琥珀で表示（緊急スコーク行と同時表示可）
- シンボルリング優先度: STCA 赤点滅（`riskLevel >= 70`）> 緊急スコークリング > MSAW リング > STCA 黄（>= 30）> スコークフィルタ強調 > 気象進入リング
- Controller のみ、1 機以上が警報中なら STCA ストリップ直下の左アラート・スタック内に規程の通報用語（日本語・英語）を表示。音声は出さない。WX バナーと縦積みし、重ならない（[spec/20261227-weather-alert-banner](../spec/20261227-weather-alert-banner/spec.md)）
- 区域高度は訓練用簡略値であり公式 MVA ではない（Backend カタログの免責に従う）

詳細は [spec/20261122-msaw/spec.md](../spec/20261122-msaw/spec.md) を参照。

### 2-3. 気象セル進入アラート（レーダー表示）

Backend の任意 `weatherAlert` をデータブロックとシンボルリングに表示し、Controller / Operator 左上に英語バナーでも一覧する。定義源は `utility/aircraft/weatherAlert.ts`（厳格パーサ・`WX` / `WX?`・強度色）と `utility/aircraft/weatherAlertBanner.ts`（並び・最大 5 行）。「WEATHER CELLS」トグルはセル塗りのみで警報を隠さない。

**レーダー表示**:

- データブロックに `WX`（`trigger: INSIDE`）または `WX?`（`PREDICTED`）を MSAW 行の直後・`UNABLE ALT` の直前に表示。色は MODERATE `#d29922` / HEAVY `#f85149` / EXTREME `#bc8cff`（気象セル塗りと同色）
- シンボルリング: 上記より高優先のリングが無いときだけ `radius + 5`・線幅 2・強度色
- `location.ts` では `weatherAlert` を `polledMapped`（無効値は `null`）
- **バナー**（`weatherAlertBanner.tsx`）: STCA ストリップ直下の `radarLeftAlertStack` 内。行は `CALLSIGN TRIGGER INTENSITY`（例: `JAL123 INSIDE HEAVY`）。並びは INSIDE→PREDICTED、強度 EXTREME→HEAVY→MODERATE、callsign 昇順。最大 5 行、超過は `+N more`。INSIDE 行は赤系、PREDICTED 行は琥珀。警報なしは非表示。MSAW（Controller）と縦積み。API・生成型は非変更（[spec/20261227-weather-alert-banner](../spec/20261227-weather-alert-banner/spec.md)）

詳細は [spec/20261227-weather-alert-display/spec.md](../spec/20261227-weather-alert-display/spec.md)、[spec/20261227-weather-alert-banner/spec.md](../spec/20261227-weather-alert-banner/spec.md) を参照。

### 3. 指示メモ (InstructionMemo)

Controller 専用。レーダーで航空機を選択すると、入力欄に当該機の**実測**（`position.altitude` / `vector` の地速・針路、`GET /api/aircraft/location/all`）を自動で入れる（あとから「Refresh inputs from current」で取り直し可）。機体を切り替えると Current state と Recorded memo は即座に消え、同じ初回位置取得の `atcClearance`（あれば）から Recorded memo を再水和する（`null` / 欠落なら非表示。3 秒ポールでは Recorded memo を更新しない。切替前の遅延初回取得は `cancelled` で捨て、同一選択中の成功 RECORD は遅延初回取得より優先）。pending RECORD の完了適用は**選択コールサイン**で決める（A→B では B を汚さず、A→B→A で A に戻っていれば成功結果を載せ、失敗なら A にだけエラーを出す。選択解除→再選択 A も復帰と同じ。[spec/20261227-instruction-memo-pending-record-return](../spec/20261227-instruction-memo-pending-record-return/spec.md)）。新しい位置取得が返るまで「Refresh inputs from current」は出ない。切替前に飛んでいた 3 秒間隔の位置取得が後から返っても前機の Current state は戻さない。したがって Refresh から前機の実測を新機の下書きへコピーできない。Current state・Recorded memo・入力への現在値コピーは **整フィート / 整数 kt・°**（`formatDisplayWholeNumber` / `Math.round`）で表示し、API の生の浮動小数は出さない。Recorded memo は記録軸だけを出す（高度 ≥ 100、針路 > 0、地速 > 0。`atcClearanceMemoLine.ts` と同じ規則）。**Altitude / Speed / Heading** は `type="text" inputMode="numeric"` の下書きを RECORD 時に検証し、十進整数だけを受け付ける（`1e3`・小数・`0x10`・`abc`・`1e`・空欄は拒否。丸めない。`utility/display/parseWholeNumberString.ts`）。高度はさらに非負 100 ft 倍数でなければ拒否（ICAO Doc 9432 §2.4。実測コピーが刻み外でも欄には出せるが確定は拒否）。ArrowUp / ArrowDown は utility で再実装してあり、高度は HTML `step="100" min={0}` と同じ lattice snap（on-step ±100、off-step は押した方向の次の百。例: 3050↑→3100、0 未満にしない）、速度と針路は ±1、空欄から ArrowUp は高度 100 / 速度 1 / 針路 1、針路は 0–360 に収める（360 の ArrowUp は 360 のまま、001 の ArrowDown は 0）。不正な文字列が入っている間は、矢印キーでも値を変えない。明示的な `"0"` は既存どおりその軸を記録しない。速度 0・針路 0 も同様（北は 360°）。針路 361 はクランプせず拒否。空欄は空に見え、プレースホルダに 0 は出さない。エラーは欄ごとで、当該欄の編集・機体切替・成功・「Refresh inputs from current」で消える。拒否中の下書きは同じ機体への遅延位置取得でも残る。すべての欄エラーを編集で消したあと（まだ RECORD していないとき）は保護が下り、遅延していた位置取得の完了で欄が実測に追従する。管制官が発出した**クリアランス**を数値で編集し、**RECORD** で `POST /api/aircraft/{callsign}/atc-clearance`（BFF 経由）へ送信する。

**右パネル配置**（`controllerSidePanel.tsx`）: ROUTE DISPLAY SETTINGS / RADAR DISPLAY / DATA BLOCKは Instruction memo の**下**に続く。メモの Altitude / Speed / Heading / RECORD の上には重ねない。設定 3 枚が折りたたんであるとき、1280×720 / 1440×900 / 1500×950 では右パネルをスクロールせずに入力欄と RECORD がすべて見える（STAR 到着機・STCA ペア 0–4 組の機も含む。フライトプラン一覧は `max-h-14`、STCA ペア一覧は `max-h-14` の内部スクロールで高さを譲り、`Current:` と STCA 件数見出しはスクロール箱の外に残す）。設定や長い経路で列全体がはみ出すときは右パネルを縦スクロールすれば設定にも届く。機体未選択で余白があるときは設定を下へ寄せてよい（[spec/20261206-controller-settings-overlap](../spec/20261206-controller-settings-overlap/spec.md)、[spec/20261206-controller-memo-visible](../spec/20261206-controller-memo-visible/spec.md)）。

バックエンドが `atcClearance` として保持し、`GET /api/aircraft/location/all` で全クライアントに配信。**レーダー上の「管制メモ行」**（`atcClearance` vs 実測の差、略号・スラッシュ表記）は **Controller 画面（`/controller`）のレーダーのみ**に描画する。Controller では **管制クリアランスに高度が記録されているとき**、データブロックの **2 行目（↑/↓ 付き高度行）** はパイロット目標ではなく **クリアランス高度 vs 実測** を表示する（管制メモとパイロット目標を混同しない）。クリアランス未記録時はポーリングの `instructedVector.altitude`（パイロット操縦目標）を目標側に使う。位置ポーリングは Operator / Controller 共通で `Aircraft.applyPolledFields` により **polled** フィールド（`instructedVector` 含む）を同期する。Aircraft の全データキーは `client`（`label` / `labelPinned` / `positionHistory`）・`identity`（callsign・type・model・OD 空港）・`polled` に閉じた分割（`AIRCRAFT_FIELD_PARTITION`）で、`AircraftLocationDto` 側も対応する分割と DTO→Aircraft 対応表で `tsc` が片方だけのフィールド追加を検知する（[spec/20261122-static-checks-phase2](../spec/20261122-static-checks-phase2/spec.md)）。identity は構築時のみ DTO から入れ、ポーリングでは上書きしない。#123 は Pick と `applyPolledFields` の間だけを守っていた（[spec/20261122-controller-stale-target-altitude](../spec/20261122-controller-stale-target-altitude/spec.md)）。その場合、水色の管制メモ行から **高度ペアは省略**し、針路・地速の差分のみを出す。Operator 画面（`/operator`）ではパイロット目標行（`instructedVector` vs 実測）のみとし、管制メモ行は表示しない（役割分担と主ブロックとの見かけ上の重複を避ける）。管制メモ行の ON/OFF は Controller のデータブロック設定のみ。`POST .../control` は呼ばず、機体のパイロット目標（`instructedVector`）は変更しない。

### 4. Fix選択モード (SelectFixMode)

Operator 専用。航空機の指示先 Fix をレーダー上で選択し、`Direct To` または `Hold` を選んで実行する。Hold では入方向・レグ（分または NM）・旋回方向に加え、任意の **AS PUBLISHED** チェックボックス（既定オフ。オン時は入方向・レグ・旋回入力を無効化し、リクエストは `asPublished: true` のみで明示フィールドを省略。CONFIRM / CANCEL / Fix 変更でオフに戻す）、任意の **EFC (HHMM)**（Expect Further Clearance）と **EAT (HHMM)**（Expected Approach Time）（いずれも `type="text"` `inputMode="numeric"` `maxLength={4}`）を指定できる。空欄は省略、不正な HHMM は `role="alert"` で拒否して送信しない。レーダーデータブロックはポーリングの `holding.efcTime` / `holding.eatTime` を既存待機行へ連結し `HLD DIR EFC 1430 EAT 1445` のように表示する（[spec/20261220-hold-efc-ui](../spec/20261220-hold-efc-ui/spec.md)、[spec/20261220-hold-eat-ui](../spec/20261220-hold-eat-ui/spec.md)、[spec/20261227-hold-as-published-ui](../spec/20261227-hold-as-published-ui/spec.md)）。

### 5. フライトプラン設定ページ (Flight Plan Setup)

`/flight-plan-setup`。左は生成り色の計画ストリップ、右は角丸のチャートである。文言は ja / en に対応し、ストリップ上部の言語切替で切り替える（以下のラベルは EN 表記）。空の状態ではコールサイン・出発空港・到着空港だけを入れて **Place on the chart** する。初期位置は出発空港の座標、高度 31,000 ft・針路 90°・地速 450 kt で置かれ、続けて経路提案が書き込まれる。空港は `GET /ats/airports` の名称・IATA・ICAO から選ぶ。選択機の巡航フィックスは番号付き一覧で、削除・Up/Down・ドラッグがすぐに経路へ反映される。**巡航高度**（機ごと `AircraftRouteEditor`・O/D グループ）は `step="100"` `min={0}` で、新たに入力した値が 100 ft 倍数でなければ拒否する（スナップしない。未編集の元値は端数・刻み外でも保持。拒否した値は速度・経路の後続保存やグループの部分 Apply に漏れず、欄と `Altitude must be a multiple of 100 ft` は高度の再編集・機体/O/D 切替・有効な高度の確定まで残る。機ごとの巡航は 0 および負値（例: -100）も同じメッセージで拒否する。空欄 blur は中止として格納表示へ戻す。同一機体の格納値がグループ Apply や再 import で変わったときは、拒否中でなければ高度を読み直し、速度は常に読み直す。グループ Apply は高度だけ拒否なら何も書かず、経路・速度だけ変わっていればそれらを格納高度のまま部分適用する。Export 上の巡航高度は確定済みの格納値。[spec/20261129-altitude-input-100ft](../spec/20261129-altitude-input-100ft/spec.md)、[spec/20261129-rejected-altitude-preserved](../spec/20261129-rejected-altitude-preserved/spec.md)、ICAO Doc 9432 §2.4。矢印キーはブラウザの number 入力どおり動き、空欄または 0 から ArrowUp で 100、刻み外の値からは次の百へ進み、ArrowDown は 0 で止まる。）。**開始高度**（`InitialPositionEditor`）と JSON Import は 100 ft 制約を付けない（53 / 54 / 30999 ft など物理初期値をそのまま保存・読込できる）。**スポーン時刻**（`SpawnTimeEditor`、経路編集と開始状態の間）は `NumericTextInput`（`spawnTimeSeconds`、整数 `0..86400`、`MAX_SPAWN_TIME_SECONDS` を `utility/api/scenario.ts` から参照。`type="number"` は使わない）で編集する。`0` / `null` / 省略は即時。Aircraft 表の各行に `IMMEDIATE` または `formatSimTime`（例: `T+01:00`）バッジを出し、予約機があるときだけ見出し下に `N immediate · M scheduled` 要約を出す。Export は格納表現を勝手に正規化しない。[spec/20261220-flight-plan-setup-spawn-time](../spec/20261220-flight-plan-setup-spawn-time/spec.md)。**気象**（`WeatherEditor`）は `scenario.weather` の cells（任意 drift）と windProfile を ADD/EDIT/REMOVE し、空なら `weather` キーを付けない（[spec/20261227-fps-weather-authoring](../spec/20261227-fps-weather-authoring/spec.md)）。経路プレビュー（`RoutePreviewMap`）は保存済み cells をレーダー同色の塗り円で経路の下に描き、ドリフト中は 5 分予報矢印と `HHH/SS` も出す（表示のみ・高度帯無視・ポインタ挙動不変。[spec/20261228-fps-weather-preview](../spec/20261228-fps-weather-preview/spec.md)）。**AUTO SPAWN**（`AutoSpawnEditor`、WEATHER の下）は `scenario.autoSpawn` の難易度・間隔・上限・テンプレートセット・加重・任意 seed を編集し、オフなら `autoSpawn` キーを付けない（[spec/20261228-fps-auto-spawn](../spec/20261228-fps-auto-spawn/spec.md)）。チャート見出しの下に、フィックスクリックで末尾追加、緑の区間クリックで挿入、オレンジの Now ドラッグで初期位置、という操作が常時出る。テンプレート（Haneda sample / Sample with routes）、JSON の Import / Export、同じ出発・到着への一括上書きは残す。開始はストリップ下端の **Start simulation**。

### 6. フライトプラン制御 (FlightPlanControl)

Operator 専用。Direct To（Fix 名入力）、Hold At Fix（入方向コース・レグ分/NM・右/左旋回。既定は右旋回、高度 ≤14,000 ft なら 1 分レグ・超えなら 1.5 分、入方向は機体から Fix への方位）、最終進入（`JOIN FINAL`）、進入復行（`GO AROUND`: 同じ空港・滑走路の方位で、入力した高度まで上昇。現在高度より 500 ft 以上。上昇高度は `step="100"` `min={0}`、非負の倍数以外は送信前に拒否。矢印キーはブラウザの number 入力どおり動き、空欄または 0 から ArrowUp で 100、刻み外の値からは次の百へ進み、ArrowDown は 0 で止まる。）、出発初期上昇（`DEPART`: カタログ物理進入端へ置き、標高+35 ft から滑走路真方位で上昇。任意の初期針路は DER 標高+400 ft まで滑走路方位維持。地上滑走・SID なし。開始高度より 500 ft 以上。上昇高度も同様に 100 ft 刻み・非負）、タワー移管（`HAND OFF TO TOWER`: 同じ空港・滑走路。`HEADING` で末端 10 NM 以内かつ、風込みの予測軌道が末端 0.5 NM 以内を通る機体。拒否時は `DEP` 状態を消さない）、Resume Navigation（SID VA 中は VA を維持し公示高度まで次フィックスへ進めない）、および `POST /api/aircraft/{callsign}/assign-procedure`（SID/STAR 割当。経路再割当は JOIN FINAL 進入コースを消す）をバックエンドへ送信。
空港・滑走路入力は現行 ATIS の使用滑走路で初期表示するが、API には明示して送る（使用滑走路変更だけでは進入中機体は付け替わらない）。復行中は `GA`、初期上昇中は `DEP`、移管後は `TWR` をレーダーラベルに出す（位置 API の `goAround` / `initialClimb` / `towerHandoff` 射影と同意味）。詳細は [spec/20261122-initial-climb](../spec/20261122-initial-climb/spec.md)、[spec/20261123-nav-mode-validate](../spec/20261123-nav-mode-validate/spec.md)。

### 7. 経路情報表示設定 (RouteInfoDisplaySetting)

カスタムデザインのチェックボックスを使用した設定パネル。経路表示のオン/オフを切替。

### 8. セクター選択 (SectorSelector)

カスタムドロップダウンデザインによるセクター選択。

**デザイン特徴**:

- カスタム矢印アイコン
- ホバー時のネオンエフェクト
- フォーカス時のボーダー強調

### 9. 表示範囲設定 (DisplayRangeSetting)

`NumericTextInput` による **テキスト数値入力**（`type="text"` `inputMode="numeric"`）。**Enter** または **blur** で整数を確定し、有効範囲は **10–4000 km**（`numericFieldRules.displayRangeKm`）。範囲外・構文エラーはコミットせず、欄には不正な入力文字列を残したまま赤いメッセージと `aria-invalid` を出す。`Current:` 表示とプログレスバー幅は**直前の確定値**のまま。空欄の blur は確定中止として格納表示へ戻す。**矢印キーとマウスホイールでの刻み変更は意図的に提供しない**（ブラウザ `type="number"` のスピンと同様の段階入力はしない）。

**デザイン特徴**:

- プログレスバースタイルの視覚化（min / Current / max）
- 現在値の動的表示

### 数値入力欄

フライトプラン設定・表示範囲・GO AROUND / DEPART 上昇高度など、多くの整数／小数欄は **`NumericTextInput`**（`components/NumericTextInput.tsx`）と **`utility/input/numericFieldRules.ts`** で共通実装する。確定は **Enter** と **blur** のみ。空欄 blur は送信しない。不正値はコミットせず、欄には不正な入力を残したままエラーを表示する（格納値は親の `value` のまま）。**矢印キー・ホイール刻みは無し**（Operator パネルの操縦目標・指示メモの ArrowUp/Down は別コンポーネントで再実装済み）。

| ルール名                | 用途                        | 範囲                                                                 | 出典                                                                                                                                                                                     |
| ----------------------- | --------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `displayRangeKm`        | レーダー表示範囲            | 整数 10–4000 km                                                      | Frontend: 既存 `min`/`max`・ラベル。**整数は PdM 決定**                                                                                                                                  |
| `startLatitudeDeg`      | 開始緯度                    | 小数 −90–90°                                                         | **PdM 決定**（緯度の定義域。Backend は `@NotNull Double` のみ）                                                                                                                          |
| `startLongitudeDeg`     | 開始経度                    | 小数 −180–180°                                                       | **PdM 決定**（経度の定義域。同上）                                                                                                                                                       |
| `startAltitudeFt`       | 開始高度                    | 整数 0–60000 ft                                                      | Backend: `minAltitude 0` / `FighterJet.maxAltitude 60000`。**最大の採用は PdM 決定**                                                                                                     |
| `startHeadingDeg`       | 開始針路                    | 整数 0–360°（**0 と 1–360 を受理**；確定時 **360→0**、送信は 0–359） | **PdM 決定**（ATC で北を 360 と言う。API は 0–359）                                                                                                                                      |
| `startGroundSpeedKt`    | 開始地速                    | 整数 0–1500 kt                                                       | Backend: `FighterJet.maxSpeed 1500`。**採用は PdM 決定**                                                                                                                                 |
| `startVerticalSpeedFpm` | 開始垂直速度                | 整数 −15000–15000 fpm                                                | Backend: `maxClimbRate 15000`。**降下側対称は PdM 決定**                                                                                                                                 |
| `cruiseAltitudeFt`      | 巡航高度（機別・グループ）  | 整数 100–45000 ft、**100 ft 刻み**                                   | 最小は機体側と揃える。刻み: `ATC_ALTITUDE_STEP_FT`。**最大 45000 は PdM 決定**                                                                                                           |
| `cruiseSpeedKt`         | 巡航速度（機別・グループ）  | 整数 1–600 kt                                                        | Backend: `instructedIndicatedAirspeed` `@Min(1) @Max(600)`。**巡航への流用は PdM 決定**                                                                                                  |
| `climbAltitudeFt`       | GO AROUND / DEPART 上昇高度 | 整数 1000–45000 ft、**100 ft 刻み**                                  | Backend: `GoAroundRequestDto` / `DepartRequestDto` `@Min(1000) @Max(45000)` + `ATC_ALTITUDE_STEP_FT`                                                                                     |
| `crossingAltitudeFt`    | 通過高度制限（Operator）    | 整数 100–45000 ft、**100 ft 刻み**                                   | Backend: `AltitudeConstraintRequestDto.altitudeFt` `@Min(1) @Max(45000)`。Frontend は 100 ft 格子（[spec/20261129-altitude-input-100ft](../spec/20261129-altitude-input-100ft/spec.md)） |
| `spawnTimeSeconds`      | シナリオ `spawnTime`（FPS） | 整数 0–`MAX_SPAWN_TIME_SECONDS`（86400）。**step なし**              | Backend / `utility/api/scenario.ts` と同じ上限。[spec/20261220-flight-plan-setup-spawn-time](../spec/20261220-flight-plan-setup-spawn-time/spec.md)                                      |

### 9b. 通過高度制限 (AltitudeConstraintControl)

Operator 専用（`/operator` 右パネル、飛行計画表示とフライトプラン操作の間）。折りたたみ **CROSSING ALTITUDE**（既定は閉じる）。開くと `GET /api/aircraft/{callsign}/flightplan` の残ウェイポイント（`route[]`）から fix を選び、`AT` / `AT_OR_ABOVE` / `AT_OR_BELOW` と高度を `NumericTextInput`（`crossingAltitudeFt`）で指定して `SET RESTRICTION`、または既存制約を `CLEAR RESTRICTION`（`constraint: "NONE"`、`altitudeFt` は送らない）する。成功時は `notifyFlightPlanChanged` で飛行計画表示を更新し、到達不能なら `UNABLE ALT`、`HEADING` / `DIRECT_TO` / `HOLDING` 中は Resume 後に効く旨を出す。

### 10. シミュレーション制御 (SimulationControlButtons)

Operator 専用（`/operator` 右パネル）。START / PAUSE に加え（Backend に reset API は無いので RESET ボタンは置かない。状態を空にするのはシナリオ load）、**時間倍率**をプリセット（`0.25` / `0.5` / `1` / `2` / `4` / `10`）から選択。`utility/api/simulation.ts` 経由で `GET` / `PUT /api/simulation/speed` を呼び出し、現在倍率と壁時計あたりのティック間隔（ms）を表示する。

### 10b. 段階スポーン保留 (ScheduledSpawnsPanel)

Operator 専用（`/operator` 右パネルの SIMULATION CONTROL と AUTO SPAWN の間）。`GET /api/scenario/scheduled` を約 1 秒ごとにポーリングし、保留中スポーンのコールサイン・カウントダウン（`T-MM:SS`）・目標時刻（`@T+MM:SS`）・機種・OD・手続き ID を表示する。初回応答前と `scheduledCount === 0` では描画しない（即時シナリオでサイドバーを汚さない）。取得失敗時はコンパクトなエラー注記のみ。クライアントは `utility/api/scheduledSpawns.ts`（timeout・AbortSignal・厳格パーサ）と `utility/scenario/scheduledSpawnFormat.ts`。シナリオ JSON の `spawnTime` は `utility/api/scenario.ts` が `0..86400` の整数（または null/省略）に制限する。[spec/20261220-scheduled-scenario-spawn-ui](../spec/20261220-scheduled-scenario-spawn-ui/spec.md)。同ファイルの `parseScenarioJson` は各機の `initialPosition`（緯度・経度・高度・針路・地速・垂直速度）と `flightPlan`（callsign・空港 ICAO 形式・巡航高度/速度・route・重複 callsign）、任意の `depart` / `procedureId` / `transitionId`、およびトップレベル `atis` / `weather`（`cells` 最大 20・強度列挙・高度帯・任意 `driftSpeedKt` 0..150 / `driftHeadingDeg` 0..360・ペアリングは Backend 同形・`windProfile` 最大 10・高度厳密昇順）/ `autoSpawn`（interval 5..3600・cap 1..100・templates 1..20・任意 seed・`templateWeights` 同長かつ 1..10）も検証し、空オブジェクトや型・int32・範囲不正を機体 index・callsign（または `atis[j]` / `weather.*` / `autoSpawn.*`）付きで拒否する（同梱テンプレートはすべて有効。滑走路・手続きの実在は load 時。[spec/20261220-scenario-initial-position-validation](../spec/20261220-scenario-initial-position-validation/spec.md)、[spec/20261226-scenario-flight-plan-validation](../spec/20261226-scenario-flight-plan-validation/spec.md)、[spec/20261227-scenario-optional-fields-validation](../spec/20261227-scenario-optional-fields-validation/spec.md)、[spec/20261227-scenario-weather-autospawn-validation](../spec/20261227-scenario-weather-autospawn-validation/spec.md)、[Issue #83](https://github.com/HorusATC/Horus/issues/83)）。

### 10c. 定期自動スポーン (AutoSpawnPanel)

Operator 専用（`/operator` 右パネルの SCHEDULED SPAWNS と SESSION RECORDING の間。常時表示）。先頭の DIFFICULTY（EASY / NORMAL / HARD / CUSTOM。既定 NORMAL）は interval・cap の select だけを書き換える（API は呼ばない。EASY=120 s/cap 5、NORMAL=60/10、HARD=30/20。手変更は CUSTOM。テンプレートセットは独立）。間隔（sim 秒 15/30/60/120/180/300、既定 60）・上限機数（5/10/15/20/30/50、既定 10）・テンプレートセット（RJTT STAR arrivals / VAMOS departures / 両方。`SAMPLE_SCENARIOS` 由来）・テンプレートごとの WEIGHT（1..10・既定 1。`<select>` のみ）を選び、`POST /api/scenario/auto-spawn/start`（`seed` 省略。すべて 1 のとき `templateWeights` キー省略、いずれかが非 1 なら `templates` と同順で送信。セット変更時は残存 callsign の weight を継承し新規は 1）で開始・再適用、`POST .../stop` で停止する。STATUS 領域は実行中の値を示し、select 変更は APPLY まで反映されない。status に `templateWeights` があるとき MIX（例 `A×3 B×1`）を表示し、欠如時は従来どおり。`GET /api/scenario/auto-spawn` を約 1 秒ごとに chained `setTimeout` でポーリングし、ON/OFF・間隔・cap・テンプレ数・spawned/skipped・次スポーンまでの `T-MM:SS`・sim `T+MM:SS` を表示する（ポーリングは select を上書きしない）。開始／停止の失敗は `role="alert"`、ポーリング失敗は `AUTO SPAWN STATUS UNAVAILABLE`（操作は継続）。クライアントは `utility/api/autoSpawn.ts`・`utility/scenario/autoSpawnTemplates.ts`・`utility/scenario/autoSpawnDifficultyPresets.ts`・`utility/scenario/autoSpawnTemplateWeights.ts`。[spec/20261227-auto-spawn-operator-ui](../spec/20261227-auto-spawn-operator-ui/spec.md)、[spec/20261227-auto-spawn-difficulty-presets](../spec/20261227-auto-spawn-difficulty-presets/spec.md)、[spec/20261227-weighted-traffic-mix-ui](../spec/20261227-weighted-traffic-mix-ui/spec.md)。

### 11. セッション記録 (SessionRecordingPanel)

Operator 専用（`/operator` 右パネルの AUTO SPAWN 直下）。`GET /api/session/summary` を約 3 秒ごとにポーリングし、シナリオ名・開始時刻（UTC）・シミュレーション時間・航跡サンプル数・イベント数を表示する。`DOWNLOAD TRACKS (CSV)` / `DOWNLOAD EVENTS (JSONL)` で同一オリジンの `/api/session/tracks.csv`・`/api/session/events.jsonl` を取得し保存する（Next.js `rewrites` が Backend へ転送）。折りたたみ **REPORT**（既定は閉じる）は `GET /api/session/report` をオンデマンド取得し、整数採点（`SCORING`・等級 A–F・5 行 `DEDUCTIONS`）と機数・操作・STCA/MSAW の件数と継続秒、および任意の `weather` があるとき `WEATHER ALERTS` KPI（EPISODES IN/PRED・ALERT 秒・PEAK）と非空時の `WEATHER AIRCRAFT` 行を表示する（スコア／等級は API 値をそのまま表示し、クライアントでは再計算しない。気象は採点非連動。[spec/20261227-session-report-weather](../spec/20261227-session-report-weather/spec.md)）。`DOWNLOAD REPORT (JSON)` は再 GET した応答本文をそのまま `horus-session-<slug>-<stamp>-report.json` で保存する（CSV/JSONL と共有の二重ダウンロードガード）。REPORT 直下の折りたたみ **WEATHER ALERTS** / **WEATHER CHANGES**（既定は閉じる）は、いずれかの展開時と各 `REFRESH` でのみ共有の `events.jsonl` 取得を行い、アラートは `WEATHER_ALERT_CHANGE` をファイル順で sim 時刻・callsign・`INTENSITY/TRIGGER` の from → to（欠如は `—`）として一覧し、変更は成功 2xx の `OPERATOR_INPUT`（`PUT /api/scenario/weather`→`CELLS`、`PUT /api/scenario/wind-profile`→`WIND PROFILE`、`POST /api/scenario/load`→`SCENARIO LOAD`）を sim 時刻・kind・要約（cells / levels 件数。load は weather ブロックが無ければ `no weather`。`bodyTruncated` や不正 body は `details unavailable`）として一覧する（他 kind・非 2xx・不正行はスキップ。クライアントは `utility/api/session.ts` の `fetchSessionEventsText` と `utility/session/weatherAlertTimeline.ts` / `weatherChangeTimeline.ts`。[spec/20261227-session-weather-alert-timeline](../spec/20261227-session-weather-alert-timeline/spec.md)、[spec/20261228-weather-change-timeline](../spec/20261228-weather-change-timeline/spec.md)）。気象節の後の折りたたみ **INSTRUCTIONS & ALERTS**（既定は閉じる）は展開時と `REFRESH` で同 JSONL を取得し、管制・運用指示の `OPERATOR_INPUT` と `CONFLICT_ALERT_CHANGE` / `MSAW_ALERT_CHANGE` をファイル順で一覧する（気象系 path と `WEATHER_ALERT_CHANGE` は除外。非 2xx は `FAILED <status>`。クライアントは `utility/session/sessionActionTimeline.ts`。[spec/20261228-session-action-timeline](../spec/20261228-session-action-timeline/spec.md)）。Backend 停止時は `BACKEND UNREACHABLE`、未 load は `NO SESSION`、航跡 0 件は CSV のみ disabled。満杯時は約 50 MB をブラウザメモリに載せる。新しいシナリオ load で記録は置き換わる。

### 11b. ライブ気象セル (WeatherCellsPanel)

Operator 専用（`/operator` 右パネルの SESSION RECORDING 直下。常時表示。Controller には出さない）。WIND PROFILE パネルの直前。マウント時に `GET /api/scenario/weather`（`fetchWeather`）でアクティブセルを読み、件数と一覧（`#n INTENSITY lat, lon · radius NM`＋任意高度帯＋任意 `drift N kt / HHH`）を表示する。マウント後はレーダーと同じ `LOCATION_UPDATE_INTERVAL`（1000 ms）で一覧を再 GET し、ドリフト移流後の座標を追従する（リクエストロック中はスキップ。ポール失敗は黙殺で一覧・エラーを変えない。行 `key` は list index のみなのでドリフト中も REMOVE / EDIT の DOM identity とフォーカスを保つ）。`ADD CELL` は下書き（既定 lat 35.55 / lon 139.78 / radius 10 NM / MODERATE。高度・ドリフトは空欄可）をクライアント検証してから現行セルを再 GET し、`PUT /api/scenario/weather`（`updateWeather`）で fresh＋1 件を置換する（上限は fresh 件数で判定）。任意 `DRIFT SPEED (KT)`（0..150）と `DRIFT HDG (DEG)`（0..360 真方位・進行方向）は Backend と同ペアリング（speed>0 なら heading 必須、heading ありなら speed 必須、speed 0＋heading は許可。両方空欄はキー省略）。`EDIT` は行下に同一 8 フィールドのインライン editor を prefills（座標は `String(value)`。同時に 1 行のみ。ポールは editor を上書きしない）。`SAVE` は検証後に再 GET し、緯度／経度テキストが prefills から変わっていなければ fresh の移流座標を、変わっていれば編集値を使い、当該 index を置換して PUT する（index 範囲外は PUT せず fresh で一覧差し替え・`Cell no longer exists`）。`CANCEL` は無通信で閉じる。`REMOVE` も変異前に再 GET し、fresh から当該 index を除いて PUT する（index 範囲外は PUT せず fresh で一覧差し替え。編集中行の REMOVE と `CLEAR ALL` は editor を閉じる）。`CLEAR ALL` は空配列 PUT のまま。既存セルのドリフト速度・方位は再送で保持し、移流後の中心をアンカーにするため巻き戻さない。成功時のみサーバ応答で一覧を更新し、失敗時は一覧を変えず `role="alert"`。`REFRESH` は再 GET。`DOWNLOAD WEATHER` はクリック時に fresh `fetchWeather` し、移流後の `cells` と任意 `windProfile` をシナリオ JSON の `weather` ブロック同形（空プロファイルはキー省略・欠如ドリフト／高度はキー省略。空気象は `{ "weather": { "cells": [] } }`）で `horus-weather-yyyyMMddTHHmmssZ.json` として保存する（`utility/weather/weatherDownload.ts` + `downloadBlob`。ポールキャッシュは使わない。失敗時はダウンロードせず action error）。最大 20 件で ADD を無効化し上限通知を出す。ヘッダは `flex-wrap` で CLEAR ALL が枠内に収まる。入力は `type="text"`（lat/lon/radius/drift は `inputMode="decimal"`、高度は `inputMode="numeric"`）と強度 `<select>`（`<input type="number">` 禁止）。RadarCanvas は既存の 1 秒 `startWeatherPoll` で塗りを追従する（本パネルはキャンバスを直接触らない）。クライアントは `utility/api/weather.ts` と `utility/weather/weatherCellDraft.ts` / `weatherCellMutation.ts` / `weatherDownload.ts`。[spec/20261227-weather-cells-operator-ui](../spec/20261227-weather-cells-operator-ui/spec.md)、[spec/20261227-weather-cell-drift-ui](../spec/20261227-weather-cell-drift-ui/spec.md)、[spec/20261227-weather-cells-drift-consistency](../spec/20261227-weather-cells-drift-consistency/spec.md)、[spec/20261227-weather-cell-edit](../spec/20261227-weather-cell-edit/spec.md)、[spec/20261228-download-weather](../spec/20261228-download-weather/spec.md)。

### 11c. ライブ高度別風 (WindProfilePanel)

Operator 専用（`/operator` 右パネルの WEATHER CELLS 直下。常時表示。Controller には出さない）。マウント時に `GET /api/scenario/wind-profile`（`fetchWindProfile`）で `{ levels }` を読み、件数と一覧（`#n altitudeFt ft · directionDeg° · speedKt kt`）を表示する。ローカルで `ADD LEVEL` / インライン `EDIT` / `REMOVE` し、`APPLY` で全リストを昇順に `PUT` する（APPLY 前に再 GET。失敗時は送らない。空リスト APPLY でクリア）。行 `key` は安定 ID（編集値非依存）。編集中の前方行 REMOVE でも editor は編集中行に残る。ポールは `LOCATION_UPDATE_INTERVAL`（編集中および ADD / REMOVE / SAVE の未適用変更があるあいだは一覧を上書きしない。APPLY 成功後に再開。ポール結果の適用は解決時点の editor / 未適用状態で判定）。インライン editor 表示中は APPLY を無効化する。検証境界は `utility/api/scenario.ts` の共有定数。入力はすべて `type="text"` + `inputMode="numeric"`。読取専用 WIND PROFILE 表示は既存 weather ポールのまま。クライアントは `utility/api/scenarioWindProfile.ts` と `utility/weather/windProfileDraft.ts` / `windProfileMutation.ts`。[spec/20261228-live-wind-profile](../spec/20261228-live-wind-profile/spec.md)。

## 状態管理

React Context APIを使用して、以下の状態を管理しています：

1. **中心座標** (CenterCoordinateContext)
2. **表示範囲** (DisplayRangeContext)
3. **経路情報表示設定** (RouteInfoDisplaySettingContext)
4. **データブロック表示設定** (DataBlockDisplaySettingContext) — SQUAWK・TYPE・ETA・**ATC CLEARANCE MEMO** の表示 ON/OFF、および ETA の **UTC / JST**（`etaTimeZone`、メモリのみ・既定 UTC。**ATC MEMO トグルは Controller 画面のみ**。Operator では該当チェックボックスを出さない。タイムゾーン切替は両画面）
5. **SQUAWK 強調フィルタ**（RadarCanvas）— 4桁の完全一致入力で対象機を強調（未割当 `---` は対象外、STCA 強調がある場合は STCA を優先）
6. **Fix選択モード** (SelectFixModeContext)
7. **速度ベクトル予測時間** (VelocityVectorLookaheadContext) — レーダー上の速度ベクトル線の長さに対応する時間（分）。Controller / Operator 共通、`localStorage` 永続化
8. **選択航空機** (SelectedAircraftContext) — callsign と `instructedVector`（パイロット操縦目標: altitude, groundSpeed, heading）
9. **RBL ツール** (RblToolContext) — 測距線のオン／オフ、取り途中の始点、確定済み 1 本。Controller / Operator 共通（キャンバス状態、永続化なし）
10. **ロケール** (LocaleContext) — `ja` / `en`（既定 `ja`）。`localStorage`（`horus.locale`）に永続化し、マウント後に復元。SSR／初回描画は常に `ja`（ハイドレーション不一致を避ける）。`document.documentElement.lang` を同期。辞書は `utility/i18n/messages.ts`（キー欠落は `tsc` で検出）。追加の i18n npm 依存は置かない。移行済みの画面はトップ（`/`）・`/help`・`/flight-plan-setup`。Flight Plan Setup のステータス行はメッセージキーと差し込み値で保持し、言語切替で直ちに再描画する。Controller / Operator は設計上英語のままで、共有の `NumericTextInput`（エラー文言を含む）も英語を保つ。

## API通信

クライアントは同一オリジン（`/api/*`）を呼び出し、Next.js の `rewrites` が Java バックエンドへ転送します。主なエンドポイント：

- `GET /api/aircraft/location/all` - 航空機位置一覧取得（各要素に `atcClearance` / `squawk` / `navigationMode` / `goAround` / `initialClimb` / `towerHandoff` / `msawAlert` を含む。`msawAlert` は常に存在し、未警報時は `null`、警報時は `{ type, msaFt, trigger }`。`navigationMode=HOLDING` はデータブロックで `HLD`（進入方式があれば `HLD DIR` / `HLD TDP` / `HLD PAR`。任意 `holding.efcTime` / `holding.eatTime` があれば順に `HLD ... EFC HHMM` / `HLD ... EAT HHMM`）を表示し、任意の `holding`（指示レーストラックの `pattern` 頂点と任意の `entryProcedure` / `efcTime` / `eatTime`）があるときレーダーに琥珀色の破線オーバーレイとフィックス付近の進入ラベルを描く。Resume 後や非待機機では `holding` は省略される。`holding` は polled（Controller は Hold を出さないため位置ストリーム経由）。`HoldingPatternDto` のキーは `HOLDING_PATTERN_DTO_FIELD_PARTITION`（`satisfies Record`）で網羅。`msawAlert` が非 null のとき `MSA` / `LOW` をデータブロックに表示。任意の `weatherAlert` は `polledMapped` で `Aircraft.weatherAlert` に写像し、データブロックに `WX` / `WX?`（強度色）と、高優先リングが無いときの気象リングを描く（気象セル・トグルは塗りのみで警報に影響しない。[spec/20261227-weather-alert](../spec/20261227-weather-alert/spec.md)、[spec/20261227-weather-alert-display](../spec/20261227-weather-alert-display/spec.md)）。`goAround` / `initialClimb` / `towerHandoff` が真のときレーダーに `GA` / `DEP` / `TWR`。クライアントの `fetchAircraftLocation` は `FetchResult`（`ok` / `error`）を返し、HTTP 失敗・例外・`LOCATION_FETCH_TIMEOUT_MS`（5 秒）超過の Abort では機リストを空配列にしない（最後に適用した機とピン留めラベルを残す）。失敗中は Controller / Operator のレーダー左下に琥珀色の「POSITION DATA LOST · SHOWING LAST RECEIVED」状態表示を出し、キャンバスをやや薄くして最終受信のままであることを示す（公式 CST シンボルではない。次の成功ポーリングで消える。ハングしたバックエンドでもタイムアウト後に飛行中ガードを解放して表示する）。位置ポーリングは飛行中ガードと通し番号で遅い応答を捨てる。`flightPlanRoute`（残フィックス）があるときレーダーの緑折れ線は**機体の現在位置から**残りの先頭フィックスへ引き、残 1 個でも描き、残 0 / 欠如では消す）
- `POST /api/aircraft/create-haneda-samples` - Haneda Samples（約28機）作成
- `POST /api/aircraft/spawn-with-flightplan` - フライトプラン付き航空機スポーン
- `POST /api/scenario/load` - シナリオ一括ロード（空域クリア＋複数機スポーン）。応答に任意で `aircraftCount` / `spawnedCount` / `scheduledCount`。**シミュレーション開始は行わない**（`POST /api/simulation/start` は別操作）
- `GET /api/scenario/scheduled` - 段階スポーン保留キュー（`simTimeSeconds` / `scheduledCount` / `scheduled[]`。Operator `ScheduledSpawnsPanel`）
- `GET /api/scenario/weather` - シナリオ気象（`cellCount` / `cells[]`。任意 `driftSpeedKt` / `driftHeadingDeg` は生成型に含まれる。読込時のみ任意 `windProfile`。RadarCanvas はセルを地図に描き、ドリフト中（有限 `driftSpeedKt` > 0 かつ有限 `driftHeadingDeg`）は 5 分予報の破線円・矢印・`HHH/SS` タグを強度色で重ねる（静止セルは従来どおり）。非空の `windProfile` はレーダー表示の気象セル設定直下に読取専用表示。マウント時＋`LOCATION_UPDATE_INTERVAL` でポーリング。失敗時は前回セル／プロファイル保持。[spec/20261227-weather-cell-drift-api](../spec/20261227-weather-cell-drift-api/spec.md)、[spec/20261227-weather-drift-radar-vector](../spec/20261227-weather-drift-radar-vector/spec.md)）
- `PUT /api/scenario/weather` - セッション中の気象セル置換（ボディ `{ cells }`。成功時は GET 同形。風プロファイル非変更。Operator `WeatherCellsPanel` が `updateWeather` で利用。ドリフト入力あり。RadarCanvas はポーリングで追従）
- `GET /api/scenario/wind-profile` / `PUT /api/scenario/wind-profile` - セッション中の高度別風プロファイル（ボディ／応答 `{ levels }`。空でクリア。Operator `WindProfilePanel` が ADD/EDIT/REMOVE 後に APPLY。読取専用 WIND PROFILE 表示は既存 weather ポールのまま。[spec/20261228-live-wind-profile](../spec/20261228-live-wind-profile/spec.md)）
- `GET /api/scenario/auto-spawn` / `POST .../start` / `POST .../stop` - 定期自動スポーン状態・開始（設定置換）・停止（Operator `AutoSpawnPanel`。任意 `templateWeights` 1..10 を UI から送受信）
- `POST /api/aircraft/control/{callsign}` - パイロット操縦目標の送信（`instructedVector` 更新。管制クリアランスメモとは別）
- `POST /api/aircraft/{callsign}/atc-clearance` - **管制クリアランスメモ**の記録（Body は control と同型。`atcClearance` として保持）
- `GET /api/aircraft/{callsign}/flightplan` - フライトプラン取得
- `POST /api/aircraft/{callsign}/flightplan` - フライトプラン割り当て
- `POST /api/aircraft/{callsign}/altitude-constraint` - 残ウェイポイントへの通過高度制限の設定・更新・解除（`NONE`。Operator `AltitudeConstraintControl`）
- `POST /api/aircraft/{callsign}/direct-to` - 直行指示
- `POST /api/aircraft/{callsign}/hold` - ホールディング指示（任意: `inboundCourseDeg` / `legMinutes`|`legNm` / `turnDirection` LEFT|RIGHT / `efcTime` HHMM / `eatTime` HHMM / `asPublished`。省略時は右旋回・4.0 NM・Fix名ハッシュ入方向・`efcTime`/`eatTime`/`asPublished` キー省略。`asPublished: true` のとき省略した入方向・旋回・レグのみ STAR 公示ホールディングから埋める）。Backend は到着針路の AIM 進入セクター（DIRECT／TEARDROP／PARALLEL）でフィックスへ合流し、標準率レーストラックで周回する。風ありでは直線レグに WCA + cross-track 収束（[spec/20261123-hold-handoff-wind](../spec/20261123-hold-handoff-wind/spec.md)）。位置 API の `holding.pattern` / `holding.entryProcedure` / 任意 `holding.efcTime` / `holding.eatTime` で指示形状（無風式）と EFC/EAT を配信する。Operator `SelectFixMode` の HOLD フォームから任意 AS PUBLISHED / EFC / EAT を入力でき、レーダーは `HLD ... EFC HHMM EAT HHMM` を表示する（[spec/20261220-hold-efc-ui](../spec/20261220-hold-efc-ui/spec.md)、[spec/20261220-hold-eat-ui](../spec/20261220-hold-eat-ui/spec.md)、[spec/20261227-hold-as-published-ui](../spec/20261227-hold-as-published-ui/spec.md)）。時間レグのアウトバウンド風補正は Backend のみ（[spec/20261227-hold-leg-timing-wind](../spec/20261227-hold-leg-timing-wind/spec.md)）
- `POST /api/aircraft/{callsign}/final-approach` - 最終進入（`JOIN FINAL`）
- `POST /api/aircraft/{callsign}/go-around` - 進入復行
- `GET /api/procedures?airport=RJTT|RJAA` / `GET /api/procedures/{id}` - RJTT / RJAA SID/STAR カタログ（スライス 1＋3）
- `POST /api/aircraft/{callsign}/assign-procedure` - SID/STAR を飛行計画へ割当（レーダー折れ線表示）
- `POST /api/aircraft/{callsign}/depart` - 出発初期上昇（物理進入端へ移動・標高+35 ft・滑走路真方位。任意 `initialHeadingDeg`。SID なし）
- `POST /api/aircraft/{callsign}/tower-handoff` - タワー移管（予測はライブと同じ風対応運動。受理 ⇔ 末端 0.5 NM 到達）
- `POST /api/aircraft/{callsign}/resume-navigation` - ナビゲーション再開
- `POST /api/simulation/start` - シミュレーション開始
- `POST /api/simulation/pause` - シミュレーション一時停止
- `GET /api/simulation/speed` / `PUT /api/simulation/speed` - 時間倍率（プリセット `0.25` / `0.5` / `1` / `2` / `4` / `10` のみ）と実時間ティック間隔
- `GET /api/session/summary` - セッション記録の要約（シナリオ名・開始時刻・件数・上限）
- `GET /api/session/tracks.csv` - 航跡サンプル（CSV）
- `GET /api/session/events.jsonl` - 操作・警報イベント（JSONL。`WEATHER_ALERT_CHANGE` は Operator WEATHER ALERTS、成功した気象系 `OPERATOR_INPUT` は WEATHER CHANGES で一覧）
- `GET /api/session/report` - セッション集計（操作・STCA/MSAW/気象の件数と継続秒）と整数採点（`scoring`・等級 A–F・減点内訳）。加算 `weather` は Operator REPORT の WEATHER ALERTS KPI / WEATHER AIRCRAFT で表示（欠如時は非表示。採点非連動）
- `GET /api/ats/route/all` - ATS 経路・Fix・日本海岸線（`japanOutline`: `[[lat, lon], ...][]`。Natural Earth 1:10m land 由来・public domain。再生成は Backend README / `Backend/scripts/generate_japan_outline.py`。形は不変。Flight Plan Setup チャートは経路・フィックスの下に海岸線を描く）取得
- `GET /api/ats/route/suggest?origin=&destination=` - A\* による空港間経路提案

**バックエンドのみでの検証**: `./gradlew bootRun` 後に Swagger（`http://localhost:8080/docs.html`）とサンプル JSON（`Backend/docs/test-data/`）で上記のうちフライトプラン関連を手動確認できる。統合テストは `FlightPlanApiIntegrationTest`（Backend）。

## 開発ガイドライン

### デザインシステムの使用

1. **カラー**: `tailwind.config.ts` の atc パレットを使用
2. **アニメーション**: 最小限（fade-in のみ）。glow / scan は使用しない

### スタイリング規則

1. **一貫性**: 全コンポーネントで統一されたクラス命名とスタイリング
2. **レスポンシブ**: モバイルファーストアプローチ
3. **パフォーマンス**: 必要最小限のCSSクラスの使用
4. **アクセシビリティ**: 適切なコントラスト比とキーボードナビゲーション

## デプロイメント

### ビルド

```bash
npm run build
```

### 本番環境での実行

```bash
npm start
```

## トラブルシューティング

### よくある問題と解決方法

1. **Tailwindクラスが適用されない**

   - `tailwind.config.ts`の設定を確認
   - CSSのビルドとキャッシュクリア

2. **アニメーションが動作しない**
   - ブラウザの設定で動画を有効にする
   - CSSアニメーションの対応確認

## 実装計画・改善項目

実装計画（フェーズ・技術的負債）の一覧は [spec/spec.md](../spec/spec.md) を参照してください。

## 貢献ガイドライン

1. デザインシステムの一貫性を保つ
2. 新しいコンポーネントは既存のテーマに従う
3. アニメーションは控えめで意味のあるものにする
4. テストとドキュメントの更新

## 開発コマンド

### 開発サーバー

```bash
npm run dev          # 開発サーバー起動 (http://localhost:3333)
npm run dev:clean    # キャッシュクリアして起動 (.next/ 削除)
```

### ビルド

```bash
npm run build        # プロダクションビルド
npm start           # ビルド後の本番実行
```

### 静的チェック

```bash
npm run lint         # ESLint type-aware (app, components, utility, context, types, data, test-utils; --max-warnings 0)
npm run format       # Prettier で自動フォーマット
npm run format:check # Prettier チェック (CI用)
npm run typecheck    # TypeScript 型チェック (tsc --noEmit)
npm run knip         # 未使用のファイル・export・依存の検出（CI 用）
npm run api:generate # Backend/openapi.json から types/api.generated.ts を生成（scenario / ATIS / procedures / location / holding / MSAW / flightPlan のクライアント型もここから導く）
npm run api:check    # 生成物が最新か（CI 用。差があれば api:generate）
npm run tailwind:check # Tailwind content カバレッジチェック
```

### テスト

```bash
npm test            # Jest テスト実行
npm run test:watch  # Jest watch モード
npm run test:mutation:changed -- --base origin/main  # 変更行の変異テスト（Stryker、既定 --scope all）
npm run test:mutation:changed -- --base origin/main --scope utility --incremental
```

`test:mutation:changed` は `git diff` で変わった `components|utility|context|app` の非テスト行だけを変異する。`--scope utility|other|all` で対象を選べる（既定 `all`）。CI の required ジョブは 3 shard の `--scope utility` を集約する（Survived / NoCoverage で失敗）。shard は変更行レンジを分割し、境界をまたぐ変異は開始行の shard が変異全体を含むまで終端を伸ばす。`--scope other` は StringLiteral 除外・報告のみ（exit 0）。Stryker がレポートを書けない場合も、`utility/**` がスコープに含まれるときだけ exit 1。`--incremental` で前回結果を再利用する（CI は gitignore 済みの reports 配下 incremental JSON を Actions cache する）。concurrency はランナーの CPU 数、Jest は worker 内 `maxWorkers: 1`。Jest は `.stryker-tmp` を `modulePathIgnorePatterns` で除外する。等価変異は `// Stryker disable next-line <Mutator>: <理由>` で除外できる（理由必須）。

整数の表示整形に `toFixed(0)` / `toFixed()` は使わない（ESLint）。高度などは `formatDisplayWholeNumber`（`Math.round`）を使う。STCA の TCPA 秒表示は `formatTcpaSecondsLabel`（`formatIntegerMatchingToFixed0`）を使う。有限値は `|v|≥1e21` なら `String(v)`、それ以外は `Math.round(|v|)` を文字列化し（`r≥2^53` は `BigInt`）、`v<0` なら `-` を付ける。ピンしたケース（半端・`.5` 直下・`≥2^52`・`±1e21` 等）と多数値サンプルで旧 `toFixed(0)` と一致することをテストで固定する（全 IEEE 値の網羅主張ではない）。`Math.floor(|v|+0.5)` や BigInt なしの `String(Math.round(|v|))` に戻すとピンが落ちる。未編集 blur で何も確定しないことのテストには `test-utils/commit.ts`（`blurUntouched` / `expectNothingCommitted`）を使う。

### PR 作成前のチェック

すべてのチェックが pass することを確認してください：

```bash
npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm run tailwind:check && npm test && npm run build
npm run test:mutation:changed -- --base origin/main
cd .. && node .cursor/skills/verify-horus/verify.mjs run   # 画面や API を変えたとき（Backend + Frontend を起動して確認）
```

PR 本文の必須見出し（`反証テスト` / `確定経路` / `変異テスト（変更行）` / `既存テストの変更` / `触れないファイル`）は `.github/scripts/check_pr_body.py`（CI: `pr-body.yml`）が検査する。エージェント向けの短い指針は [AGENTS.md](../AGENTS.md)。

## Tailwind Content カバレッジ

`tailwind.config.ts` の `content` 配列は以下のディレクトリをカバーしています：

- `app/`
- `components/`
- `context/`
- `utility/`
- `pages/`

これらのディレクトリ外に Tailwind クラスを使用するファイルを追加する場合は、`content` 配列を更新してください。`npm run tailwind:check` でカバレッジを確認できます。

## ライセンス

このプロジェクトは [MIT License](../LICENSE) の下で公開されています。研究・実験向けの改変歓迎の詳細は [ルート README のライセンス](../README.md#ライセンス) を参照してください。
