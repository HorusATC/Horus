# 空港を型にする: AirportIcao / AirportIata / Airport と空港カタログ、基準点（ARP）の AIP 照合（整理週 G6）

## メタデータ

- **Status**: Draft
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-13
- **関連**: 整理週計画 `/workspace/horus-ops/cleanup-week-plan.md`、[spec/20261213-backend-dedupe/spec.md](../20261213-backend-dedupe/spec.md)（#172、G3。PR #172 のレビュー所見 A「airports.json の ARP が多数誤り」が出発点）、[spec/20261213-backend-dead-code/spec.md](../20261213-backend-dead-code/spec.md)（#171）、[spec/20261206-code-rule-checks/spec.md](../20261206-code-rule-checks/spec.md)（`ArchitectureRulesTest`）、[spec/20261122-runway-catalog/spec.md](../20261122-runway-catalog/spec.md)（`runways.json`）
- **リポジトリ配置**: `spec/20261213-airport-type/spec.md`
- **前提 main**: `0bedcaaa4c3ef52224cde5c532f78f75038e3e35`（#172 マージ後）。行番号・件数はこの commit のもの。計測はこの commit の clone（`/workspace/horus-spec46/repo`）で行った。ベースライン: `./gradlew spotlessCheck cleanTest test` が **611 テスト、skipped 1、結果 XML 113 ファイル**、失敗 0。
- **スロット**: Backend。触るのは `Backend/**`、`spec/spec.md`、この spec のフォルダ。並行する Frontend の PR が `Frontend/**` を持つので、**`Frontend/**` は 1 行も触らない**。Frontend の TypeScript API 型も触らない（API の JSON を変えないことで保つ。「API」の節）。
- **API**: JSON のキー・型・順序・文言は変えない。変わってよいのは、**補正した ARP の `latitude` / `longitude`** と、それを入力にする **`GET /ats/route/suggest` の経路**だけ（「API」の節に全項目を列挙）。シミュレーションの挙動は変えない。

## 概要

空港の ICAO コードは、Backend の 21 ファイルで 75 か所が素の `String` として流れていて、大文字化・trim が 14 か所に散らばる。空港のデータは `airports.json`（`AtsRouteFixPositionRepository` が読む）と `runways.json`（`RunwayCatalog` が読む）に分かれていて、両者を結ぶ型も「存在しない空港」を検査する場所もない。エージェントは、どの文字列が ICAO で、どこで正規化され、どこで検査されるかをコードから判断できず、同じ防御を各所に足していく。

さらに、`airports.json` の ARP（Aerodrome Reference Point、空港基準点）は 107 件中 70 件が AIP Japan（AD 2.2）とずれている。うち 19 件は 10 km 以上（RJAM は 1015 km、RJDM は 784 km、RJEO は 334 km、RJOE は 318 km）。1 つの値の間違い（#172 の RJAF）は直しても、他は型にも CI にも見えない。

この spec は次を行う。

1. `AirportIcao`（英大文字ちょうど 4 字、空港の同一性）と `AirportIata`（英大文字ちょうど 3 字、`Optional` で持つ）を値型にする。
2. `Airport` record（icao、optional iata、name、ARP、runways）と、起動時に 2 つの JSON を結合する `AirportCatalog`（`runways.json` に未知の ICAO があれば起動失敗）を作る。
3. Backend main の素の `String` の空港コードを型に置き換え、大文字化・trim を `AirportIcao.parse` 1 か所にする。
4. ARP を AIP Japan で照合し、`airports.json` を直し、**AIP の値を独立に書いた oracle**で全件を固定する。
5. 照合できなかった 3 件の扱い（削除を推奨）を PdM が決める。

## 背景・課題

### 現状（main `0bedcaa`、コードで確認）

**ICAO 文字列の数**（宣言のうち ICAO / 空港を表す `String`。コメントと IATA・名称は除く）

| 区分 | 件数 | ファイル |
|---|---|---|
| 型にする対象（HTTP の外側） | **75 か所 / 21 ファイル** | `application/AtisService`（17）、`infrastructure/fix/AtsRouteFixPositionRepository`（7）、`domain/.../CommercialAircraft`（8）、`application/RouteSuggestionService`（4）、`domain/.../AircraftFactory`（4）、`infrastructure/fix/RunwayCatalog`（4）、`domain/.../FlightPlan`（4）、`domain/.../AtisTextComposer`（3）、`interfaces/api/ScenarioController`（3）、`interfaces/api/AtsRouteService`（3）、ほか 11 ファイルに 1〜2 か所ずつ |
| HTTP の JSON そのもの（wire）の DTO | 14 か所 / 9 ファイル | `interfaces/dto/{DepartRequestDto, GoAroundRequestDto, TowerHandoffRequestDto, FinalApproachRequestDto, ScenarioDepartDto, ScenarioAtisSeedDto, FlightPlanDto, CreateAircraftDto, AircraftLocationDto}` |

（「約 50 か所」は目安で、実測は上の 75 か所。`CommercialAircraft` の `originIata` などの IATA は別に数える。）

**正規化（大文字化・trim・大文字小文字無視の比較）の場所**: 14 行 / 7 ファイル。

| ファイル:行 | 内容 |
|---|---|
| `interfaces/api/ScenarioController.java:179` | ATIS seed の `icao` を trim + upper |
| `domain/model/service/atis/AtisTextComposer.java:43` | `airportIcao.toUpperCase().trim()` |
| `application/AtisService.java:248` | `normalizeIcao` |
| `infrastructure/fix/AtsRouteFixPositionRepository.java:97, 108, 119, 138` | 検索 3 か所と、読み込み時 1 か所 |
| 同 `:144` | **IATA** の `toUpperCase()` |
| `infrastructure/fix/RunwayCatalog.java:44, 52, 225` | 検索と `catalogKey`（`:52` と `:225` は滑走路番号の正規化も兼ねる。滑走路番号はこの spec の対象外） |
| `infrastructure/fix/ProcedureCatalog.java:77, :80` | upper + `equalsIgnoreCase` |
| `infrastructure/fix/MsaCatalog.java:85` | `equalsIgnoreCase` |

「ユーザーが書いた 9 か所」より実測は多い（ICAO の `toUpperCase` が 11 行、IATA が 1 行、`equalsIgnoreCase` が 2 行）。この spec の対象は、このうち**滑走路番号の正規化を除く全部**。

**2 つのカタログが結ばれていない**

- `airports.json`（107 空港、キーは `icaoCode` / `iataCode` / `name` / `latitude` / `longitude`）→ `AtsRouteFixPositionRepository` の 3 つの `Map`（位置、IATA、名称）。IATA が無い空港が **14 件**（RJAK、RJAN、RJAZ、RJBM、RJCA、RJCJ、RJDA、RJDK、RJDM、RJDO、RJNG、RJOE、RJTF、RJTZ）。ICAO は全件 `[A-Z]{4}`、IATA は全件 `[A-Z]{3}`、重複なし（実測）。名称は全件が空でない。ICAO の接頭辞は `RJ`（92）と `RO`（15）で、全部が日本国内。
- `runways.json`（12 滑走路端、`airportIcao` は RJTT と RJAA だけ）→ `RunwayCatalog` の `List<RunwayDefinition>`。`RunwayDefinition.airportIcao` は `String`。`runways.json` の `airportIcao` が `airports.json` に無くても、どこも検査しない。
- `ProcedureCatalog`（`aip/*.json`、`airportIcao` は RJTT と RJAA）と `MsaCatalog`（`fix/msa-areas.json`、RJTT と RJAA）も、それぞれ `String` の ICAO を持つ。

**IATA の経路**: `findIataByIcao(icao)` は、`airports.json` に無い・IATA が `null` の場合に、**ICAO をそのまま返す**。その文字列が `CommercialAircraft.originIata` に入り、`GET /aircraft/location/all` の `originIata` に出る（`@JsonInclude(NON_EMPTY)` なので空は省かれる）。`FlightPlanController`（`:591–605`）と `ScenarioController`（`:287–290`）が同じ既定値（`"RJTT"`、`"RJAA"`）と同じ処理を重複して持つ。

**IATA の入力が ICAO と矛盾するサンプル**: `CreateAircraftService.generateT09ConflictTestAircraft`（Frontend が `create-haneda-samples` で呼ぶ）は、IATA と ICAO を別々に埋め込む。20 組のうち **7 組がカタログと食い違う**（RJFK/KMQ（カタログは KOJ）、RJFM/TAK（KMI）、RJOM/MSJ（MYJ）、RJSM/SDJ（MSJ）、RJSN/OGN（KIJ）、ROMD/MMY（MMD）、RJAG/ISG（RJAG がカタログに無い））。この応答は変えない（「方針」の 7、PdM 判断 D5）。

**ARP**（付録 A に 107 件の全表）

- AIP Japan の AD 2.2「ARP coordinates and site at AD」と比べた結果: **一致（小数 4 桁で同値）34 件、不一致 70 件、AIP で照合できず 3 件**（RJBH、RJBM、RJTZ）。
- 不一致 70 件の差: 10 km 超 19 件、1〜10 km 29 件、0.1〜1 km 16 件、0.1 km 以下 6 件。中央値 2.8 km、最大 1014.6 km。
- 代表: RJAM `24.2833, 143.9667` → AIP `241723N 1535845E`（`24.2897, 153.9792`、経度が 10° ずれ）、RJDM `36.2048, 138.2529` → `331931N 1302449E`（長野の座標が入っている）、RJOE `36.2584, 139.4764` → `343202N 1364018E`（三重の伊勢）、RJEO `44.9667, 140.5333` → `420418N 1392558E`（奥尻）。
- 既存の `AirportArpProximityTest` は、ARP が滑走路端の 10 km 以内かを調べるが、`runways.json` が RJAA と RJTT だけなので、この 2 空港しか守れない。RJAF の固定値 1 件と合わせても、**107 件中 3 件**。
- ARP は経路提案（`RouteSuggestionService.findNearestFix`）の入力でもある。補正すると、**107 空港 × 3 目的地（RJTT、RJOO、RJFF）の 321 経路のうち 69 経路（23 空港）で、提案される経路が変わる**。321 経路すべてが補正の前後とも `OK_ASTAR` または `SAME_FIX`（3 件）で、`NO_AIRPORT` や `FALLBACK` は増えない（`/workspace/horus-spec46/notes/route-dump-before.txt` と `route-dump-after-aip.txt`、スクラッチの worktree で全 Backend テストが合格）。

**ARP を `Latitude` / `Longitude` で持つと JSON が変わる**: `Longitude` の生成は `((x + 180) % 360 + 360) % 360 - 180` で正規化するので、浮動小数点の丸めで `140.3864` が `140.38639999999998` になる（現行と補正後の 211 値のうち 20 値以上で確認）。`/ats/airports` の JSON が 1 文字変わる。そのため ARP は `Latitude` / `Longitude`（`FixPosition`）を使わず、生の `double` を持つ小さな型にする（「方針」の 2）。

**エラーの扱い**: `IllegalArgumentException` は `GlobalExceptionHandler` の `RuntimeException` ハンドラに落ちて **500** になる。ICAO の形式エラーを新しく作るときは、`InvalidParameterException`（400）を使う。

### 一次情報へのアクセス

AIS JAPAN の eAIP（`https://aisjapan.mlit.go.jp/html/AIP/html/20260219/eAIP/20260301/`）は、この環境の `curl` が TLS の途中で切れ（`unexpected eof`）、WebFetch は HTTP 500 で、**直接は読めなかった**。代わりに、同じ eAIP（発効 2026-03-01、`info.json` の `FullURLPage`）から生成された AD 2 の PDF の写し `https://nagodede.github.io/aip/japan/documents/<ICAO>_full.pdf`（104 空港）を `pdftotext` で読み、各 PDF の AD 2.2 の ARP 行を取った。写しであること、頁末の `EFF`（その頁の最終改訂日）が空港ごとに 2009〜2026 年に散らばることは、付録 A に書く。PR #172 のレビューが一次で確かめた RJAF（`361000N 1375522E`）と、この写しの RJAF は一致する。写しの値は、独立の二次情報（OurAirports）と **104 件すべて 1.5 km 以内**で一致した（写しの取り違えや抽出の失敗が無いことの裏付け）。

## 方針

1. **値型**（`domain/model/valueObject/Airport/`）
   - `AirportIcao`（`record AirportIcao(String value)`）: コンストラクタは `^[A-Z]{4}$` でなければ `IllegalArgumentException`。`Comparable<AirportIcao>`（`ATIS` の一覧順 = 文字列の昇順を保つ）。`toString()` は `value`。
   - `AirportIata`（`record AirportIata(String value)`）: `^[A-Z]{3}$`。
   - 生成は 2 通りだけ。`of(String)` は**すでに正規化された**値（カタログの JSON、テスト）で、形式違反は例外。`parse(String raw)` は **HTTP の境界専用**で、`strip()` した後に `^[A-Za-z]{4}$` を確かめてから `toUpperCase(Locale.ROOT)` し、`Optional<AirportIcao>` を返す（`null`・空・形式違反は `Optional.empty()`）。**大文字化と trim をするのはこの `parse` だけ**。「英字ちょうど 4 字」を先に確かめるのは、`"rjtı"`（ドット無し i）のような非 ASCII が `toUpperCase(Locale.ROOT)` で ASCII に化けるのを防ぐため。`AirportIata.parse` も同じ。
2. **`Airport`**（`domain/model/entity/airport/Airport.java`、record）
   - フィールドは**ちょうど**: `AirportIcao icao`、`Optional<AirportIata> iata`、`String name`、`GeoPoint arp`、`List<RunwayDefinition> runways`。スポット、ヘリポート、使用可能機種、時間容量は持たない。使われないフィールドは作らない。
   - `GeoPoint`（`domain/model/valueObject/Position/`、`record GeoPoint(double latitude, double longitude)`）: 緯度 −90〜90、経度 −180〜180 を検査する。**正規化はしない**（上の「ARP を `Longitude` で持つと」）。
   - コンストラクタの不変条件（違反は起動失敗）: `name` が空でない、`runways` の各 `airportIcao` が `icao` と等しい、`arp` が**日本の端点の外接矩形**（緯度 20.0〜46.0、経度 122.0〜154.5。国土地理院「日本の東西南北端点の経度緯度」: 最北 45°33′26″、最南 20°25′31″、最西 122°55′57″、最東 153°59′12″）の中。緯度と経度の入れ替え、符号の誤り、桁違いを型で落とす。
3. **`AirportCatalog`**（`infrastructure/fix/AirportCatalog.java`、`RunwayCatalog` を受け取る）
   - 起動時に `fix/airports.json` を読み、`RunwayCatalog.getAllRunways()` と ICAO で結合して `Airport` を作る。公開は `Optional<Airport> find(AirportIcao)` と `List<Airport> all()`（ICAO 昇順）。
   - **起動失敗（`IllegalStateException`、メッセージに該当の ICAO を全部入れる）**: (a) `runways.json` が `airports.json` に無い ICAO を参照している、(b) `airports.json` の ICAO が重複、(c) 2 つの空港の ARP が完全に同じ（コピーミスの検出。補正前は RJCA と RJEC が同値）、(d) `AirportIcao` / `AirportIata` / `Airport` の不変条件違反。
   - 結合の本体は、ファイルを読まない純粋な static メソッドにして、fixture で試せるようにする。
   - `AtsRouteFixPositionRepository` から、空港の読み込みと `findAirportPositionByIcao` / `findIataByIcao` / `findAirportNameByIcao` / `getAirportsForApi` を**削除**する（`fix/airports.json` を読むのは `AirportCatalog` だけ）。`RunwayCatalog.findByAirportIcao` も削除し、呼び出し側は `AirportCatalog.find(icao).map(Airport::runways)` を使う（滑走路の組を持つ場所を 1 つにする）。互換用のラッパーは残さない。
   - `GET /ats/airports` の組み立ては `AtsRouteService` に移す。キーの順序（`icaoCode`、`latitude`、`longitude`、`name`、`iataCode`（ある場合だけ））と ICAO 昇順は変えない。
4. **素の `String` の置き換え**（「現状」の 75 か所）
   - `RunwayDefinition.airportIcao`、`InstrumentProcedure.airportIcao`、`ClosestCenterlineRunway.airportIcao`、`MsaCatalog.AirportElevation.icao`、`AtisService` の引数・マップのキー・`catalogAirportIcaos`、`AtisTextComposer.compose` の引数、`RouteSuggestionService` の引数、`MsaCatalog.getAirportElevationFt`、`ProcedureCatalog.listByAirport` を `AirportIcao` にする。
   - `FlightPlan.departureAirport` / `arrivalAirport` は `Optional<AirportIcao>`（SID の到着側、STAR の出発側は空）。`CommercialAircraft` の `origin` / `destination` の ICAO は `Optional<AirportIcao>`、IATA は `Optional<AirportIata>`。ゲッターも `Optional` を返す。
   - カタログ（`runways.json`、`aip/*.json`、`msa-areas.json`、`airports.json`）は `AirportIcao.of` で読む。**小文字や空白が混じったデータは起動失敗**（現行は黙って大文字化していた。実データは全件が大文字）。
   - 既定値 `"RJTT"` / `"RJAA"` は、`FlightPlanController` と `ScenarioController` の 2 か所の重複を 1 つの定数にする（`AirportIcao` を返す）。
5. **HTTP の境界**（`interfaces/`）
   - **wire の DTO（`interfaces/dto/**`）のフィールドは `String` のまま**にする。JSON、OpenAPI（`Backend/UranosAPI.yml` と springdoc の出力）、Frontend の TypeScript 型を 1 バイトも変えないため。DTO を型付きにする案は「検討した他案」。
   - 境界（コントローラ、`CreateAircraftService`、`AircraftFactory`（application））で、`AirportIcao.parse` / `AirportIata.parse` を呼ぶ。次の表のとおり、**現行の応答を保つ**。

   | 入口 | 現行 | 変更後 |
   |---|---|---|
   | `PUT /api/atis/{airportIcao}`、`POST /api/scenario/load` の ATIS seed | 正規化して未登録なら 400 `Unknown airport: <入力のまま>` | `parse` が空、または `AirportCatalog` に無い → 同じ 400・同じ文言（入力のまま） |
   | `POST /api/aircraft/{callsign}/final-approach`・`go-around`・`depart`・`tower-handoff` の `airportIcao`、`POST /api/scenario/load` の `depart.airportIcao` | 滑走路が見つからず 400 `Runway not found: <入力> <番号>` | `parse` が空でも、空港が無くても、同じ 400・同じ文言（入力のまま） |
   | `GET /api/procedures?airport=` | 空 → 全件、未登録 → 空の一覧 | 空 → 全件、`parse` が空 → 空の一覧 |
   | `GET /ats/runways?airport=` | 同上 | 同上 |
   | `GET /ats/route/suggest?origin=&destination=` | 空 → 400、未登録 → `reason: NO_AIRPORT`（200） | `parse` が空 → `NO_AIRPORT`（200）。空 → 400 は変えない |
   | `flightPlan.departureAirport` / `arrivalAirport`（`spawn-with-flightplan`、`POST /{callsign}/flightplan`）、`CreateAircraftDto.originIcao` / `destinationIcao`（`create-multiple`） | **何でも受けてそのまま返す**（空文字も可） | 空・空白のみ → なし（応答では `""`、`originIcao` などは省略）。**英字 4 字（大文字小文字・前後の空白は許す）→ 大文字で保持・返す**。**それ以外 → `InvalidParameterException`（400）**（D4） |
   | `CreateAircraftDto.originIata` / `destinationIata` | 何でも受けてそのまま返す | 空 → なし。英字 3 字 → 大文字。それ以外 → 400 |

6. **IATA の応答**（`GET /aircraft/location/all` の `originIata` / `destinationIata`）: `Optional<AirportIata>` が空で、ICAO がある場合は、**応答の組み立て（`GetAllAircraftLocationsWithRiskUseCase`）で ICAO の文字列を入れる**（現行の `findIataByIcao` のフォールバックと同じ結果）。スポーン時に `AirportCatalog` から引いた IATA を `CommercialAircraft` に渡す。**カタログの IATA を導出しない `create-multiple` / `create-haneda-samples` は、与えられた IATA をそのまま保持する**ので、上の 7 組の食い違いも応答は変わらない（D5）。
7. **ARP の補正**（付録 A）
   - `airports.json` の ARP を、AIP AD 2.2 の値を**小数 4 桁（`BigDecimal`、`HALF_UP`）に丸めた値**にする。4 桁は現行の桁と同じで、約 ±5.5 m。AIP の秒（約 31 m）より細かい。一致する 34 件の JSON は 1 文字も変わらない。**補正は 70 件**（`/workspace/horus-ops/spec-46-airports.aip-verified.json` に、この方針で作った補正済みファイルがある。補正の根拠は付録 A）。
   - 秒に小数がある空港が 1 件（RODN `262120.20N 1274603.48E`）。丸めは `BigDecimal` で厳密に行う（付録 A を `Fraction` で再計算して、70 件すべてで一致を確認済み）。
   - **AIP で照合できなかった RJBH、RJBM、RJTZ は、PdM が決める（D2）。推奨は 3 件とも `airports.json` から削除**。理由: 2 件（RJBM は海上自衛隊のヘリポート、RJTZ は府中）は eAIP に AD 2 の頁が無く、RJBH は eAIP の頁を取得できなかった（二次情報どうしでも 0.5 km 離れる）。どこからも参照されていない（`rg RJBH|RJBM|RJTZ` は `airports.json` だけ）。保持して「未検証」の印を付けると、印を持つフィールドか、テストの許可リストが必要になり、どちらも禁止（使われないフィールド、許可リスト）。
8. **回帰の固定**（「型を先に、テストは後」）
   - **型で落とすもの**: `AirportIcao` / `AirportIata` の形式、`Airport` の矩形・名称・滑走路の ICAO、`AirportCatalog` の結合（未知の ICAO、ICAO 重複、ARP 重複）。起動時に失敗するので、テストを書かなくても main の起動で落ちる。
   - **`AirportArpAipTest`**（新規、`AirportArpProximityTest` を置き換える）: AIP の値を**独立に**書いた oracle（`src/test/resources/aip/airport-arp-aip.csv`、列は `icao,ad22`、`ad22` は AIP の記載どおりの `354555N 1402308E`）と、`AirportCatalog` の ARP を比べる。(1) oracle の ICAO 集合 = カタログの ICAO 集合（空港を足したら AIP の値も足す）、(2) 各空港で、oracle を DMS → 度 → `BigDecimal` で小数 4 桁に丸めた値と、カタログの ARP が**完全一致**（許容差なし、許可リストなし）、(3) 既存の「ARP から各滑走路端まで 10 km 以内」を、JSON ではなく `AirportCatalog` の `Airport.runways()` で行う（RJAA、RJTT）。oracle は補正した 70 件だけでなく、**一致する 34 件も含む全件**。一致分を除くと、将来「直した」つもりで動かされても気づけない。
   - **`ArchitectureRulesTest` に 2 規則**（純粋関数 + 実ツリー + fixture、許可リストなし）: (a) コメントと文字列を除いた本文で、`icao` または `airport` を含む識別子に対する `toUpperCase` / `toLowerCase` / `equalsIgnoreCase` を含むファイルの一覧が 0 件（`AirportIcao.parse` の引数名は `raw` なので、この規則の例外は要らない。検出器そのものは、違反を含む fixture が 1 件検出されることで確かめる）。(b) `interfaces/` の外の production ファイルで、`String` 型の宣言の名前が `icao`、`airport`、`origin`、`destination`、`departure`、`arrival` のいずれかを含む（IATA・名称・`airportName` を除く）ものが 0 件。名前による検出は書き方を変えればすり抜けられるが、過去にあった散在（`normalizeIcao` を各所に足す）を固定するのが目的。
   - **既存の規則と衝突しない**ことの確認: `domain/**` と `application/**` から `infrastructure` / `interfaces` への新しい import を足さない（`AirportCatalog` を使う `application` は、すでに許可リストにある `AtisService`、`RouteSuggestionService` だけ）。`LAYER_ALLOW_LIST`（8 件）と `VALID_ALLOW_LIST`（1 件）は**変えない**。
9. **コメント**: 新しく足すコメントは、コードから読めない「なぜ」を 1 行で書く場合だけ（例: `GeoPoint` が `Longitude` を使わない理由）。
10. **README**: `Backend/README.md` の構成図（`AtsRouteFixPositionRepository` の説明と、新しい `AirportCatalog`、`Airport`、値型）、`GET /ats/airports` の説明、`airports.json` の出典（AIP AD 2.2 と照合日）を更新する。`spec/spec.md` の履歴に 1 行足し、この spec の Status を Done にする。

### 検討した他案（Alternatives Considered）

- **DTO のフィールドも `AirportIcao` にする（Jackson のデシリアライザで変換）**: 境界の呼び出しが減るが、(1) springdoc と `UranosAPI.yml` のスキーマが変わる、(2) `@Valid`・`@NotBlank` の失敗や形式エラーの JSON が `HttpMessageNotReadableException`（別の文言）になり、現行の 400 `Unknown airport: ...` / `Runway not found: ...` が保てない、(3) `domain` の値型に Jackson の注釈が要る。API を変えない条件に反するので採らない。
- **`FixPosition`（`Latitude` / `Longitude`）を ARP に使う**: 既存の型を再利用できるが、経度の正規化で JSON の桁が変わる（「現状」）。`Longitude` を直すのは別の話（航空機の位置全般に効く）。採らない。
- **補正を「10 km 超の 19 件だけ」または「0.1 km 超の 64 件だけ」にする**: 許容差の線が恣意的になり、oracle の比較に許容差が要る。AIP を小数 4 桁に丸めた値との完全一致なら、比較に許容差も例外も要らない。
- **未照合の 3 件を「未検証」の印付きで残す**: 印を持つフィールド（使われない）か、oracle の例外（許可リスト）が要る。採らない（推奨は削除、D2）。
- **IATA をカタログから常に導く（`CommercialAircraft` に IATA を持たせない）**: 型は小さくなるが、`create-haneda-samples` の応答（7 組の食い違いを含む）が変わり、Frontend が受ける JSON が変わる。サンプル値の修正は別の PR（D5）。
- **`RunwayCatalog` が `Airport` を持つ**: 滑走路の読み込みと幾何（最終進入、DER）の責務の上に、空港の同一性まで載る。結合を `AirportCatalog` に分けて、`RunwayCatalog` は読み込みと幾何だけにする。
- **滑走路番号も型にする（`RunwayDesignator`）**: 同じ形の散在がある（`RunwayCatalog:52, :177, :225`、`AtisService:91`）が、この spec の範囲を超える。範囲外に書く。
- **ArchUnit を足して規則を書く**: 依存を増やさず、既存の `ArchitectureRulesTest` の流儀（純粋関数 + 実ツリー + fixture）に合わせる。

### トレードオフ（Trade-offs）

- 境界でだけ `String` を許すので、`interfaces/` の中では `String` と `AirportIcao` が混在する。規則 (b) は `interfaces/` の外だけを見る。境界の変換を 1 か所にまとめるより、「`parse` を呼ぶ」ことと「`parse` が空のときの応答は現行と同じ」ことを、エンドポイントごとの統合テストで固定する方を選ぶ。
- 起動時の検査（矩形、重複、未知の ICAO）は、`airports.json` / `runways.json` を壊した変更を、テストではなく Spring の起動失敗で落とす。起動に数ミリ秒かかる程度で、利点（テストを足さなくても落ちる）の方が大きい。
- 外接矩形の検査は、緯度経度の入れ替えや桁違いは落とすが、**日本国内の別の場所**（RJDM の長野、RJOE の群馬）は落とせない。その種の誤りを落とすのは oracle だけ。矩形は安い 2 次の防御で、主役ではない。
- oracle の CSV は、AIP の値のコピーを 1 つ増やす。ただし**独立に**（AIP の記載のまま、DMS で）書く。`airports.json` を更新する人が、AIP を見ずに両方を同じ値に書き換えるのを防ぐものではない。防げるのは、AIP を見ない「ついで」の編集と、カタログ側だけの誤編集。
- ARP の補正で、`/ats/route/suggest` の経路が 23 空港で変わる（「API」）。AIP に合わせた結果であり、補正前の経路が正しかったわけではない。

## API（変わるもの・変わらないもの）

**変わらない**: すべてのエンドポイントの URL、メソッド、リクエストの型、レスポンスの JSON のキー・型・順序、HTTP ステータス、`UranosAPI.yml`、springdoc のスキーマ、Frontend の TypeScript 型。成功時の文字列（`/ats/airports` の `icaoCode`、`name`、`iataCode`、`/api/atis` の `airportIcao`、`/aircraft/location/all` の `originIcao` など）は同じ。

**変わる（補正した値と、その帰結だけ）**

1. `GET /ats/airports` の補正した 70 件の `latitude` / `longitude`（34 件は同値）。D2 で削除を選べば、3 件（RJBH、RJBM、RJTZ）が一覧から消える。
2. `GET /ats/route/suggest` の `waypoints`: 補正した ARP の最寄り Fix が変わるため、23 空港（RJAK、RJAM、RJBK、RJCA、RJCR、RJDB、RJDM、RJDT、RJEB、RJEO、RJFG、RJKN、RJNG、RJNS、RJNW、RJOC、RJOE、RJOH、RJSI、ROIG、ROKJ、ROMY、RORT）が出発地または到着地の経路が変わりうる（測定: 321 経路中 69 経路）。`reason` は変わらない。
3. **入力の正規化と検証**（入力が現行の約束の外のときだけ）: 小文字・空白を含む ICAO / IATA が、大文字で保持されて応答に出る（Frontend は `toUpperCase()` してから送るので、通常は差が出ない）。英字 4 字（IATA は 3 字）でない非空の ICAO / IATA を `flightPlan` と `create-multiple` に渡すと、現行は受理して返すが、変更後は 400（`InvalidParameterException`）。
4. **IATA が無い空港の応答**: 変わらない（上の「方針」6）。`create-multiple` で、**IATA を空にして ICAO を与えた**場合だけ、現行は IATA を省略し、変更後は ICAO の文字列を出す（Frontend は使わず、既存のテストにも無い。D5 の (b)）。

**扱わない**: `/aircraft/location/all` のうち、`GET` の他のフィールド。

## 完了条件（Success Criteria）

- [ ] `AirportIcao` / `AirportIata` / `Airport` / `GeoPoint` / `AirportCatalog` があり、`AirportCatalog` は `runways.json` に未知の ICAO があると起動に失敗する（fixture のテストで確認）。
- [ ] `rg -nP 'String\s+\w*([Ii]cao|[Aa]irport(?!Name))' Backend/src/main/java --glob '!**/interfaces/**'` が空（`originIata` などの IATA は対象外）。`ArchitectureRulesTest` の 2 規則が許可リストなしで合格する。
- [ ] `icao` / `airport` の識別子に `toUpperCase` / `toLowerCase` / `equalsIgnoreCase` を使う main のファイルが 0 件。大文字化は `AirportIcao.parse` / `AirportIata.parse` の 2 か所だけ。
- [ ] `AtsRouteFixPositionRepository` が `fix/airports.json` を読まない。`RunwayCatalog.findByAirportIcao` が無い。
- [ ] `airports.json` の ARP が、付録 A の「AIP 換算（小数 4 桁）」と完全一致する（補正 70 件）。D2 に従って、RJBH、RJBM、RJTZ を扱う。
- [ ] `AirportArpAipTest` が全件の完全一致を許容差なし・許可リストなしで確かめ、`AirportArpProximityTest` の 2 テストの内容を保つ。
- [ ] 補正の根拠（各空港の AIP の記載と出典）が PR 本文にある。出典は付録 A の URL パターン（`.../documents/<ICAO>_full.pdf` の AD 2.2）と EFF。
- [ ] 同じシナリオで、main `0bedcaa` と変更後の応答を比べ、差が「API」の節の 1〜4 だけ（「検証」の 2）。
- [ ] `git diff origin/main --stat -- Frontend .github .husky` が空。`Backend/UranosAPI.yml` の差分が空。
- [ ] `cd Backend && ./gradlew spotlessCheck cleanTest test` を 3 回続けて合格する。
- [ ] `node scripts/check-doc-facts.mjs` と `python3 .github/scripts/check_pr_body.py --diff` が合格する。
- [ ] `git diff origin/main -- 'Backend/**/*.java' | rg '^\+\s*(//|/\*|\*\s)'` は、理由コメント（あれば 1 行ずつ）のみ。`@SuppressWarnings`・`@Disabled`・新しい許可リストの追加が無い。
- [ ] `Backend/README.md` と `spec/spec.md` が更新されている。

### テスト件数

main `0bedcaa` の基準: **611 テスト、うち 1 skipped**（結果 XML 113 ファイル、失敗 0）。下の件数は見積もりで、実装時に確定する。

| ファイル | 内容 | 本数（見積もり） |
|---|---|---|
| `AirportCodesTest`（新規、`domain/model/valueObject/Airport/`） | `AirportIcao.of` の正常・小文字・3 字・5 字・数字・`null`、`parse` の正規化（`" rjtt "`）、非 ASCII（`"rjtı"`）の拒否、`Comparable`、`AirportIata` | +8 |
| `AirportTest`（新規） | 矩形の外（緯度と経度の入れ替え、符号違い）、空の名称、別の ICAO の滑走路、`GeoPoint` の範囲 | +5 |
| `AirportCatalogTest`（新規） | 結合（fixture）、未知の ICAO で失敗、ICAO 重複、ARP 重複、IATA が無い 14 件、`/ats/airports` 用の並びとキー順、実データで起動できる | +7 |
| `AirportArpAipTest`（新規。`AirportArpProximityTest` の 2 テストを置き換え） | oracle の集合 = カタログの集合、全件の完全一致、滑走路端 10 km | +3 −2 |
| `AirportBoundaryIntegrationTest`（新規） | 「方針」5 の表の各行: ATIS の 400 文言、`Runway not found`、`/api/procedures`、`/ats/route/suggest`、flightPlan の正規化と 400、IATA のフォールバック | +6 |
| `ArchitectureRulesTest`（既存） | 正規化の場所の規則、`interfaces/` の外の `String` の規則 | +2 |
| 既存のテスト約 40〜46 ファイル | 型の変更に伴う呼び出しの機械的な更新（`new FlightPlan(...)`、`RunwayDefinition`、`findRunway` ほか）。期待値は変えない | 0 |
| **合計** | | **611 → 約 640**（skipped 1 のまま。XML 113 → 117） |

既存テストの期待値は変えない。PR 本文の「既存テストの変更」には、型の変更で引数を直したファイルの一覧を書く（`rg` で機械的に確かめられる）。

### 変異テスト表（反証、R1）

| # | 戻し方 | 落ちるもの |
|---|---|---|
| 1 | `AirportIcao` の正規表現を `{3,4}` にする | `AirportCodesTest` |
| 2 | `AirportIcao.parse` から大文字化を外す | `AirportCodesTest`、`AirportBoundaryIntegrationTest` |
| 3 | `AirportIcao.parse` の先の「英字 4 字」の検査を外して、`"rjtı"` を通す | `AirportCodesTest` |
| 4 | `AirportCatalog` の「`runways.json` の未知の ICAO」の検査を外す | `AirportCatalogTest` |
| 5 | `airports.json` の RJCA の ARP を RJEC と同じ値に戻す | `AirportCatalog` の起動失敗（`AirportCatalogTest` の実データ、`AirportArpAipTest`） |
| 6 | RJAM の経度を `143.9667` に戻す | `AirportArpAipTest`（完全一致） |
| 7 | RJDM の緯度と経度を入れ替える | `Airport` の矩形の検査（起動失敗） |
| 8 | oracle にある空港を `airports.json` から消す / 足して oracle を足さない | `AirportArpAipTest`（集合の一致） |
| 9 | `AtisService` に `airportIcao.toUpperCase(...)` を戻す | `ArchitectureRulesTest`（正規化の規則） |
| 10 | `application/` に `String airportIcao` の引数を足す | `ArchitectureRulesTest`（`String` の規則） |
| 11 | `/ats/airports` の `name` と `iataCode` の順序を入れ替える | `AirportCatalogTest`（キー順） |
| 12 | `originIata` の ICAO フォールバックを外す | `AirportBoundaryIntegrationTest`（`RJAK` のスポーン） |
| 13 | `flightPlan.departureAirport` に `"TOKYO"` を渡して受理する | `AirportBoundaryIntegrationTest`（400） |
| 14 | `GeoPoint` の代わりに `Longitude` を ARP に使う | `AirportCatalogTest`（`/ats/airports` の値が `140.3864` のまま） |

## 影響範囲

- **新規（main）**: `domain/model/valueObject/Airport/{AirportIcao, AirportIata}.java`、`domain/model/valueObject/Position/GeoPoint.java`、`domain/model/entity/airport/Airport.java`、`infrastructure/fix/AirportCatalog.java`（5 ファイル）。
- **新規（test）**: 上の新規テスト 4 クラス、`AirportArpAipTest`（`AirportArpProximityTest` を置換）、`src/test/resources/aip/airport-arp-aip.csv`。
- **変更（main、24 ファイル）**: `application/{AtisService, FlightPlanFromDtoConverter, GetAllAircraftLocationsWithRiskUseCase, ProcedureFlightPlanMapper, RouteSuggestionService}`、`application/AircraftFactory`、`domain/model/entity/aircraft/factory/AircraftFactory`、`domain/model/entity/aircraft/types/commercial/CommercialAircraft`、`domain/model/entity/airport/RunwayDefinition`、`domain/model/entity/flightplan/FlightPlan`、`domain/model/entity/procedure/InstrumentProcedure`、`domain/model/service/atis/AtisTextComposer`、`domain/model/service/msaw/{ClosestCenterlineRunway, MsawDetector}`、`infrastructure/fix/{AtsRouteFixPositionRepository, MsaCatalog, ProcedureCatalog, RunwayCatalog}`、`interfaces/api/{AtisController, AtsRouteService, FlightPlanController, ProcedureController, ScenarioController}`、`config/AtcSimulatorDomainConfig.java`（`AirportCatalog` の Bean と `RouteSuggestionService` などの配線）。
- **変更（resources）**: `src/main/resources/fix/airports.json`（補正 70 件、D2 によっては削除 3 件）。`runways.json`、`aip/*.json`、`msa-areas.json` は変えない。
- **変更（test）**: 既存テスト約 40〜46 ファイル（機械的）、`ArchitectureRulesTest`。
- **README-TOUCH**:
  - `Backend/README.md`: 構成図（`:329` 付近）と `:418–424` の `AtsRouteFixPositionRepository` の説明（`fix/airports.json` を外し、`GET /ats/airports` の組み立てを `AtsRouteService` / `AirportCatalog` に移す）、新しい `AirportCatalog` と値型の節、`airports.json` の出典（AIP AD 2.2、照合日、写しの URL パターン）。
  - `spec/spec.md`: この spec の Status を Done にし、履歴に `| 2026-12-13 | 空港を型にする: AirportIcao / AirportIata / Airport / AirportCatalog、ARP の AIP 照合（[20261213-airport-type](20261213-airport-type/spec.md)） |` を足す。
  - `AGENTS.md`: 変更は不要の見込み（型付きの単一ソースの原則に含まれる）。食い違いがあれば直す。
- **変更ファイル数の見積もり**: main 5 新規 + 24 変更 + resources 1、test 約 45 変更 + 5 新規 + 1 resource、docs 3（README、spec.md、この spec）で **約 85 ファイル（範囲 75〜95）**。
- **触れないファイル**（`git diff --stat` が空であること）:
  - `Frontend/**`、`.github/**`、`.husky/**`（並行する Frontend の PR）
  - `Backend/UranosAPI.yml`、`aip/**`、`Backend/src/main/resources/fix/runways.json`、`msa-areas.json`
  - `README.md`（ルート）、`scripts/**`、`docs/**`、`.cursor/**`

## 範囲外（Out of scope）

- スポット、ヘリポート、使用可能機種、時間容量（`Airport` に持たせない）。
- 滑走路番号の型（`RunwayDesignator`）と、その正規化の散在。
- `ProcedureCatalog` / `MsaCatalog` の ICAO を `AirportCatalog` と起動時に突き合わせること（型は `AirportIcao` にするが、`AirportCatalog` への依存は足さない）。
- `CreateAircraftService.generateT09ConflictTestAircraft` の IATA と ICAO の食い違い 7 組の修正（応答が変わる。D5）。
- `FlightPlanController.createAircraftWithInitialPosition` と `ScenarioController.createAircraftFromSpawn` の重複の統合（既定値の定数化だけは行う）。
- `_HORUS_GAP_*` のブリッジ区間（`rnav_routes.json`）が旧 ARP で作られたことの見直し（補正後も 321 経路は `OK_ASTAR` / `SAME_FIX`。接続の再点検は別の仕事）。
- 名称（`name`）と IATA の AIP 照合。
- Frontend のすべて。

## 実装計画

### Phase 1（1 PR）

1. 値型（`AirportIcao`、`AirportIata`、`GeoPoint`）、`Airport`、`AirportCatalog` と、それぞれのテストを書く（`airports.json` はまだ旧値）。
2. `AtsRouteFixPositionRepository` から空港を移し、`RunwayCatalog.findByAirportIcao` を削除。`AtisService`、`RouteSuggestionService`、`AtsRouteService` を `AirportCatalog` に移す。
3. 「現状」の 75 か所を型に置き換える。境界の `parse` と、「方針」5 の表の応答を、`AirportBoundaryIntegrationTest` で先に固定してから変える（コミットを分ける）。
4. ARP の補正と `AirportArpAipTest`、oracle の CSV（別コミット。PR 本文に付録 A の根拠）。D2 に従って 3 件を扱う。
5. `ArchitectureRulesTest` の 2 規則と fixture。
6. README、`spec/spec.md`、Status を Done に。

## 検証

1. `cd Backend && ./gradlew spotlessCheck cleanTest test` を 3 回。件数は見積もり（約 640）と一致、skipped 1。
2. **API 応答の比較**（#171・#172 のレビューと同じ方法）: main `0bedcaa` と変更後の Backend をそれぞれ別ポートで起動し、同じ手順を実行する。
   - 取得: `GET /ats/airports`、`/ats/runways`（`airport=` なし・RJTT・RJAA・`rjtt`・`ZZZZ`・`RJT`）、`/ats/route/suggest`（107 空港 × RJTT・RJOO・RJFF）、`/api/atis`、`PUT /api/atis/{rjtt, RJTT, ZZZZ, RJT}`、`/api/procedures`（`airport=` あり・なし・`rjtt`・`RJT`）、羽田テンプレートを読み込んだ後の `/aircraft/location/all`、`POST /api/aircraft/create-haneda-samples` の後の `/aircraft/location/all`（IATA の 7 組が変わらないこと）、`spawn-with-flightplan`（IATA が無い空港 RJAK を出発地にして、`originIata` が `RJAK`）、`final-approach` / `go-around` / `depart` / `tower-handoff` の未登録・小文字の ICAO。
   - 比べ方: `timestamp` と `traceId` を除いて一致すること。一致しない行は、「API」の節の 1〜4 に当てはまることを PR 本文に表で書く。`/ats/route/suggest` は 69 経路（23 空港）の差を想定し、測定値（`route-dump-before.txt` / `route-dump-after-aip.txt`）と照らす。
3. **AIP との再照合**: PR の作成者は、付録 A の AIP の記載（`ad22` 列）を、AD 2 の PDF（`.../documents/<ICAO>_full.pdf`）の AD 2.2 で**ランダムに 10 件**以上、目で確かめて PR 本文に書く。
4. `rg -n 'RJBH|RJBM|RJTZ' Backend` が、D2 の決定に合う（削除なら空）。
5. `node scripts/check-doc-facts.mjs`。
6. `git diff origin/main --stat` を PR 本文に貼る。`git diff origin/main --stat -- Frontend .github .husky Backend/UranosAPI.yml` が空。

## PdM 判断が必要な点（推奨つき）

| # | 内容 | 選択肢 | 推奨 |
|---|---|---|---|
| D1 | ARP の補正の線引き | (a) AIP を小数 4 桁に丸めた値と完全一致するよう、不一致の 70 件すべてを補正（oracle は許容差なし）。(b) 0.1 km 超の 64 件だけ。(c) 10 km 超の 19 件だけ | **(a)**。(b)(c) は oracle が許容差を持つ |
| D2 | AIP で照合できなかった RJBH、RJBM、RJTZ | (a) 3 件とも削除（`/ats/airports` が 107 → 104 件。`rg` で参照ゼロ）。(b) RJBH だけ、AIS JAPAN の eAIP をブラウザで見て AIP の値を得てから残し、RJBM と RJTZ を削除。(c) 二次情報で補正して残す（AIP と書けないため、oracle に例外が要る） | **(a)**。RJBH は後日 AIP を見て戻せる。(c) は不可（許可リストになる） |
| D3 | wire の DTO を `String` のままにする | (a) `String` のまま、境界で `parse`（API・OpenAPI・TS 型が不変）。(b) DTO を型付きにする | **(a)**（「検討した他案」） |
| D4 | 英字 4 字（IATA は 3 字）でない非空の ICAO / IATA を `flightPlan` / `create-multiple` に渡したとき | (a) 400（`InvalidParameterException`）。(b) 黙って「なし」にする（データを捨てる）。(c) 現行どおり受理（型の意味が無くなる） | **(a)** |
| D5 | IATA の扱い | (a) `create-haneda-samples` の IATA は与えたまま保持（応答不変、食い違い 7 組は残る）、ICAO フォールバックは応答の組み立てで行う。(b) サンプルの IATA を直す（Frontend が受ける応答が変わる） | **(a)**。(b) は別 PR |
| D6 | 外接矩形と ARP 重複の起動時検査 | (a) `Airport` / `AirportCatalog` の不変条件にする。(b) テストにする。(c) 入れない | **(a)**（型で落とす） |
| D7 | ARP の補正で `/ats/route/suggest` の経路が 23 空港で変わること | (a) 受け入れる（AIP に合わせた結果）。(b) 補正を後ろ倒しにして、型だけ先に出す | **(a)**。(b) にする場合は、型の PR と補正の PR に分ける |
| D8 | `ProcedureCatalog` / `MsaCatalog` を `AirportCatalog` と突き合わせる | (a) 今回は型だけ。(b) 起動時に未知の ICAO を失敗させる | **(a)**（範囲外に書いた） |

## 未解決事項（Unresolved Questions）

- RJBH（広島西）の AIP の ARP。AIS JAPAN の AD 2.RJBH（eAIP）を、ブラウザで読める環境から確かめる。二次情報は `342201N 1322450E`（OpenNav）と `34°22′17″N 132°25′03″E` 付近（OurAirports）で 0.5 km 離れる。
- 補正後の `_HORUS_GAP_*` ブリッジの見直し。
- `RunwayDesignator` を型にするか。
- `create-haneda-samples` の IATA の食い違い 7 組（D5 の後始末）。
- `FlightPlanController` と `ScenarioController` のスポーン処理の重複の統合。

## 関連ドキュメント

- 整理週計画（G6）
- [20261213-backend-dedupe](../20261213-backend-dedupe/spec.md)
- [20261213-backend-dead-code](../20261213-backend-dead-code/spec.md)
- [20261206-code-rule-checks](../20261206-code-rule-checks/spec.md)
- [20261122-runway-catalog](../20261122-runway-catalog/spec.md)
- [Backend README](../../Backend/README.md)
- AIP Japan（AIS JAPAN）: <https://aisjapan.mlit.go.jp/>、eAIP 20260219 / 発効 20260301: <https://aisjapan.mlit.go.jp/html/AIP/html/20260219/eAIP/20260301/index.html>
- AD 2 の写し（本 spec の照合に使用）: <https://nagodede.github.io/aip/japan/documents/info.json>、`https://nagodede.github.io/aip/japan/documents/<ICAO>_full.pdf`
- 国土地理院「日本の東西南北端点の経度緯度」: <https://www.gsi.go.jp/KOKUJYOHO/center.htm>

## 付録 A: ARP の照合（107 件）

- 照合日: 2026-12-13。取得元: 上の「一次情報へのアクセス」。表の「AIP AD 2.2 の記載」は、PDF の「ARP coordinates and site at AD」の行の文字列（区切りの `/` や空白は原文の揺れのまま）。`N` / `E` のみ（南半球・西経は無い）。
- 「AIP 換算」は、度分秒を度にして小数 4 桁に `HALF_UP`（`Fraction` で厳密に再計算して 104 件一致を確認）。**Δ は現在値と AIP の記載の値（丸める前）との大圏距離**。
- 判定: **OK** = 現在値が AIP 換算と同値（34 件、JSON は変えない）、**FIX** = 補正（70 件）、**UNVERIFIED** = AIP で照合できず（3 件、D2。Δ の `*` は参考値との距離で、AIP との差ではない）。
- 出典: 各行の `AD 2.2` は `https://nagodede.github.io/aip/japan/documents/<ICAO>_full.pdf` の AD 2.2。`p.` は PDF 内の頁、`EFF` はその頁の最終改訂日。
- 全体の別の裏付け: 104 件すべてで、AIP の値と OurAirports（`https://davidmegginson.github.io/ourairports-data/airports.csv`）の差が 1.5 km 以内。
- CSV: `/workspace/horus-ops/spec-46-arp-table.csv`（oracle の `airport-arp-aip.csv` は、このうち `icao` と `aip_ad_2_2_as_published` の 2 列から作る）。補正済みの JSON: `/workspace/horus-ops/spec-46-airports.aip-verified.json`（D2 を適用する前の、104 件を AIP に合わせた版。3 件は現行のまま）。

| # | ICAO | 名称 | 現在値（緯度,経度） | AIP AD 2.2 の記載 | AIP 換算（小数 4 桁） | Δ km | 判定 | 出典（セクション・EFF） |
|---|---|---|---|---|---|---|---|---|
| 1 | RJAA | Narita International Airport | 35.7647,140.3864 | 354555N 1402308E | 35.7653,140.3856 | 0.10 | **FIX** | RJAA AD 2.2（p.1, EFF 1 JAN 2024） |
| 2 | RJAF | Matsumoto Airport | 36.1667,137.9228 | 361000N 1375522E | 36.1667,137.9228 | 0.00 | **OK** | RJAF AD 2.2（p.1, EFF 18 MAY 2023） |
| 3 | RJAH | Ibaraki Airport | 36.1797,140.4164 | 361054N / 1402453E | 36.1817,140.4147 | 0.27 | **FIX** | RJAH AD 2.2（p.1, EFF 7 SEP 2023） |
| 4 | RJAK | Kasumigaura Air Field | 36.0944,140.3308 | 360205N 1401134E | 36.0347,140.1928 | 14.07 | **FIX** | RJAK AD 2.2（p.1, EFF 27 AUG 2009） |
| 5 | RJAM | Minami Torishima Airport | 24.2833,143.9667 | 241723N 1535845E | 24.2897,153.9792 | 1014.59 | **FIX** | RJAM AD 2.2（p.1, EFF 18 NOV 2010） |
| 6 | RJAN | Niijima Airport | 34.3694,139.2691 | 342210N 1391607E | 34.3694,139.2686 | 0.05 | **FIX** | RJAN AD 2.2（p.1, EFF 13 JUN 2024） |
| 7 | RJAW | Iwo Jima Air Base | 24.7833,141.3167 | 244703N 1411922E | 24.7842,141.3228 | 0.62 | **FIX** | RJAW AD 2.2（p.1, EFF 1 APR 2025） |
| 8 | RJAZ | Kozushima Airport | 34.1903,139.1344 | 341122N 1390801E | 34.1894,139.1336 | 0.12 | **FIX** | RJAZ AD 2.2（p.1, EFF 13 JUN 2024） |
| 9 | RJBB | Kansai International Airport | 34.4342,135.2328 | 342603N/1351358E | 34.4342,135.2328 | 0.00 | **OK** | RJBB AD 2.2（p.1, EFF 28 DEC 2023） |
| 10 | RJBD | Nanki-Shirahama Airport | 33.6631,135.3658 | 333944N/1352152E | 33.6622,135.3644 | 0.16 | **FIX** | RJBD AD 2.2（p.1, EFF 4 SEP 2025） |
| 11 | RJBE | Kobe Airport | 34.6328,135.2239 | 343758N/1351326E | 34.6328,135.2239 | 0.00 | **OK** | RJBE AD 2.2（p.1, EFF 12 JUN 2025） |
| 12 | RJBH | Hiroshima-Nishi Airport | 34.3972,132.9197 | — (AIP 頁を取得できず) | (参考 34.3669,132.4139) | 46.54* | **UNVERIFIED** | OpenNav https://opennav.com/airport/RJBH (34°22'01"N 132°24'50"E); AirportNavFinder 34°22'00.34"N 132°24'50.03"E; OurAirports 34.3715,132.4177 |
| 13 | RJBK | Konan Airport | 34.6667,134.5833 | 343529N/1335600E | 34.5914,133.9333 | 60.06 | **FIX** | RJBK AD 2.2（p.1, EFF 11 AUG 2022） |
| 14 | RJBM | Maizuru Air Station | 35.4747,135.3864 | — (AIP 頁を取得できず) | (参考 35.4903,135.3772) | 1.92* | **UNVERIFIED** | GCMap https://www.gcmap.com/airport/RJBM (cites AIP Japan eff. 10 Feb 2011); AirportGuide 35-29-26N 135-22-38E; 現在値は Maizuru Naval Base の座標（Wikipedia 35.4746,135.3714）に近い |
| 15 | RJBT | Tajima Airport | 35.5333,134.8333 | 353046N/1344713E | 35.5128,134.7869 | 4.78 | **FIX** | RJBT AD 2.2（p.1, EFF 1 OCT 2021） |
| 16 | RJCA | Asahikawa Air Field | 43.6708,142.4475 | 434740N/1422154E | 43.7944,142.365 | 15.26 | **FIX** | RJCA AD 2.2（p.1, EFF 27 AUG 2009） |
| 17 | RJCB | Tokachi-Obihiro Airport | 42.7333,143.2172 | 424400N /1431302E | 42.7333,143.2172 | 0.00 | **OK** | RJCB AD 2.2（p.1, EFF 23 JAN 2025） |
| 18 | RJCC | New Chitose Airport | 42.7753,141.6925 | 424631N/1414133E | 42.7753,141.6925 | 0.00 | **OK** | RJCC AD 2.2（p.1, EFF 10 JUL 2025） |
| 19 | RJCH | Hakodate Airport | 41.77,140.8219 | 414612N/1404919E | 41.77,140.8219 | 0.00 | **OK** | RJCH AD 2.2（p.1, EFF 12 JUN 2025） |
| 20 | RJCJ | Chitose Air Base | 42.8167,141.6333 | 424740N 1413959E | 42.7944,141.6664 | 3.66 | **FIX** | RJCJ AD 2.2（p.1, EFF 27 AUG 2009） |
| 21 | RJCK | Kushiro Airport | 43.0408,144.1931 | 430227N/1441135E | 43.0408,144.1931 | 0.01 | **OK** | RJCK AD 2.2（p.1, EFF 1 APR 2021） |
| 22 | RJCM | Memanbetsu Airport | 43.8806,144.1642 | 435250N / 1440951E | 43.8806,144.1642 | 0.01 | **OK** | RJCM AD 2.2（p.1, EFF 25 MAR 2021） |
| 23 | RJCN | Nakashibetsu Airport | 43.5667,144.9833 | 433439N/1445736E | 43.5775,144.96 | 2.23 | **FIX** | RJCN AD 2.2（p.1, EFF 15 MAY 2025） |
| 24 | RJCO | Okadama Airport | 43.1333,141.3333 | 430703N/1412253E | 43.1175,141.3814 | 4.28 | **FIX** | RJCO AD 2.2（p.1, EFF 12 JUN 2025） |
| 25 | RJCR | Rebun Airport | 45.3667,141.2 | 452718N/1410221E | 45.455,141.0392 | 15.94 | **FIX** | RJCR AD 2.2（p.1, EFF 26 DEC 2024） |
| 26 | RJCW | Wakkanai Airport | 45.4042,141.8008 | 452416N/1414808E | 45.4044,141.8022 | 0.11 | **FIX** | RJCW AD 2.2（p.1, EFF 28 DEC 2023） |
| 27 | RJDA | Amakusa Airfield | 32.4823,130.1589 | 322856N/1300932E | 32.4822,130.1589 | 0.01 | **FIX** | RJDA AD 2.2（p.1, EFF 20 APR 2023） |
| 28 | RJDB | Iki Airport | 34.75,129.7333 | 334457N/1294709E | 33.7492,129.7858 | 111.39 | **FIX** | RJDB AD 2.2（p.1, EFF 6 OCT 2022） |
| 29 | RJDC | Yamaguchi Ube Airport | 33.93,131.2786 | 335548N/1311643E | 33.93,131.2786 | 0.00 | **OK** | RJDC AD 2.2（p.1, EFF 26 DEC 2024） |
| 30 | RJDK | Kamigoto Airport | 33.0111,129.1914 | 330049N 1291133E | 33.0136,129.1925 | 0.30 | **FIX** | RJDK AD 2.2（p.1, EFF 26 MAR 2020） |
| 31 | RJDM | Metabaru Air Field | 36.2048,138.2529 | 331931N 1302449E | 33.3253,130.4136 | 784.08 | **FIX** | RJDM AD 2.2（p.1, EFF 23 MAR 2023） |
| 32 | RJDO | Ojika Airport | 33.1908,129.0903 | 331127N 1290525E | 33.1908,129.0903 | 0.00 | **OK** | RJDO AD 2.2（p.1, EFF 26 MAR 2020） |
| 33 | RJDT | Tsushima Airport | 34.3333,129.2667 | 341706N 1291950E | 34.285,129.3306 | 7.95 | **FIX** | RJDT AD 2.2（p.1, EFF 5 OCT 2023） |
| 34 | RJEB | Monbetsu Airport | 44.3667,143.3667 | 441815N 1432415E | 44.3042,143.4042 | 7.57 | **FIX** | RJEB AD 2.2（p.1, EFF 1 OCT 2021） |
| 35 | RJEC | Asahikawa Airport | 43.6708,142.4475 | 434015N/1422651E | 43.6708,142.4475 | 0.00 | **OK** | RJEC AD 2.2（p.1, EFF 5 OCT 2023） |
| 36 | RJEO | Okushiri Airport | 44.9667,140.5333 | 420418N/1392558E | 42.0717,139.4328 | 333.91 | **FIX** | RJEO AD 2.2（p.1, EFF 12 JUN 2025） |
| 37 | RJER | Rishiri Airport | 45.2333,141.2 | 451431N/1411115E | 45.2419,141.1875 | 1.37 | **FIX** | RJER AD 2.2（p.1, EFF 22 JAN 2026） |
| 38 | RJFC | Yakushima Airport | 30.3833,130.65 | 302308N/1303933E | 30.3856,130.6592 | 0.91 | **FIX** | RJFC AD 2.2（p.1, EFF 24 FEB 2022） |
| 39 | RJFE | Fukue Airport | 32.6661,128.8328 | 323959N/1284958E | 32.6664,128.8328 | 0.03 | **FIX** | RJFE AD 2.2（p.1, EFF 1 OCT 2021） |
| 40 | RJFF | Fukuoka Airport | 33.5844,130.4517 | 333504N/1302706E | 33.5844,130.4517 | 0.01 | **OK** | RJFF AD 2.2（p.1, EFF 20 MAR 2025） |
| 41 | RJFG | New Tanegashima Airport | 30.7333,131.0 | 303618N/1305930E | 30.605,130.9917 | 14.29 | **FIX** | RJFG AD 2.2（p.1, EFF 24 FEB 2022） |
| 42 | RJFK | Kagoshima Airport | 31.8033,130.7169 | 314812N/1304310E | 31.8033,130.7194 | 0.24 | **FIX** | RJFK AD 2.2（p.1, EFF 1 APR 2025） |
| 43 | RJFM | Miyazaki Airport | 31.8772,131.4486 | 315238N/1312655E | 31.8772,131.4486 | 0.00 | **OK** | RJFM AD 2.2（p.1, EFF 1 MAR 2026） |
| 44 | RJFO | Oita Airport | 33.4794,131.7372 | 332846N/1314414E | 33.4794,131.7372 | 0.01 | **OK** | RJFO AD 2.2（p.1, EFF 8 SEP 2022） |
| 45 | RJFR | Kitakyushu Airport | 33.8456,131.035 | 335044N/1310206E | 33.8456,131.035 | 0.00 | **OK** | RJFR AD 2.2（p.1, EFF 7 SEP 2023） |
| 46 | RJFS | Saga Airport | 33.1497,130.3022 | 330859N/1301808E | 33.1497,130.3022 | 0.00 | **OK** | RJFS AD 2.2（p.1, EFF 1 OCT 2021） |
| 47 | RJFT | Kumamoto Airport | 32.8372,130.8553 | 325014N/1305119E | 32.8372,130.8553 | 0.00 | **OK** | RJFT AD 2.2（p.1, EFF 13 JUN 2024） |
| 48 | RJFU | Nagasaki Airport | 32.9169,129.9136 | 325501N/1295449E | 32.9169,129.9136 | 0.01 | **OK** | RJFU AD 2.2（p.1, EFF 8 SEP 2022） |
| 49 | RJGG | Chubu Centrair International Airport | 34.8584,136.8042 | 345130N/1364819E | 34.8583,136.8053 | 0.10 | **FIX** | RJGG AD 2.2（p.1, EFF 24 MAR 2022） |
| 50 | RJKA | Amami Airport | 28.4308,129.7125 | 282551N/1294245E | 28.4308,129.7125 | 0.00 | **OK** | RJKA AD 2.2（p.1, EFF 1 OCT 2021） |
| 51 | RJKB | Okinoerabu Airport | 27.4333,128.7 | 272554N/1284220E | 27.4317,128.7056 | 0.58 | **FIX** | RJKB AD 2.2（p.1, EFF 24 FEB 2022） |
| 52 | RJKI | Kikai Airport | 28.3,129.9333 | 281917N/1295541E | 28.3214,129.9281 | 2.43 | **FIX** | RJKI AD 2.2（p.1, EFF 24 FEB 2022） |
| 53 | RJKN | Tokunoshima Airport | 27.8167,129.2833 | 275011N/1285253E | 27.8364,128.8814 | 39.58 | **FIX** | RJKN AD 2.2（p.1, EFF 24 FEB 2022） |
| 54 | RJNA | Nagoya Airfield | 35.2667,136.8667 | 351518N/1365528E | 35.255,136.9244 | 5.40 | **FIX** | RJNA AD 2.2（p.1, EFF 13 JUN 2024） |
| 55 | RJNF | Fukui Airport | 36.1428,136.2239 | 360834N/1361326E | 36.1428,136.2239 | 0.00 | **OK** | RJNF AD 2.2（p.1, EFF 1 DEC 2022） |
| 56 | RJNG | Gifu Air Field | 35.3667,136.7333 | 352340N/1365210E | 35.3944,136.8694 | 12.72 | **FIX** | RJNG AD 2.2（p.1, EFF 27 AUG 2009） |
| 57 | RJNK | Komatsu Airport | 36.3944,136.4 | 362338N/1362427E | 36.3939,136.4075 | 0.67 | **FIX** | RJNK AD 2.2（p.1, EFF 7 SEP 2023） |
| 58 | RJNO | Oki Airport | 36.1667,133.3333 | 361042N/1331924E | 36.1783,133.3233 | 1.57 | **FIX** | RJNO AD 2.2（p.1, EFF 1 OCT 2021） |
| 59 | RJNS | Mt. Fuji Shizuoka Airport | 35.1667,138.1833 | 344746N/1381122E | 34.7961,138.1894 | 41.21 | **FIX** | RJNS AD 2.2（p.1, EFF 12 JUN 2025） |
| 60 | RJNT | Toyama Airport | 36.6483,137.1875 | 363854N/1371115E | 36.6483,137.1875 | 0.00 | **OK** | RJNT AD 2.2（p.1, EFF 16 MAY 2024） |
| 61 | RJNW | Noto Airport | 37.2833,136.6667 | 371736N/1365744E | 37.2933,136.9622 | 26.17 | **FIX** | RJNW AD 2.2（p.1, EFF 3 NOV 2022） |
| 62 | RJOA | Hiroshima Airport | 34.4361,132.9194 | 342610N/1325510E | 34.4361,132.9194 | 0.00 | **OK** | RJOA AD 2.2（p.1, EFF 12 JUN 2025） |
| 63 | RJOB | Okayama Airport | 34.7569,133.8553 | 344525N/1335119E | 34.7569,133.8553 | 0.01 | **OK** | RJOB AD 2.2（p.1, EFF 12 JUN 2025） |
| 64 | RJOC | Izumo Airport | 35.3333,132.2333 | 352449N/1325324E | 35.4136,132.89 | 60.21 | **FIX** | RJOC AD 2.2（p.1, EFF 28 NOV 2024） |
| 65 | RJOE | Akeno Air Field | 36.2584,139.4764 | 343202N/1364018E | 34.5339,136.6717 | 318.41 | **FIX** | RJOE AD 2.2（p.1, EFF 25 DEC 2025） |
| 66 | RJOH | Miho-Yonago Airport | 35.4333,133.2333 | 352936N/1331421E | 35.4933,133.2392 | 6.70 | **FIX** | RJOH AD 2.2（p.1, EFF 7 SEP 2023） |
| 67 | RJOI | Iwakuni Airport | 34.1667,132.2333 | 340842N/1321449E | 34.145,132.2469 | 2.72 | **FIX** | RJOI AD 2.2（p.1, EFF 27 NOV 2025） |
| 68 | RJOK | Kochi Airport | 33.5461,133.6694 | 333246N /1334010E | 33.5461,133.6694 | 0.00 | **OK** | RJOK AD 2.2（p.1, EFF 1 NOV 2025） |
| 69 | RJOM | Matsuyama Airport | 33.8272,132.6997 | 334938N/1324159E | 33.8272,132.6997 | 0.00 | **OK** | RJOM AD 2.2（p.1, EFF 21 MAR 2024） |
| 70 | RJOO | Osaka International Airport | 34.7844,135.4392 | 344704N/1352621E | 34.7844,135.4392 | 0.01 | **OK** | RJOO AD 2.2（p.1, EFF 5 SEP 2024） |
| 71 | RJOR | Tottori Airport | 35.5333,134.2 | 353148N 1340954E | 35.53,134.165 | 3.19 | **FIX** | RJOR AD 2.2（p.1, EFF 6 OCT 2022） |
| 72 | RJOS | Tokushima Airport | 34.1333,134.6 | 340756N/1343633E | 34.1322,134.6092 | 0.85 | **FIX** | RJOS AD 2.2（p.1, EFF 12 JUN 2025） |
| 73 | RJOT | Takamatsu Airport | 34.2142,134.0156 | 341251N 1340056E | 34.2142,134.0156 | 0.01 | **OK** | RJOT AD 2.2（p.1, EFF 19 FEB 2026） |
| 74 | RJOW | Iwami Airport | 34.6667,131.6667 | 344035N / 1314725E | 34.6764,131.7903 | 11.35 | **FIX** | RJOW AD 2.2（p.1, EFF 3 OCT 2024） |
| 75 | RJSA | Aomori Airport | 40.7333,140.6886 | 404400N/1404119E | 40.7333,140.6886 | 0.00 | **OK** | RJSA AD 2.2（p.1, EFF 22 JAN 2026） |
| 76 | RJSC | Yamagata Airport | 38.4119,140.3711 | 382443N 1402216E | 38.4119,140.3711 | 0.01 | **OK** | RJSC AD 2.2（p.1, EFF 5 SEP 2024） |
| 77 | RJSD | Sado Airport | 38.1333,138.4333 | 380338N 1382454E | 38.0606,138.415 | 8.25 | **FIX** | RJSD AD 2.2（p.1, EFF 10 JUL 2025） |
| 78 | RJSF | Fukushima Airport | 37.2275,140.4281 | 371339N 1402541E | 37.2275,140.4281 | 0.00 | **OK** | RJSF AD 2.2（p.1, EFF 12 JUN 2025） |
| 79 | RJSI | Hanamaki Airport | 39.6333,141.1333 | 392543N 1410807E | 39.4286,141.1353 | 22.76 | **FIX** | RJSI AD 2.2（p.1, EFF 13 JUN 2024） |
| 80 | RJSK | Akita Airport | 39.6156,140.2186 | 393656N 1401307E | 39.6156,140.2186 | 0.01 | **OK** | RJSK AD 2.2（p.1, EFF 23 MAR 2023） |
| 81 | RJSM | Misawa Airport | 40.6833,141.3667 | 404211N 1412206E | 40.7031,141.3683 | 2.20 | **FIX** | RJSM AD 2.2（p.1, EFF 23 MAR 2023） |
| 82 | RJSN | Niigata Airport | 37.9558,139.1117 | 375721N 1390642E | 37.9558,139.1117 | 0.00 | **OK** | RJSN AD 2.2（p.1, EFF 1 OCT 2025） |
| 83 | RJSR | Odate-Noshiro Airport | 40.2167,140.3667 | 401131N/1402218E | 40.1919,140.3717 | 2.78 | **FIX** | RJSR AD 2.2（p.1, EFF 23 MAR 2023） |
| 84 | RJSS | Sendai Airport | 38.1397,140.9169 | 380823N/1405501E | 38.1397,140.9169 | 0.00 | **OK** | RJSS AD 2.2（p.1, EFF 12 JUN 2025） |
| 85 | RJSY | Shonai Airport | 38.8,139.7833 | 384844N/1394714E | 38.8122,139.7872 | 1.40 | **FIX** | RJSY AD 2.2（p.1, EFF 13 JUN 2024） |
| 86 | RJTA | Atsugi Naval Air Facility | 35.45,139.45 | 352717N 1392700E | 35.4547,139.45 | 0.53 | **FIX** | RJTA AD 2.2（p.1, EFF 9 NOV 2017） |
| 87 | RJTH | Hachijojima Airport | 33.1167,139.7833 | 330654N/1394709E | 33.115,139.7858 | 0.30 | **FIX** | RJTH AD 2.2（p.1, EFF 13 JUN 2024） |
| 88 | RJTF | Chofu Airport | 35.6725,139.5464 | 354018N/1393141E | 35.6717,139.5281 | 1.66 | **FIX** | RJTF AD 2.2（p.1, EFF 28 DEC 2023） |
| 89 | RJTO | Oshima Airport | 34.7333,139.3667 | 344655N/1392137E | 34.7819,139.3603 | 5.44 | **FIX** | RJTO AD 2.2（p.1, EFF 13 JUN 2024） |
| 90 | RJTQ | Miyakejima Airport | 34.0833,139.5333 | 340425N/1393337E | 34.0736,139.5603 | 2.71 | **FIX** | RJTQ AD 2.2（p.1, EFF 13 JUN 2024） |
| 91 | RJTT | Tokyo International Airport | 35.5494,139.7798 | 353312N/1394652E | 35.5533,139.7811 | 0.45 | **FIX** | RJTT AD 2.2（p.1, EFF 22 FEB 2024） |
| 92 | RJTZ | Fuchu Airport | 35.6689,139.4777 | — (AIP 頁を取得できず) | (参考 35.669,139.4777) | 0.01* | **UNVERIFIED** | airportsbase.org https://airportsbase.org/Japan/all/Fuchu （手作業収集。OurAirports に無し。AIP の AD 2 頁なし） |
| 93 | ROAH | Naha Airport | 26.1958,127.6458 | 261136N/1273823E | 26.1933,127.6397 | 0.67 | **FIX** | ROAH AD 2.2（p.1, EFF 1 OCT 2025） |
| 94 | RODN | Kadena Air Base | 26.3667,127.7667 | 262120.20N/1274603.48E | 26.3556,127.7676 | 1.24 | **FIX** | RODN AD 2.2（p.1, EFF 27 AUG 2009） |
| 95 | ROIG | Ishigaki Airport | 24.3333,124.2333 | 242347N/1241442E | 24.3964,124.245 | 7.11 | **FIX** | ROIG AD 2.2（p.1, EFF 7 AUG 2025） |
| 96 | ROKJ | Kumejima Airport | 26.3333,126.8333 | 262149N/1264250E | 26.3636,126.7139 | 12.37 | **FIX** | ROKJ AD 2.2（p.1, EFF 3 OCT 2024） |
| 97 | ROKR | Kerama Airport | 26.1667,127.3333 | 261006N/1271736E | 26.1683,127.2933 | 3.99 | **FIX** | ROKR AD 2.2（p.1, EFF 3 OCT 2024） |
| 98 | ROMD | Minamidaito Airport | 25.8465,131.2631 | 255048N/1311549E | 25.8467,131.2636 | 0.05 | **FIX** | ROMD AD 2.2（p.1, EFF 3 OCT 2024） |
| 99 | ROMY | Miyako Airport | 24.7333,125.2833 | 244658N 1251742E | 24.7828,125.295 | 5.63 | **FIX** | ROMY AD 2.2（p.1, EFF 8 SEP 2022） |
| 100 | RORA | Aguni Airport | 26.5928,127.2403 | 263534N 1271425E | 26.5928,127.2403 | 0.00 | **OK** | RORA AD 2.2（p.1, EFF 3 OCT 2024） |
| 101 | RORE | Iejima Airport | 26.7333,127.8 | 264321N/1274713E | 26.7225,127.7869 | 1.77 | **FIX** | RORE AD 2.2（p.1, EFF 3 OCT 2024） |
| 102 | RORH | Hateruma Airport | 24.0667,123.8167 | 240330N/1234814E | 24.0583,123.8039 | 1.60 | **FIX** | RORH AD 2.2（p.1, EFF 3 OCT 2024） |
| 103 | RORK | Kitadaito Airport | 25.95,131.3167 | 255641N/1311937E | 25.9447,131.3269 | 1.18 | **FIX** | RORK AD 2.2（p.1, EFF 3 OCT 2024） |
| 104 | RORS | Shimojishima Airport | 24.8333,125.15 | 244936N/1250841E | 24.8267,125.1447 | 0.91 | **FIX** | RORS AD 2.2（p.1, EFF 7 SEP 2023） |
| 105 | RORT | Tarama Airport | 24.6333,125.1333 | 243914N/1244031E | 24.6539,124.6753 | 46.35 | **FIX** | RORT AD 2.2（p.1, EFF 6 OCT 2022） |
| 106 | RORY | Yoron Airport | 27.0333,128.4333 | 270238N/1282406E | 27.0439,128.4017 | 3.35 | **FIX** | RORY AD 2.2（p.1, EFF 24 FEB 2022） |
| 107 | ROYN | Yonaguni Airport | 24.4667,123.0167 | 242803N/1225847E | 24.4675,122.9797 | 3.74 | **FIX** | ROYN AD 2.2（p.1, EFF 13 JUN 2024） |

## PdM 決定（2026-12-13 02:24 JST）
- D1: (a) 70 空港すべてを直し、テストは AIP の値との完全一致にする。
- D2: (a) RJBH・RJBM・RJTZ の 3 空港は削除する（107 → 104）。実装者はまず公式の eAIP（aisjapan.mlit.go.jp）を確認すること。そこに AD 2.2 があればその値で残し、なければ削除する。
- D3: wire の DTO は String のままにし、controller の境界で parse する。
- D4: (a) ICAO・IATA の形式が不正なら 400 を返す。
- D5: (a) IATA は受け取った値のままにする。
- D6: (a) 型と起動時の検査で強制する。
- D7: (a) 23 空港の経路の変化は受け入れる。PR 本文に一覧を載せる。
- D8: (a) 今回は型だけにする。
- 実装者は 10 空港以上を公式の eAIP で抜き取り確認すること。到達できなかった場合は PR 本文にそう書くこと。
