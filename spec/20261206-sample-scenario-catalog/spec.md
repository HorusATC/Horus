# トップ画面から同梱サンプルを 1 クリックで開始する（サンプルカタログ）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261123-star-quickstart-scenario/spec.md](../20261123-star-quickstart-scenario/spec.md)、[spec/20260315-start-with-this-button/spec.md](../20260315-start-with-this-button/spec.md)、[spec/20260308-json-export-import/spec.md](../20260308-json-export-import/spec.md)、[spec/20261206-numeric-text-input/spec.md](../20261206-numeric-text-input/spec.md)
- **リポジトリ配置**: `spec/20261206-sample-scenario-catalog/spec.md`
- **前提 main**: `a26b47a`（#167 マージ後）。行番号はこの commit のもの。
- **スロット**: 1（Frontend のみ）。並行するスロット 2 は [spec/20261206-session-recording/spec.md](../20261206-session-recording/spec.md)（Backend のみ）。触るファイルは重ならない（「影響範囲」）。
- **API**: 変えない。Backend、BFF（`Frontend/app/api/**`）、サンプル JSON の中身は変えない。

## 概要

研究者が最初のシナリオに着くまでの手順は、すでに短い（前提 Java 21 / Node 18 のうえで、clone → `./scripts/dev-up.sh` → URL を開く → 「START WITH SAMPLE」の 4 操作）。しかし**2 本目以降のシナリオ**には、リポジトリ内のファイルの場所を知っている必要がある。同梱の 5 本のうち、トップから 1 クリックで開始できるのは 2 本（到着 STAR、VAMOS 出発）だけで、残る 3 本（経路なし到着 5 機、Tokyo Approach 3 機、羽田 28 機）は「LOAD SCENARIO JSON FILE」でファイルを選ぶ必要がある。

トップ画面のボタンを、型つきのサンプルカタログ（`SAMPLE_SCENARIOS`）から描画する。同梱の開始可能なサンプル 5 本すべてを 1 クリックで開始でき、どの JSON をカタログに載せるかをテストで固定する。既存 2 ボタンの文言は変えない（README と `scripts/verify-quickstart.sh` がその文言に依存している）。1 PR。

あわせて、#167 で入った `spec/20261206-numeric-text-input/spec.md` の rg の glob の崩れ（`'!**/_.test._'` → `'!**/*.test.*'`）を 1 行直す。

## 背景・課題

### 現状（main `a26b47a`、コードと実測で確認）

**初期セットアップから最初のシナリオまで**（README `:3–18`、`scripts/dev-up.sh`）。新しい clone で `./scripts/dev-up.sh` を実行して実測した（box、Temurin 21.0.13.1、Node 24、空の Gradle / npm キャッシュ）。Gradle 8.14.8 の取得、`npm ci`、`bootRun`、`next dev` を経て、**開始から約 80 秒で「Horus is ready.」**。続けて `scripts/verify-quickstart.sh --all` は 5 検査すべて合格した。

| # | 操作 | 引っかかり |
|---|---|---|
| 0 | Java 21 と Node 18+ を入れる | Java 22/24 は不可。`dev-up.sh` が JAVA_HOME・SDKMAN・`/usr/lib/jvm`・`~/jdk21` を自動検出し、無ければ導入手順を出す |
| 1 | `git clone` / `cd Horus` | なし |
| 2 | `./scripts/dev-up.sh` | Windows はネイティブ不可（WSL か Docker）。初回は依存の取得を待つ |
| 3 | `http://localhost:3333` を開く | スクリプトは URL を表示するだけ（自動では開かない） |
| 4 | 「START WITH SAMPLE」 | なし。Controller へ遷移する |
| 5 | **別のサンプルを試す** | トップには 2 本しか出ない。残る 3 本は README・spec を読んでパスを知り、ファイル選択ダイアログで `Frontend/data/` や `Frontend/public/samples/` を辿る必要がある（4〜5 操作 + 予備知識） |

同梱 JSON（`Frontend/data/*.json`、`Frontend/public/samples/*.json`）。Backend `POST /api/scenario/load` に直接投げて確認した（Backend main `a26b47a`）:

| ファイル | 機数 | トップから | load の実測 |
|---|---|---|---|
| `data/quickstart-arrival-sample.json` | 5 | ✅ START WITH SAMPLE | `verify-quickstart.sh` check 3 合格 |
| `data/quickstart-departure-sample.json` | 1 | ✅ START VAMOS DEPARTURE SAMPLE | 同 check 5 合格 |
| `data/quickstart-arrival-open-vector.json` | 5 | ❌ ファイル選択のみ | `success: true, aircraftCount: 5` |
| `public/samples/tokyo-approach-scenario.json` | 3 | ❌ ファイル選択のみ | `success: true, aircraftCount: 3` |
| `data/haneda-template.json` | 28 | ❌（フライトプラン設定の雛形として `utility/api/scenario.ts:2` が import） | `success: true, aircraftCount: 28`。開始 8 秒で STCA の `separationViolationCount: 3`、`totalConflicts: 18` |
| `public/samples/quickstart-arrival-open-vector.json` | 5 | ❌ | `data/` 版と**バイト一致**（ダウンロード用の写し） |

`app/page.tsx`（217 行）は、2 本のサンプルを個別に import し（`:10–11`）、`as ScenarioJson` で型を付け（`:45`, `:49`）、ボタンを 2 つ手書きしている（`:97–124`）。ファイル読み込み（`:52–80`）は、`startScenario`（`:19–42`）と同じ「load → start → `/controller` へ遷移」を、もう一度書いている。トップ画面のテストは無い（`app/` のテストは controller と operator のレイアウトだけ）。

### 課題（Problem Statement）

- 同梱済みで load も通るサンプル 3 本に、トップから届かない。とくに羽田 28 機は、STCA や混雑を研究する人にとっていちばん価値のある既存データなのに、入口が無い。
- どの JSON がトップに出るかが、手書きのボタンに埋まっている。サンプルを足しても、出し忘れを検出できない。
- `as ScenarioJson` のキャストで、同梱 JSON の形が型検査を通らずに入っている。
- 開始の手順（load → start → 遷移）が 2 か所にある。

### なぜ今か（Motivation）

PdM 方針の優先 1（初期セットアップから最初のシナリオまでの手順を少なくする）で、残る摩擦は「2 本目」である。#167 で Frontend の入力整理が終わり、Frontend スロットが空いた。Backend スロット（セッション記録）とファイルが重ならない。

---

## 方針

### 決定方針（Decision）

1. **カタログを型で定義する**（`Frontend/utility/scenario/sampleScenarios.ts`）。
   - `SAMPLE_SCENARIO_IDS = ["arrival-star", "departure-vamos", "arrival-open-vector", "tokyo-approach", "haneda-28"] as const`、`type SampleScenarioId = (typeof SAMPLE_SCENARIO_IDS)[number]`。
   - `SAMPLE_SCENARIOS: Readonly<Record<SampleScenarioId, SampleScenario>>`。`Record` なので、id を足してエントリを書き忘れると型エラーになる。
   - `SampleScenario = { id; label; summary; sourcePath: BundledScenarioPath; scenario: ScenarioJson }`。`BundledScenarioPath` は `` `data/${string}.json` | `public/samples/${string}.json` ``。
   - 画面の並びは `SAMPLE_SCENARIO_IDS` の順。表示する機数は `scenario.aircraft.length` から作る（手書きしない）。
2. **文言**。
   - 既存の 2 本は**一字一句そのまま**: `START WITH SAMPLE (サンプルで始める)`、`START VAMOS DEPARTURE SAMPLE (VAMOS出発サンプル)`。README 冒頭と `verify-quickstart.sh` check 2 がこの文言に依存しているため。
   - 新しい 3 本: `START OPEN-VECTOR ARRIVALS (経路なし到着・誘導練習)`、`START TOKYO APPROACH SAMPLE (東京アプローチ 3 機)`、`START HANEDA 28-AIRCRAFT SAMPLE (羽田 28 機・混雑)`。
   - 各ボタンの下に 1 行の `summary`（例: `5 aircraft · RJTT RNAV STAR · ATIS 34L`）。
   - 既定（`arrival-star`）だけを主ボタンの色にし、他は副ボタン。
3. **キャストをやめる**。
   - `parseScenarioJson` の検証部分を `scenarioFromUnknown(value: unknown): ScenarioJson` として切り出す。`parseScenarioJson` は `JSON.parse` してからそれを呼ぶだけにする。
   - カタログの各エントリは、import した JSON をこの関数に通して `ScenarioJson` にする。
   - 新規・変更する本番コード（`app/page.tsx`、`utility/scenario/**`）に `as ScenarioJson` は 0 件。`utility/api/scenario.ts:4` の `hanedaTemplate` も同じ関数に通す。
4. **開始手順を 1 つにする**。
   - `app/page.tsx` の「load → `/api/simulation/start` → `router.push("/controller")`」を `startScenario` だけに残す。ファイル読み込みは `parseScenarioJson` のあと `startScenario` を呼ぶ。
   - エラー文言の扱い（`Error` なら `message`）は、ファイル読み込み側の現状に揃える。
5. **どの JSON を載せるかをテストで固定する**。
   - `Frontend/data/*.json` と `Frontend/public/samples/*.json` の全ファイルは、次のどちらかでなければならない。(a) カタログのどれかの `sourcePath`。(b) 型つきの除外表 `BUNDLED_JSON_NOT_IN_CATALOG: Readonly<Record<BundledScenarioPath, "byte-identical-copy-of-data">>` にある。
   - 除外は `public/samples/quickstart-arrival-open-vector.json` の 1 件だけ。この理由の型は、テストで `data/` 版とのバイト一致を確かめる。
6. **README を直す**（Frontend/README.md）。「### 0. トップページ (Home)」節（`:188`）に、5 本の表（ボタン文言・機数・元ファイル・用途）を載せる。
7. **新しい説明コメントを足さない**。振る舞いは型（`Record<SampleScenarioId, …>`、`BundledScenarioPath`、除外理由の型）、名前、テストで表す。既存の `scenario.ts:76–77` の「将来的に…」のコメントは触らない（この PR の範囲外）。
8. **spec-38 の 1 行修正**: `spec/20261206-numeric-text-input/spec.md:128` の `--glob '!**/_.test._'` を `--glob '!**/*.test.*'` にする。この行のほかは触らない。

### 検討した他案（Alternatives Considered）

- **案 A: README に 3 本のパスを書くだけ**。採用しなかった理由: 操作数が減らない（ファイル選択ダイアログで辿る必要が残る）。出し忘れも検出できない。
- **案 B: `public/samples/` を実行時に列挙する（BFF に一覧 API）**。採用しなかった理由: `Frontend/app/api/**` を触り、実行時の失敗経路が増える。同梱は 5 本で、ビルド時の import で足りる。
- **案 C: 羽田 28 機はフライトプラン設定の雛形なので載せない**。採用しなかった理由: 実測で load が通り、STCA の混雑データとして価値が最も高い。雛形としての import（`scenario.ts:2`）はそのまま残す。
- **案 D: トップをシナリオ選択のドロップダウン 1 つにする**。採用しなかった理由: 既定サンプルの 1 クリックが 2 クリックに増え、`verify-quickstart.sh` の文言検査が崩れる。

### トレードオフ（Trade-offs）

- **メリット**: 同梱 5 本がすべて 1 クリックになる（追加 3 本は 4〜5 操作 + 予備知識 → 1 操作）。サンプルの出し忘れがテストで落ちる。キャストと重複した開始手順が消える。
- **デメリット / 受容する制約**:
  - トップのボタンが 2 つから 5 つに増え、縦に長くなる。既定は主ボタンの色で区別する。
  - Tokyo Approach と経路なし到着は `procedureId` も `atis` シードも持たない旧形式で、ATIS は既定の 16R のまま。そのまま載せ、`summary` に明記する（`ATIS default 16R`）。
  - 羽田 28 機は、開始直後から STCA が出る。`summary` に明記する。

---

## 完了条件（Success Criteria）

- [x] トップ画面に 5 つの開始ボタンが `SAMPLE_SCENARIO_IDS` の順で出る。各ボタンを押すと、そのサンプルの `ScenarioJson` で `loadScenarioAndStart` → `POST /api/simulation/start` → `router.push("/controller")` の順に呼ばれる（`app/homePage.test.tsx`、5 本の it.each）。
- [x] 既存 2 ボタンの文言が一字一句そのまま。`scripts/verify-quickstart.sh --all` が無変更で合格する（PdM がブラウザ確認と同時に実行）。
- [x] `Frontend/data/*.json` と `Frontend/public/samples/*.json` の全ファイルが、カタログか除外表のどちらかにある（`sampleScenarios.test.ts`）。除外の 1 件は `data/` 版とバイト一致する。
- [x] カタログの全エントリが `scenarioFromUnknown` を通り、表示する機数が JSON の `aircraft.length` と一致する（5, 1, 5, 3, 28）。
- [x] `rg 'as ScenarioJson' Frontend/app/page.tsx Frontend/utility/scenario Frontend/utility/api/scenario.ts` が 0 件。
- [x] `app/page.tsx` で、`/api/simulation/start` を呼ぶのは `startScenario` の 1 か所だけ（`rg -c '/api/simulation/start' Frontend/app/page.tsx` が 1）。
- [x] ファイル読み込みの成功と、2 種類の失敗（不正 JSON、load 失敗）がテストされている。失敗時は遷移しない。
- [x] 読み込み中は、5 ボタンとファイル入力がすべて `disabled`。
- [x] 差分で追加されるコメント行が 0（`git diff origin/main -- 'Frontend/**/*.ts' 'Frontend/**/*.tsx' | rg '^\+\s*(//|/\*|\*\s)'` が空）。
- [x] `Frontend/README.md` にサンプル 5 本の表がある。
- [x] `spec/20261206-numeric-text-input/spec.md` の glob が `'!**/*.test.*'` になり、その 1 行以外に差分が無い。
- [x] `cd Frontend && npm run typecheck && npm run lint && npm run format:check && npm run tailwind:check && npm test && npm run build` が合格。`npm run test:mutation:changed -- --base origin/main` で `utility/**` の Survived / NoCoverage が 0。
- [x] `git diff --stat origin/main -- Backend scripts README.md spec/spec.md AGENTS.md .cursor .github docs Frontend/data Frontend/public Frontend/app/api` が空。

### テスト件数

main `a26b47a` は **73 スイート / 582 テスト**。

| ファイル | 内容 | 本数 |
|---|---|---|
| `utility/scenario/sampleScenarios.test.ts`（新規） | 同梱 JSON の網羅、除外のバイト一致、id の一意と順序、既存 2 文言の固定、機数 5 件（it.each）、全エントリの `scenarioFromUnknown` 通過 | 10 |
| `utility/api/scenario.test.ts`（追加） | `scenarioFromUnknown` の受理・拒否（非オブジェクト root、aircraft 欠落、flightPlan / callsign / null 機体 / function 機体 / null initialPosition 等）。`parseScenarioJson` が同じ拒否文言を返す | 14 |
| `app/homePage.test.tsx`（新規） | 5 ボタンの開始（it.each 5）、順序・文言・主/副ボタン色 1、読み込み中の disabled 1、load 失敗で遷移しない 1、start 失敗で遷移しない 1、ファイル読み込み成功 1・不正 JSON 1 | 11 |
| **合計** | | **+35**（582 → 617、スイート 73 → 75） |

既存テストの期待値は変えない（「既存テストの変更: なし」）。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるテスト |
|---|---|---|
| 1 | カタログから `haneda-28` を外す | 型エラー（`Record` の欠落）。外した上で id も消すと、網羅テスト（`haneda-template.json` が未掲載） |
| 2 | 除外表に `data/haneda-template.json` を入れる | 型エラー（除外理由が `byte-identical-copy-of-data` しか許されない）。理由型を広げると、バイト一致テスト |
| 3 | 既定ボタンの文言を変える | 既存 2 文言の固定テスト、`homePage` の順序と文言 |
| 4 | ボタンが別のサンプルを load する（id の取り違え） | `homePage` の it.each（`loadScenarioAndStart` の引数） |
| 5 | 機数を手書きにする / 別の値にする | 機数の it.each |
| 6 | ファイル読み込みを旧来の重複実装に戻し、start 失敗を見ない | `homePage` の start 失敗テスト、`rg -c` が 2 |
| 7 | 読み込み中にボタンを有効のままにする | disabled テスト |
| 8 | `scenarioFromUnknown` の flightPlan 検査を外す | `scenario.test.ts` の拒否テスト |
| 9 | `public/samples` の写しが `data/` 版とずれる | バイト一致テスト |

## 影響範囲

- **新規**: `Frontend/utility/scenario/sampleScenarios.ts`、`Frontend/utility/scenario/sampleScenarios.test.ts`、`Frontend/app/homePage.test.tsx`、`spec/20261206-sample-scenario-catalog/spec.md`
- **変更**: `Frontend/app/page.tsx`、`Frontend/utility/api/scenario.ts`（`scenarioFromUnknown` の切り出しと `hanedaTemplate`）、`Frontend/utility/api/scenario.test.ts`（追加のみ）、`Frontend/README.md`、`spec/20261206-numeric-text-input/spec.md`（`:128` の 1 行）
- **README-TOUCH**: `Frontend/README.md`（`### 0. トップページ (Home)`、`:188`: 5 本の表）。ルート `README.md` はスロット 2 が触るので、この PR では触らない。ルート README の記述（START WITH SAMPLE と VAMOS）は変更後も正しい。
- **CHANGES**: CHANGES ファイルは無い。マージ後の GitHub の更新説明に「トップから同梱 5 シナリオを 1 クリックで開始」を 1 行書く。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Backend/**`
  - `scripts/**`
  - `README.md`（ルート）
  - `spec/spec.md`（スロット 2 が持つ。この spec の索引行は、両方のマージ後に PdM が足す）
  - `AGENTS.md`、`.cursor/**`、`.github/**`、`docs/**`
  - `Frontend/data/**`、`Frontend/public/**`（JSON の中身は変えない）
  - `Frontend/app/api/**`、`aip/**`

## 範囲外（Out of scope）

- サンプル JSON の中身の修正（旧形式 2 本に `procedureId` / `atis` シードを足すこと）。
- 新しいサンプルの作成、難易度の設定（ロードマップ 5-4）。
- Backend の一覧 API、BFF の追加。
- `dev-up.sh` のブラウザ自動起動、Windows ネイティブ対応。
- ファイル読み込みの厳密なバリデーション（ロードマップ 1-2 の Optional）。
- ルート README と `spec/spec.md` の更新。

## 実装計画

### Phase 1（1 PR）

1. `scenarioFromUnknown` を切り出し、`scenario.test.ts` に 4 本を足す。
2. `sampleScenarios.ts` と、そのテスト 10 本。
3. `app/page.tsx` をカタログ描画と `startScenario` 1 本に直し、`homePage.test.tsx` を足す。
4. `Frontend/README.md`、spec-38 の 1 行、Status を Done に。

## 検証

- [x] 上の Frontend の全コマンド
- [ ] 手動（PdM、ブラウザ）。`./scripts/dev-up.sh` で起動し、`http://localhost:3333`:
  1. ボタンが 5 つ、上から到着 STAR（主ボタンの色）、VAMOS、経路なし到着、Tokyo Approach、羽田 28 機の順で並ぶ。各 `summary` の機数が 5 / 1 / 5 / 3 / 28。
  2. 各ボタンを押す → Controller に遷移し、表示される機数が `summary` と同じ。羽田 28 機では数秒以内に STCA の表示が出る。トップへ戻って次を押す。
  3. 「LOAD SCENARIO JSON FILE」で `Frontend/data/quickstart-arrival-sample.json` を選ぶ → 開始できる。適当な非 JSON ファイル → 赤字のエラーが出て遷移しない。
  4. 別端末で `./scripts/verify-quickstart.sh --all` → 全合格。
  5. トップ画面のスクリーンショットを撮る。
## 未解決事項（Unresolved Questions）

- 旧形式 2 本（経路なし到着、Tokyo Approach）を STAR / ATIS シードつきに作り直すかは、別 spec で決める。
- `public/samples/` の写しを残すか（ダウンロード用）は、本 PR では変えない。

## 関連ドキュメント

- [20261123-star-quickstart-scenario](../20261123-star-quickstart-scenario/spec.md) — 既定サンプルと open-vector の由来
- [20260315-start-with-this-button](../20260315-start-with-this-button/spec.md)
- [Frontend README](../../Frontend/README.md)
