# API の契約を Backend の OpenAPI 1 つにし、Frontend の型をそこから生成する。素通しの BFF Route Handler は `rewrites` に置き換える（整理週 G7）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-20
- **関連**: 整理週計画の G7（`decision-log.md` 2026-12-13 04:09 JST「G7 (API contract types) is a candidate」）、[spec/20261213-verify-skill/spec.md](../20261213-verify-skill/spec.md)（#175、G5。`verify.mjs run` を動作確認に使う）、[spec/20261213-frontend-boundaries/spec.md](../20261213-frontend-boundaries/spec.md)（#173、G4）
- **リポジトリ配置**: `spec/20261220-api-contract-types/spec.md`
- **前提 main**: `origin/main` = `2f658f91b9000f78553bf648543bdc4cb070257d`（#175 マージ後）。行番号・件数はこの commit のもの。
- **試作**: 添付 `spec-48-prototype.patch`（`origin/main` に `git apply` で当たる。65 ファイル、+4,877 / −1,888 行）。
- **スロット**: Backend と Frontend の両方を触る（Backend は `UranosAPI.yml` の置き換え、springdoc の出力を固定するテスト、DTO の注釈 4 つ）。`.github/workflows/ci.yml` に 1 ステップと、frontend の変更検出に `Backend/openapi.json` を足す。
- **API**: Backend の URL・メソッド・JSON は変えない。**Frontend の `/api/*` の応答は、一部の異常な要求で変わる**（下の「要求ごとの差分」）。画面が送る要求（JSON の POST、`Accept: application/json` の GET）は変わらない。

## 概要

Frontend の `/api/*` には、Backend へ素通しする Route Handler が 31 本ある。それぞれが `proxyToBackend` を呼ぶだけで、入力の検証も応答の整形もしない。API の契約は、手書きの `Backend/UranosAPI.yml`（1,157 行）と、Frontend の手書きの型（`ConflictAlertDto` など）に分かれていて、ずれても機械は止めない。

この spec は次を行う。

1. Backend の springdoc が出す `/v3/api-docs` を `Backend/openapi.json` として保存し、`OpenApiSnapshotTest` が一致を確かめる。手書きの `UranosAPI.yml` は消す。
2. `openapi-typescript` で `Frontend/types/api.generated.ts` を生成する（`npm run api:generate`）。CI の frontend ジョブが `npm run api:check` で、生成物が最新かを確かめる。
3. 素通しの Route Handler 31 本を消し、`Frontend/utility/api/backendRewrites.mjs` の `rewrites` で Backend へ転送する。入力検証と応答整形がある `squawk` と、`simulation/[action]` の 2 本は残す。
4. `middleware.ts` が `/api/*` の `Origin` ヘッダを落とす。Route Handler は `Origin` を転送していなかったが、`rewrites` は転送し、Backend の CORS が `localhost:3333` / `localhost:4507` 以外の Origin を 403 にするため。

## 背景・課題

### 現状（`origin/main` `2f658f9`）

- `Frontend/app/api/**/route.ts` は 33 本。うち 31 本は素通し。残る 2 本は `aircraft/[callsign]/squawk`（8 進 4 桁の検証と、応答の整形）と `simulation/[action]`（`start` / `pause` 以外を 400）。
- Route Handler は、Backend へ渡すヘッダを自分で組み立てる。POST は `Content-Type: application/json` を付け、要求の `Origin` と `Accept` は（一部を除き）渡さない。Backend が落ちているときは、`fetch` の例外がそのまま 500（本文なし）になる。
- `ApiContractTest` は、Route Handler のソースから `proxyToBackend(...)` の呼び出しを正規表現で抜き出し、Spring のマッピングと照合する。Route Handler が無くなると、この照合は対象を失う。
- `Backend/UranosAPI.yml` は手書き。Backend には springdoc があり、`/v3/api-docs` と `/docs.html` を出す。
- 画面は `localhost:3333` 以外のポートでも動く（レビュー担当は 3337 / 3437 などを使う）。ブラウザは POST に `Origin` を付ける。

### 基準（`origin/main`、box で実測）

| 項目 | 値 |
|---|---|
| Jest | 79 suites / 636 tests |
| Backend テスト | 644（失敗 0、skip 1） |
| `node --test scripts/check-doc-facts.test.mjs` | 19 件 |
| `Frontend/app/api/**/route.ts` | 33 本 |

### 課題（Problem Statement）

- 素通しの Route Handler 31 本は、Backend のパスを写しただけの重複。Backend にパスを足すたびに 1 本書く。
- 契約が 2 か所（`UranosAPI.yml` と Frontend の型）にあり、片方だけ直しても落ちない。
- `ApiContractTest` の照合は、Route Handler の書き方（呼び出しが文字列リテラル）に依存する。

### なぜ今か（Motivation）

G1〜G6 で、重複・境界・検証の入口が整理された。残る大きな重複が、BFF の素通しと、契約の二重管理。`verify.mjs run`（G5）が入り、画面を通した動作確認を 1 コマンドでできるので、BFF を置き換えた影響を確かめられる。

---

## 方針

### 決定方針（Decision）

1. **契約は springdoc の出力 1 つ**。`Backend/openapi.json` を保存し、`OpenApiSnapshotTest` が `/v3/api-docs` と文字列で比べる。更新は `UPDATE_OPENAPI=1` でテストを実行する。キー順と整形は `springdoc.writer-with-order-by-keys` と `writer-with-default-pretty-printer` で固定する。
2. **record の primitive フィールドは required にする**。springdoc は record の primitive を required にしないが、JSON には必ず出る。`OpenApiRequiredFieldsConverter`（47 行）が、record の primitive コンポーネントを required に足す。`ConflictAlertDto` の `String` / enum フィールド 4 つには `@NotNull` を付ける（`callsignA`、`callsignB`、`alertLevel`、`horizontalMinimumKind`）。
3. **Frontend の型は生成物**。`Frontend/scripts/generate-api-types.mjs`（21 行）が `openapi-typescript` を呼び、Prettier で整形して `types/api.generated.ts` に書く。`--check` は書かずに比べる。`conflict.ts`、`simulation.ts`、`controlAircraft.ts` の DTO を生成型に置き換える。`ControlAircraftDto` は、`instructedIndicatedAirspeed` に `null` を許すため `Omit<…> & { instructedIndicatedAirspeed?: number | null }` にする。ほかの手書き DTO（`location.ts`、`atis.ts`、`flightPlan.ts` など）は、この PR では置き換えない（PdM 判断 4）。
4. **素通しの Route Handler は `rewrites`**。`backendRewrites.mjs` が、ブラウザのパスと Backend のパスの対応表（`/api/ats/*` → `/ats/*`、`/api/aircraft/location/all` → `/aircraft/location/all`、`/api/simulation/speed` → `/simulation/speed` など）を持つ。`conflict/filtered` は、`level` が無いときだけ `WHITE_CONFLICT` を足す（旧 Route Handler は空白だけの `level` も既定にした。差分あり）。転送先のホストとポートは `BACKEND_SERVER_IP` / `BACKEND_SERVER_PORT`（`backendBase.mjs`）。
5. **`rewrites` の転送先が `openapi.json` にあることを Jest で確かめる**。`backendRewrites.test.ts` が、各転送先のパスを `Backend/openapi.json` の `paths` と照合する。`ApiContractTest` の「Frontend BFF の呼び出し」の照合（と、その補助メソッド）は消す。Backend の統合テストの呼び出しの照合は残す。
6. **`Origin` を落とす `middleware.ts`**。`/api/:path*` に掛かり、要求ヘッダから `origin` を除いて次へ渡す。

### 要求ごとの差分（旧 = `origin/main` の Route Handler、新 = 試作）

209 要求（42 パス、各メソッド・本文・`Accept` の組合せ）を、dev と production（standalone）のそれぞれで、Backend あり・なしで送った。`Origin: http://localhost:3437` を付けた場合と付けない場合の両方。比べたのは、ステータス、本文（時刻は正規化）、ヘッダ（`vary`・`content-encoding`・`content-length` などの転送ヘッダは別枠）。

| 条件 | 全要求 | 同一 | 転送ヘッダだけ違う | 意味のある差分 |
|---|---|---|---|---|
| dev、Backend あり | 209 | 29 | 119 | **61** |
| production、Backend あり | 209 | 29 | 119 | **61** |
| dev、Backend なし | 209 | 29 | 1 | **179** |
| production、Backend なし | 209 | 29 | 1 | **179** |

`Origin` あり・なしで、新旧の差分の件数は同じ（middleware が `Origin` を落とすため）。`Origin` ありの新と、`Origin` なしの新は、209 件中 209 件が同じ（dev・Backend あり）。

**Backend あり（61 件）の内訳**

| 種類 | 件数 | 旧 | 新 | 画面への影響 |
|---|---|---|---|---|
| POST/PUT、本文なし、`Content-Type` なし | 10 | 400 `JSON_PARSE_ERROR` | 500 `UNEXPECTED_ERROR` | 画面は JSON を送るので無し |
| POST/PUT、`Content-Type: text/plain` | 8 | 200 / 400 / 404 / 409（Route Handler が `application/json` として転送） | 500 `UNEXPECTED_ERROR` | 同上 |
| POST 専用ルートへの GET | 12 | 405、本文なし | 405、Backend の `METHOD_NOT_ALLOWED` の JSON、`Allow: POST` | 画面は GET しない |
| POST/PUT ルートへの DELETE | 14 | 405、本文なし | 405、同上 | 同上 |
| 他のルートの未対応メソッド（`GET /api/atis/RJTT`、`POST /api/atis`、`POST /api/conflict/all`、`OPTIONS /api/conflict/all`） | 4 | 405 本文なし、OPTIONS は 204 | 405 JSON、OPTIONS は 200 | 同上 |
| `Accept: text/html` の GET | 10 | 200 / 404 の JSON（Route Handler が `Accept` を渡さない、または `application/json` に置き換える） | 406 の HTML（Backend のコンテンツネゴシエーション）、または `Content-Type` の違い | 画面の `fetch` は `Accept: application/json` か既定（`*/*`）。ブラウザで URL を直接開くと変わる |
| `GET /api/ats/route/suggest`（`origin` / `destination` なし） | 2 | 400 `{"error":"origin and destination are required"}` | 400 Backend の `MISSING_PARAMETER` | 画面はこの呼び方をしない（`utility/api/ats.ts` は両方を付ける） |
| `GET /api/conflict/filtered?level=%20` | 1 | 200 `[]`（旧 Route Handler が空白を `WHITE_CONFLICT` にした） | 400 `INVALID_PARAMETER` 相当 | 画面は空白の `level` を送らない |

**Backend なし（179 件）の内訳**

| 旧 | 新 | 件数 |
|---|---|---|
| 500、本文なし | 500、本文 `Internal Server Error` | 149 |
| 405、本文なし（未対応メソッド） | 500、本文 `Internal Server Error` | 29 |
| 204（`OPTIONS /api/conflict/all`） | 500、本文 `Internal Server Error` | 1 |

残る 30 件（29 + 1 の転送ヘッダのみ 1 を含む）は同一。ステータスは、500 のままの 149 件を除き、405 / 204 が 500 に変わる。画面は `fetch` の失敗として扱うので、本文の違いは表示に出ない（未確認。画面のエラー表示は `verify.mjs` の範囲外）。

### 検討した他案（Alternatives Considered）

| 案 | 採らない理由 |
|---|---|
| Route Handler を残し、型だけ生成する | 素通し 31 本の重複が残る。パスの追加ごとに 1 本要る |
| `rewrites` ではなく、1 本の catch-all Route Handler（`app/api/[...path]/route.ts`）で転送する | 旧 Route Handler の挙動（ヘッダの組み立て、Backend 断の 500 本文なし）を再現しやすいが、転送のコードが残り、`Origin` の扱いも自分で書く。差分を無くす価値は PdM 判断 1 |
| `UranosAPI.yml` を残し、生成元にする | 手書きなので、コードとずれても落ちない。springdoc の出力はコードから出る |
| `Origin` を落とさず、Backend の CORS に許可 origin を足す | 許可する origin をポートごとに増やすことになる。Backend の CORS 設定を変える |
| 生成型をすべての DTO に当てる | 手書き DTO には、画面用の説明コメントや派生型がある。差分が大きくなるので、次の PR（PdM 判断 4） |

### トレードオフ（Trade-offs）

- **メリット**: Route Handler 31 本（と `ApiContractTest` の Frontend 照合）が消える。契約は `openapi.json` 1 つで、Backend の変更が Frontend の型に届かなければ CI が落ちる。`rewrites` の転送先が `openapi.json` に無ければ Jest が落ちる。
- **デメリット**: 異常な要求の応答が変わる（上の表）。`rewrites` の転送先はビルド時に決まるので、production では起動時の環境変数では変えられない（旧 Route Handler は起動時に読んでいた）。README に明記した。
- **受容する制約**: `squawk` と `simulation/[action]` の 2 本は Route Handler のまま。Jest の `setupFiles` に 2 ファイルを足す（下の「Jest の環境」）。

### Jest の環境（試作で見つかった問題）

`squawk` のテストは `@jest-environment node` を使っていた。`backendProxy.ts` が変わると、変更行の変異テスト（Stryker）が `squawk` のテストを関連テストとして実行し、`node` 環境では Stryker がカバレッジを取れずに失敗する。前回までの試作は `@stryker-mutator/jest-runner/jest-env/node` を指定したが、knip が「未登録の依存」として落とした。ローカルの環境ファイルを docblock で指す案も、knip（未使用ファイル・未解決 import）か ESLint（`.cjs` の解析）で落ちた。Jest の `projects` で node 環境を割り当てる案は、Jest では通るが Stryker では効かなかった。

採用したのは、docblock を外して既定の jsdom で動かし、`setupFiles` で Node の `Request` / `Response` / `Headers` / `fetch`（`next/dist/compiled/@edge-runtime/primitives`）を jsdom に入れる方法。先に `nodeTextCodecs.ts` で `TextDecoder` / `TextEncoder` / `setImmediate` を補う（edge-runtime の読み込みに要る）。依存の追加は無い。`next` の内部パスに依存する点が弱点（PdM 判断 6）。

---

## 完了条件（Success Criteria）

- [x] `cd Frontend && npm run api:check && npm run typecheck && npm run lint && npm run format:check && npm run knip && npm run tailwind:check && npm test && npm run build` がすべて合格する（試作: すべて exit 0）。
- [x] `npm run test:mutation:changed -- --base origin/main` が合格する（試作: 変異体 0 件で合格）。
- [x] Jest は 636 → **641**（79 → 81 suites）。増えたのは `backendRewrites.test.ts` の 4 件と `middleware.test.ts` の 1 件。
- [x] Backend のテストは 644 のまま（`ApiContractTest` の Frontend 照合 1 件を消し、`OpenApiSnapshotTest` を 1 件足す）。`spotlessCheck` 合格。
- [x] `node scripts/check-doc-facts.mjs` が ok、`node --test scripts/check-doc-facts.test.mjs` が 19 件合格。
- [x] `HORUS_BACKEND_PORT=8280 HORUS_FRONTEND_PORT=3437 node .cursor/skills/verify-horus/verify.mjs run` が 22/22（試作: 22/22、60.0 秒、2026-12-20 00:45–00:46 JST）。middleware が無い `rewrites` だけの状態では 4/27 で失敗した（`verify-run-rewrites-only-FAIL.log`）。
- [x] 要求ごとの差分が、上の表の件数と内訳に収まる。差分を PR 本文に貼る。
- [x] `git ls-files Frontend/app/api | rg route.ts` が 2 本（`squawk`、`simulation/[action]`）。
- [x] README が同じ変更で更新されている（ルート、`Backend/README.md`、`Frontend/README.md`）。新しい例外・allow-list は 0。

### 変異テスト表（反証、R1）

| # | 振る舞い | 戻し方（試作で実際に行った） | 落ちるもの | 実測 |
|---|---|---|---|---|
| 1 | 生成型が `openapi.json` と一致する | `types/api.generated.ts` の先頭に 1 行足す | `npm run api:check` が `types/api.generated.ts is stale`、exit 1 | 落ちる |
| 2 | `rewrites` の転送先が `openapi.json` にある | `backendRewrites.mjs` の `/api/atis` を `/api/atis/x` にする | `backendRewrites.test.ts` の「forwards only to paths that exist in Backend/openapi.json」 | 落ちる |
| 3 | `openapi.json` が controller と一致する | `Backend/openapi.json` の `title` を変える | `OpenApiSnapshotTest` | 落ちる |
| 4 | `Origin` を転送しない | middleware を外して `verify.mjs run`（3437 番ポート） | `page.waitForURL` のタイムアウトで 4/27 | 落ちる |
| 5 | middleware が `origin` を除く | `middleware.ts` の `headers.delete("origin")` を消す | `middleware.test.ts` | 落ちる |

---

## 影響範囲

### 変更ファイル（65。spec を含めると 66）

| 区分 | 件数 | 内容 |
|---|---|---|
| 削除 | 32 | Route Handler 31 本、`Backend/UranosAPI.yml` |
| 追加 | 12 | `Backend/openapi.json`、`OpenApiRequiredFieldsConverter.java`、`OpenApiSnapshotTest.java`、`Frontend/middleware.ts`、`middleware.test.ts`、`scripts/generate-api-types.mjs`、`types/api.generated.ts`、`utility/api/backendBase.mjs`、`backendRewrites.mjs`、`backendRewrites.test.ts`、`test-utils/nodeTextCodecs.ts`、`test-utils/nodeWebGlobals.ts` |
| 変更 | 21 | `.github/workflows/ci.yml`、`Backend/README.md`、`ConflictAlertDto.java`、`ApiContractTest.java`、`Frontend/README.md`、`README.md`、`squawk/route.test.ts`、`jest.config.js`、`next.config.mjs`、`package.json`、`package-lock.json`、`backendProxy.ts`、`backendProxy.test.ts`、`conflict.ts`、`controlAircraft.ts`、`simulation.ts`、verify-horus の feature ファイル 5 本 |

### README-TOUCH

- `README.md`: 「BFF として Java バックエンドへプロキシ」を「`rewrites` で Java バックエンドへ転送」に。
- `Backend/README.md`: `UranosAPI.yml` への参照 2 か所を `openapi.json` に。
- `Frontend/README.md`: BFF の説明、ディレクトリ図、STCA / ATIS の BFF の説明、`api:generate` / `api:check`、PR 前のコマンド、middleware の説明。

### 触れないもの

- `squawk` と `simulation/[action]` の Route Handler 本体。
- `aip/**`、`spec/**`（この spec を除く）。

---

## 範囲外（Out of scope）

- 残る手書き DTO（`location.ts` の `AircraftLocationDto`、`atis.ts`、`flightPlan.ts`、`scenario.ts` など）の生成型への置き換え。
- 異常な要求の応答を旧 Route Handler に合わせること（PdM 判断 1）。
- Docker Compose での確認（box に docker が無い）。`rewrites` の転送先はビルド時に決まるので、`Frontend/Dockerfile` のビルド引数 `BACKEND_SERVER_IP` / `BACKEND_SERVER_PORT` が効くはずだが、未確認。
- Backend の CORS 設定の整理。

## 実装計画

1. Backend: `openapi.json` の生成と `OpenApiSnapshotTest`、`OpenApiRequiredFieldsConverter`、`ConflictAlertDto` の `@NotNull`、`UranosAPI.yml` の削除、`ApiContractTest` の Frontend 照合の削除。
2. Frontend: `openapi-typescript` の追加、`generate-api-types.mjs`、`api.generated.ts`、3 つのクライアントの型の置き換え。
3. Frontend: `backendRewrites.mjs` と `next.config.mjs`、Route Handler 31 本の削除、`backendRewrites.test.ts`。
4. Frontend: `middleware.ts` と `middleware.test.ts`、Jest の `setupFiles`。
5. CI: `api:check` のステップと、frontend の変更検出に `Backend/openapi.json`。
6. README 3 本、verify-horus の feature ファイル（消した Route Handler のパスを `backendRewrites.mjs` に置き換える）。
7. 最終 head で、ゲート、`verify.mjs run`、要求ごとの差分を取り、PR 本文に貼る。

## 検証

| コマンド | 試作の結果（2026-12-20 JST） |
|---|---|
| `npm run api:check` / `typecheck` / `lint` / `format:check` / `knip` / `tailwind:check` | すべて exit 0 |
| `npm test`（Frontend） | 81 suites / 641 tests |
| `npm run build` | exit 0（`ƒ Middleware 26.5 kB`） |
| `npm run test:mutation:changed -- --base origin/main` | 合格（変異体 0 件） |
| `Backend ./gradlew test spotlessCheck` | 644 tests、失敗 0、skip 1。spotless 合格 |
| `verify.mjs run`（8280 / 3437） | 22/22、60.0 秒 |
| 要求ごとの差分 | 上の表 |

ポートは 8280 / 8281 / 3437 だけを使った。

## 未解決事項（Unresolved Questions）

- （PdM 決定で D1–D7 はすべて推奨案を採用済み。）
- `next/dist/compiled/@edge-runtime/primitives` は `next` の内部パス。`next` の更新で場所が変わる可能性がある（D6=a の既知の弱点。例外・allow-list は足さない）。

## PdM 判断（提案。各案と推奨）

| # | 判断 | 案 | 推奨と理由 |
|---|---|---|---|
| 1 | 異常な要求の応答の差分を受け入れるか | (a) 受け入れる（試作。差分は PR 本文に列挙）。(b) catch-all Route Handler で旧の挙動を再現する。(c) middleware で `Content-Type` と `Accept` を旧と同じに揃える | **(a)**。差分は、画面が送らない要求（本文なしの POST、`text/plain`、未対応メソッド、`Accept: text/html`、空白の `level`）と、Backend 断のときの本文だけ。画面の要求は同一。(b) は素通しのコードが残る。(c) は middleware が要求を書き換える範囲が広がる |
| 2 | `Origin` を落とす middleware | (a) middleware で落とす（試作）。(b) Backend の CORS 許可に origin を足す。(c) 何もしない（3333 以外のポートで POST が 403） | **(a)**。旧 Route Handler と同じ「`Origin` を渡さない」を、1 か所で再現する。(c) は verify が 3437 で落ちた |
| 3 | `UranosAPI.yml` の扱い | (a) 消して `openapi.json` に置き換える（試作）。(b) 両方残す | **(a)**。手書きの契約は、コードとずれても落ちない。(b) は二重管理が残る |
| 4 | 生成型を当てる範囲 | (a) `conflict.ts`、`simulation.ts`、`controlAircraft.ts` の 3 つ（試作）。(b) すべての手書き DTO | **(a) を今、(b) を次の PR**。残りは画面用の説明や派生型を含む |
| 5 | CI の `api:check` | (a) frontend ジョブに足し、変更検出に `Backend/openapi.json` を入れる（試作）。(b) 入れない | **(a)**。Backend だけを変えた PR でも、生成物の古さを検出する |
| 6 | Jest の node 環境の置き換え | (a) docblock を外し、`setupFiles` で Node の `Request` などを入れる（試作。`next` の内部パスに依存）。(b) `@stryker-mutator/jest-runner/jest-env/node` を docblock で指定し、knip の設定で除外する。(c) `squawk` のテストを jsdom で動く形に書き換える | **(a)**。(b) は例外・allow-list を足すことになり、ハウスルールに反する。(c) は `Request` を使う以上、環境の問題が残る |
| 7 | `conflict/filtered` の `level` の既定 | (a) `level` が無いときだけ `WHITE_CONFLICT`（試作）。(b) 空白だけのときも既定にする（旧と同じ。middleware か Route Handler が要る） | **(a)**。画面は空白の `level` を送らない |

## 関連ドキュメント

- [20261213-verify-skill](../20261213-verify-skill/spec.md)
- [20261213-frontend-boundaries](../20261213-frontend-boundaries/spec.md)
- [Frontend README](../../Frontend/README.md)
- [Backend README](../../Backend/README.md)

## PdM 決定（2026-12-20 00:55 JST）
すべて推奨案を採用する。
- D1=a: 異常な要求（画面が送らない本文なし・text/plain・未対応メソッド・Accept: text/html・パラメータ不足・level=%20）と Backend 停止時本文の応答差を受け入れる。catch-all Route Handler や middleware でのヘッダ補完はしない。
- D2=a: `Frontend/middleware.ts` で `/api/*` の `Origin` を落とす。
- D3=a: `Backend/UranosAPI.yml` を削除し、`Backend/openapi.json` に一本化する（`OpenApiSnapshotTest` でドリフトを止める）。
- D4=a: この PR では `conflict.ts`・`simulation.ts`・`controlAircraft.ts` の 3 ファイルに生成型を適用し、残りの手書き DTO は後続 PR とする。
- D5=a: CI の frontend ジョブに `api:check` を追加し、変更検出に `Backend/openapi.json` を含める。
- D6=a: Jest は `setupFiles` 方式にする（knip/lint の例外・許可リストは追加しない）。
- D7=a: `conflict/filtered` の `level` は未指定のときだけ `WHITE_CONFLICT` を既定にする。
追加確認: `middleware.test.ts` の反証（`headers.delete("origin")` を外して落ちること）と、Backend 停止時の本文変化で画面がクラッシュしないこと。
