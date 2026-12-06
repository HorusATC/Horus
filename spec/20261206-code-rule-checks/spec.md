# コード規約をテストと lint に置き換える（構造・入力・STCA スクロール・WAKE 方位ラップ）

## メタデータ

- **Status**: Implemented (PR)
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261129-review-quality-gates](../20261129-review-quality-gates/spec.md)、[spec/20261206-controller-memo-visible](../20261206-controller-memo-visible/spec.md)（#162）、[spec/20261206-wake-detector-api-agreement](../20261206-wake-detector-api-agreement/spec.md)（#164）、[spec/20261206-doc-prune-and-fact-lint](../20261206-doc-prune-and-fact-lint/spec.md)（姉妹 spec。散文の削除と PR 本文ゲートはそちら）
- **リポジトリ配置**: `spec/20261206-code-rule-checks/spec.md`
- **前提 main**: `b49997b`（#164 マージ後）。#162（`e0d6fe1`）と #164 は取り込み済みで、触るファイルとの競合はない。
- **API / 製品の挙動**: 変えない。製品コードの差分は、`<input type="number">` 13 か所への `eslint-disable-next-line` コメントだけ（挙動なし）。
- **範囲**: Backend のテスト 3 ファイル、Frontend の `.eslintrc.json`、テスト 2 ファイル、コメントだけ入る 5 コンポーネント。**散文（AGENTS.md、`.cursor/rules`、`docs/DEVELOPMENT.md`、README、PR テンプレート）、`.github/**`、`scripts/**` は編集しない**（姉妹 spec 20261206-doc-prune-and-fact-lint が持つ）。

## 概要

AGENTS.md・ルール・セルフチェックに書かれた「構造」「入力」の規約のうち、機械で落とせるものをコードに移し、さらにレビューで繰り返し落ちた 2 件（#162 N2、#164 の生き残り変異体）を再発防止テストに固定する。1 PR。各チェックには、違反を作ると落ちることを示す fixture か変異体を付け、この spec の「検証」に結果を記録する。

## 背景・課題

### 現状（main `b49997b`）

- 構造規約（Clean Architecture、`@Valid`、`javax.*` 禁止）は AGENTS.md と `backend.mdc` に散文で書かれているだけで、検査するテストがない。実際に `domain` から `infrastructure` を import するファイルが 1 つ、`application` から `interfaces` / `infrastructure` を import するファイルが 7 つあり、`@RequestBody` に `@Valid` がないハンドラが 1 つある。
- `<input type="number">` の落とし穴（`1e` / `abc` が空文字、`0x10` が `010` になる）はセルフチェック 14 とレビュー手順にあるだけ。現在 5 ファイル 13 か所で使われている。
- Backend README の API 表（`| METHOD | `/path` |`）と Spring のマッピングの一致を検査するものがない（`ApiContractTest` は Frontend BFF → Spring のみ）。
- **#162 r1 N2**: STCA ペア見出し（`STCA pairs (selected) · N`）とリストを、中間の `overflow-y-auto` の div で包んでも、既存テスト（`selectedAircraftConflictsPanel.test.tsx`）は通る。見出しが他の要素と一緒にスクロールして消える退行を防いでいない。この spec のプロトタイプで、変異体を入れて既存テスト 2 件が緑のままになることを確認した。
- **#164 の生き残り変異体**: `HorizontalSeparationRequirements#isFollower` の `|| headingDiff >= 360 - WAKE_HEADING_TOLERANCE_DEG` を消しても、`HorizontalSeparationRequirementsTest` は全件緑（リーダー 1°、後続 359° の組がない）。

### 課題（Problem Statement）

- 構造・入力の規約が散文で、レビュアー（人とエージェント）の記憶に依存している。
- 繰り返し落ちたケース 2 件に、再発を止めるテストがない。
- 散文を安全に削るには、先にこれらの検査が main にある必要がある（姉妹 spec が「spec-36 マージ後に削除」とマークした散文を消す）。

### なぜ今か（Motivation）

散文の整理（姉妹 spec）は、検査が main にあるものだけを消せる。構造と入力の検査を先に入れれば、整理の 2 割ほどの散文を安全に消せる。

---

## 方針

### 決定方針（Decision）

| ID | 検査 | 置き場所 | 違反の作り方（検証で使う） |
|---|---|---|---|
| ARCH-1 | `domain/**` は `org.springframework.*` を import しない（今 0 件） | 新規 `ArchitectureRulesTest` | `domain` の任意のクラスに `import org.springframework.stereotype.Component;` |
| ARCH-2 | `domain/**`・`application/**` から `interfaces` / `infrastructure` への import を増やさない。今ある 8 ファイルは凍結した許可リスト。許可リストの「もう違反していない」エントリも失敗（棚卸しの強制） | 同上 | `HorizontalSeparationRequirements.java` に `import ...infrastructure.fix.MsaCatalog;` を足す |
| JAVAX | `src/main` に `javax.(validation\|servlet\|annotation\|persistence\|transaction)` の import がない（今 0 件）。注: `javax.validation` はクラスパスにないため、その import は元々コンパイルで落ちる。このルールが追加で守るのは、推移依存で入りうる `javax.servlet` などと、将来クラスパスに入った場合 | 同上 | fixture（`import javax.validation.Valid;`） |
| VALID | `@RequestBody` のパラメータには必ず `@Valid`。例外は凍結した許可リスト 1 件（`CreateAircraftService` の `List<CreateAircraftDto>`）。許可リストの陳腐化も失敗 | 同上 | `AtisController` の `@Valid @RequestBody` から `@Valid` を外す |
| README-API | Backend README の API 表の各行（17 行）が Spring のマッピングに存在する。片方向（README ⊆ Spring）。パス変数名とクエリ文字列は正規化 | 新規 `ReadmeApiTableTest`（`@SpringBootTest`。コンテキストは他のテストとキャッシュ共有。`ApiContractTest` の件数定数には触れない） | README の `/simulation/speed` を `/simulation/speeed` に変える |
| NUMINPUT | `<input type="number">` を禁止（`no-restricted-syntax` のセレクタ追加）。既存 13 か所には、理由つきの `eslint-disable-next-line` を付ける。ルールの存在は `.eslintrc.json` を読む Jest テストで固定 | `Frontend/.eslintrc.json`、`Frontend/test-utils/eslintNoNumberInput.test.ts` | 新しい `<input type="number" />`。または 13 か所のコメントを 1 つ消す |
| STCA-SCROLL | `STCA pairs (selected) · N` 見出しの祖先に、スクロールコンテナ（`overflow(-x\|-y)-(auto\|scroll)`、バリアント接頭辞付き、インライン `overflow*: auto\|scroll`）がない。単独描画と `ControllerSidePanel` 内（ルートだけがスクロール可）の 2 通り | 新規 `selectedAircraftConflictsPanel.scroll.test.tsx` | 見出しとリストを `<div className="max-h-14 overflow-y-auto">` で包む。外側の div に `overflow-y-auto`。インライン `style` |
| WAKE-WRAP | リーダー 1° / 後続 359°（と逆）で WAKE。許容 30° の両側は含む（`<=`、`>=`）。0/360 をまたぐ組と境界 4 点 | `HorizontalSeparationRequirementsTest` に 3 テスト追加（`wakeTrailAcrossNorthLeaderOneFollowerThreeFiftyNineIsWake`、`…LeaderThreeFiftyNineFollowerOneIsWake`、`wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides`） | `|| headingDiff >= 360 - ...` を消す。`<=` を `<` に。`>=` を `>` に |

#### 設計の要点
- ルールはすべて純粋関数（`Map<パス, ソース>` → 違反の一覧）にして、実ツリーに当てるテスト（今は空であること）と、メモリ上の fixture に当てるテスト（違反を報告すること）の両方を同じクラスに置く。ルール自身が「落ちうる」ことが常にテストされる。
- 許可リストは凍結。増やすには diff に現れ、減らさないと（陳腐化エントリ）失敗する。ラチェットとして働く。
- jsdom は Tailwind の CSS を計算しない。STCA-SCROLL はクラストークンとインライン style で判定する（`overflow-hidden` はスクロールではなくクリップなので対象外）。ControllerSidePanel のルート自体は `overflow-y-auto` であり、許される唯一のスクロールとしてテストが明示する。
- ESLint のセレクタは小文字の `input` だけを見る（このリポジトリの 13 か所はすべて小文字）。

### 検討した他案（Alternatives Considered）

- **案 A**: ArchUnit を依存に追加。採用しなかった理由: 依存追加と Gradle 設定の変更を要し、既存の静的許可リストテスト（`SelectClosestCenterlineRunwayStaticTest`）と同じ方式で足りる。
- **案 B**: VALID を `ApiContractTest` に足す。採用しなかった理由: `ApiContractTest` は `@SpringBootTest` で、IntegrationTest の呼び出し件数定数（今 110 / 25）を #164 が更新したばかり。ソース走査で独立に検査すれば、その定数に触れずに済む。
- **案 C**: README-API を双方向にする。採用しなかった理由: README の表は意図して抜粋（17 行）で、逆方向は偽陽性だらけになる。
- **案 D**: `<input type="number">` 13 か所を `type="text"` へ移行。採用しなかった理由: step / min / max / 矢印キーの挙動（セルフチェック 16・21）を保つ必要があり、別 spec の仕事。今回は新規追加を止めるだけ。
- **案 E**: STCA-SCROLL を Playwright の実測にする。採用しなかった理由: ブラウザ依存を増やさず、jsdom のトークン判定で #162 N2 の形（中間 div）は捕まる。実測は引き続きセルフチェック 25 とレビューの仕事。

### トレードオフ（Trade-offs）

- **メリット**: 構造・入力の規約が CI で落ちる。レビューの繰り返し指摘 2 件が固定される。散文を安全に削れる。
- **デメリット / 受容する制約**: 許可リスト 2 つ（8 ファイル、1 件）が残る。`javax` ルールは実質コンパイルと重なる。STCA-SCROLL はクラス名ベースで、`overflow` を CSS ファイルや動的スタイルで付けると見逃す。ESLint ルールは構文のみで、`<Input type="number">` のようなラッパーは対象外。

---

## 完了条件（Success Criteria）

- [x] 新規・変更ファイルが「影響範囲」の一覧と**完全に一致**する（`git diff --stat origin/main` で確認し、PR 本文に貼る）。AGENTS.md、`.cursor/**`、`docs/**`、README*、`.github/**`、`scripts/**`、`Backend/src/main/**`、`ApiContractTest.java` の差分は空。
- [x] Backend: `./gradlew spotlessCheck test` が通る。追加テスト 10（`ArchitectureRulesTest` 5、`ReadmeApiTableTest` 2、`HorizontalSeparationRequirementsTest` +3）。
- [x] Frontend: `npm run typecheck`・`lint`・`format:check`・`tailwind:check`・`test`・`build` が通る。追加テスト 7（`eslintNoNumberInput` 4、`selectedAircraftConflictsPanel.scroll` 3）。テスト総数は 478 → 485（このプロトタイプでの実測。main の他の変更で前後する）。
- [x] 「検証」の表の変異体 1–14（15–17 は通常のテスト実行が確認する）を、実装中に実際に手で入れて、指定のテストが落ちることを確認し、PR 本文の `反証テスト` 表に貼る。
- [x] `// eslint-disable-next-line no-restricted-syntax -- <理由>` が 13 か所すべてにあり、理由が空でない。

---

## 影響範囲

触れるファイル（これで全部。姉妹 spec 20261206-doc-prune-and-fact-lint は、これらに触れない）:

| 区分 | ファイル | 内容 |
|---|---|---|
| Backend テスト（新規） | `Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ArchitectureRulesTest.java` | 付録 A（全文） |
| Backend テスト（新規） | `Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ReadmeApiTableTest.java` | 付録 B（全文） |
| Backend テスト（変更） | `Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/domain/model/service/conflict/HorizontalSeparationRequirementsTest.java` | 付録 C（差分） |
| Frontend lint（変更） | `Frontend/.eslintrc.json` | 付録 D（差分） |
| Frontend テスト（新規） | `Frontend/test-utils/eslintNoNumberInput.test.ts` | 付録 E（全文） |
| Frontend テスト（新規） | `Frontend/components/selectedAircraftConflictsPanel.scroll.test.tsx` | 付録 F（全文） |
| Frontend コメントのみ（変更） | `Frontend/components/displayRangeSetting.tsx`、`Frontend/components/flightPlanControl.tsx`、`Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx`、`InitialPositionEditor.tsx`、`OdGroupSection.tsx` | 付録 G（差分。13 か所のコメント行のみ） |
| spec | `spec/20261206-code-rule-checks/spec.md`、`spec/spec.md`（索引に 1 行） | 本 spec。`spec/spec.md` は姉妹 spec も 1 行足すので、後に出た PR がリベースする |

触れないもの: `Backend/src/main/**`、`ApiContractTest.java`、Frontend の製品ロジック、`.github/**`、`scripts/**`、AGENTS.md・`.cursor/**`・`docs/**`・README・PR テンプレート（散文）。

### この PR の本文について
姉妹 spec の PR 本文ゲート（製品コードを変えると spec パスと README の記載が必須）が先にマージされた場合に備えて、本文に `README: 該当なし: lint 抑止コメントとテストのみで挙動を変えない` を入れる。spec パスはこの spec。

---

## 実装計画

### Phase 1（1 PR、順不同で可）

1. 付録 A・B・C を指定のパスに置く（付録のコードは spotless 整形済み。そのままコピーし、`./gradlew spotlessApply` で差が出たら出た方を正とする）。
2. 付録 D・G を適用し、`npm run lint` が通ることを確認する（13 か所のコメント行は付録 G の文言のまま）。
3. 付録 E・F を置く。`npx prettier --write` を当てる。
4. 検証の表の変異体を 1 つずつ入れて、落ちるテストを確認し、元に戻す（`git checkout -- <file>`。コメント行の変異体のあとはコメントを戻し忘れない）。
5. spec と索引を追加する。

---

## 検証

プロトタイプ（main `b49997b` の作業ツリー）で実測した結果。実装では同じ手順を再実行し、PR 本文の `反証テスト` 表に載せる。

| # | 変異体（違反の作り方） | 落ちるテスト |
|---|---|---|
| 1 | `HorizontalSeparationRequirements`: `|| headingDiff >= 360 - WAKE_HEADING_TOLERANCE_DEG` を削除 | `wakeTrailAcrossNorthLeaderOneFollowerThreeFiftyNineIsWake`、`wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides` |
| 2 | 同: `headingDiff <= WAKE_HEADING_TOLERANCE_DEG` を `<` に | `wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides` |
| 3 | 同: `headingDiff >= 360 - ...` を `>` に | `wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides` |
| 4 | `AtisController` の `@Valid @RequestBody` から `@Valid` を削除 | `everyRequestBodyParameterIsValidated` |
| 5 | `domain` のクラスに `import org.springframework.stereotype.Component;` | `domainDoesNotImportSpring` |
| 6 | `HorizontalSeparationRequirements` に `infrastructure.fix.MsaCatalog` の import | `domainAndApplicationDoNotAddInfrastructureOrInterfacesImports` |
| 7 | `HorizontalSeparationRequirements` に `import javax.annotation.processing.Generated;`（JDK 同梱なのでコンパイルは通る） | `noJavaxValidationServletAnnotationPersistenceImports`。なお `import javax.validation.Valid;` はクラスパスにないので、ルールより先にコンパイルで落ちる（fixture は `ruleFixturesProveEveryRuleCanFail`） |
| 8 | `LAYER_ALLOW_LIST` に、違反していないファイル（`domain/model/service/conflict/HorizontalSeparationRequirements.java`）を足す（陳腐化エントリ） | `domainAndApplicationDoNotAddInfrastructureOrInterfacesImports` |
| 9 | Backend README の `` `/simulation/speed` `` を `` `/simulation/speeed` `` に（GET 行） | `readmeEndpointTableMatchesSpringMappings`（`GET /simulation/speeed`） |
| 10 | `.eslintrc.json` から NUMINPUT のセレクタを削除 | `eslintNoNumberInput.test.ts` の 2 件（`reports a lowercase input with type=number`、`reports it when other attributes come first`） |
| 11 | 13 か所のうち 1 か所（`displayRangeSetting.tsx`）のコメントを削除 | `npm run lint`（`28:13 Error: <input type="number"> は…`） |
| 12 | 見出しとリストを `<div className="max-h-14 overflow-y-auto">` で包む（#162 N2 の形） | `selectedAircraftConflictsPanel.scroll.test.tsx` の 2 件（`no ancestor of the heading scrolls when the panel is rendered alone`、`inside the controller side panel only the panel root…`）。**既存の `selectedAircraftConflictsPanel.test.tsx` は 2 件とも緑のまま**（穴の確認） |
| 13 | 外側の `selected-aircraft-conflicts` div に `overflow-y-auto` | 同 2 件 |
| 14 | 外側の div に `style={{ overflowY: "auto" }}` | 同 2 件 |
| 15 | `ArchitectureRulesTest` fixture: `@Valid` なしの `@RequestBody` | `ruleFixturesProveEveryRuleCanFail`（ルール自身の確認） |
| 16 | `ReadmeApiTableTest` fixture: クエリ付きパスと `{callsign}` の正規化 | `parserFixtureProvesTheCheckCanFail` |
| 17 | `scrollsReason` の検出関数自体（`overflow-hidden` は対象外、`md:overflow-y-scroll` と inline は検出） | `the detector itself flags the wrapping mistake (self-check)` |

変異体 1–3 と 7・8 は、このプロトタイプで実際に入れて結果を確認した（4–6、9–14 も同様）。15–17 は fixture / 自己検査で、通常実行のたびに確認される。リーダー 359° / 後続 1° の逆向きは、変異体 1 でも緑のままのガードとして残す（もう一方の節が拾う）。

- [x] Backend フルテスト、Frontend フルテスト（上の完了条件のとおり）
- [x] 手動: なし（製品の挙動は変わらない）

---

## 未解決事項（Unresolved Questions）

- `javax` ルールは実質コンパイルと重なる。残すか（この spec は残す。依頼で指定されたため）、後で外すか。
- `<input type="number">` 13 か所の移行（`type="text"` + `inputMode` + `commit.ts`）は別 spec。理由コメントは移行まで残る。
- README-API を双方向にするには、README 側に「抜粋でない」宣言が要る。今回は見送り。
- STCA-SCROLL は他のパネル（警報一覧、長いフライトプラン）に広げるか。#162 r1 は STCA ペアだけだった。

---

## 付録 A: `Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ArchitectureRulesTest.java`（新規、全文）

````java
package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import org.junit.jupiter.api.Test;

/**
 * Static architecture rules over {@code src/main/java} (plain source scan; no Spring context).
 * Replaces prose rules about layering, javax and request validation.
 *
 * <p>Each rule is a pure function over {@code Map<relative path, source text>} so the same
 * function is run on the real tree (must be clean) and on in-memory fixtures (must report).
 * The two frozen allow-lists record violations that exist today; they may only shrink:
 * a stale entry (listed file no longer violates) fails the test too.
 */
class ArchitectureRulesTest {

    private static final Path MAIN_JAVA = Paths.get("src/main/java").toAbsolutePath().normalize();
    private static final String BASE = "jp/ac/tohoku/qse/takahashi/AtcSimulator/";

    /** domain/** and application/** files that import infrastructure or interfaces today (frozen). */
    static final Set<String> LAYER_ALLOW_LIST = Set.of(
            BASE + "domain/model/service/msaw/MsawDetector.java",
            BASE + "application/GetAllAircraftLocationsWithRiskUseCase.java",
            BASE + "application/AircraftFactory.java",
            BASE + "application/AtisService.java",
            BASE + "application/ConflictAlertService.java",
            BASE + "application/FlightPlanFromDtoConverter.java",
            BASE + "application/RouteSuggestionService.java",
            BASE + "application/ProcedureSpawnSupport.java");

    /** {@code @RequestBody} parameters without {@code @Valid} today (frozen): "<file>#<parameter type>". */
    static final Set<String> VALID_ALLOW_LIST = Set.of(
            BASE + "interfaces/api/CreateAircraftService.java#List<CreateAircraftDto>");

    private static final Pattern IMPORT_INFRA_OR_INTERFACES =
            Pattern.compile("(?m)^import\\s+(static\\s+)?jp\\.ac\\.tohoku\\.qse\\.takahashi\\.AtcSimulator\\.(infrastructure|interfaces)\\.");
    private static final Pattern IMPORT_SPRING = Pattern.compile("(?m)^import\\s+(static\\s+)?org\\.springframework\\.");
    private static final Pattern IMPORT_JAVAX =
            Pattern.compile("(?m)^import\\s+(static\\s+)?javax\\.(validation|servlet|annotation|persistence|transaction)\\.");
    private static final Pattern REQUEST_BODY = Pattern.compile("@RequestBody\\b");

    // ---- rules (pure) -----------------------------------------------------------------------

    /** domain/** must not import org.springframework.* . */
    static List<String> domainSpringImports(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (path.startsWith(BASE + "domain/") && IMPORT_SPRING.matcher(src).find()) {
                out.add(path);
            }
        });
        return out;
    }

    /** domain/** and application/** files importing infrastructure|interfaces, minus the allow-list. */
    static List<String> newLayerViolations(Map<String, String> files, Set<String> allowList) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            boolean inScope = path.startsWith(BASE + "domain/") || path.startsWith(BASE + "application/");
            if (inScope && IMPORT_INFRA_OR_INTERFACES.matcher(src).find() && !allowList.contains(path)) {
                out.add(path);
            }
        });
        return out;
    }

    /** Allow-listed layer entries that no longer violate (the list must shrink when code is fixed). */
    static List<String> staleLayerAllowEntries(Map<String, String> files, Set<String> allowList) {
        List<String> out = new ArrayList<>();
        for (String path : allowList) {
            String src = files.get(path);
            if (src == null || !IMPORT_INFRA_OR_INTERFACES.matcher(src).find()) {
                out.add(path);
            }
        }
        return out;
    }

    static List<String> javaxImports(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            if (IMPORT_JAVAX.matcher(src).find()) {
                out.add(path);
            }
        });
        return out;
    }

    /** Every @RequestBody parameter must also carry @Valid; returns "<file>#<parameter type>" for each miss. */
    static List<String> requestBodyWithoutValid(Map<String, String> files) {
        List<String> out = new ArrayList<>();
        files.forEach((path, src) -> {
            Matcher m = REQUEST_BODY.matcher(src);
            while (m.find()) {
                int start = Math.max(src.lastIndexOf('(', m.start()), src.lastIndexOf(',', m.start()));
                int endParen = src.indexOf(')', m.end());
                int endComma = src.indexOf(',', m.end());
                int end = endComma >= 0 && endComma < endParen && src.substring(m.end(), endComma).indexOf('<') < 0
                        ? endComma : endParen;
                String parameter = src.substring(start + 1, end).trim();
                if (!Pattern.compile("@Valid\\b").matcher(parameter).find()) {
                    String type = parameter.replaceAll("@\\w+(\\([^)]*\\))?\\s*", "").trim();
                    type = type.substring(0, type.lastIndexOf(' ') < 0 ? type.length() : type.lastIndexOf(' ')).trim();
                    out.add(path + "#" + type);
                }
            }
        });
        return out;
    }

    // ---- real tree --------------------------------------------------------------------------

    @Test
    void domainDoesNotImportSpring() throws IOException {
        assertThat(domainSpringImports(mainSources())).isEmpty();
    }

    @Test
    void domainAndApplicationDoNotAddInfrastructureOrInterfacesImports() throws IOException {
        Map<String, String> files = mainSources();
        assertThat(newLayerViolations(files, LAYER_ALLOW_LIST))
                .as("new domain/application -> infrastructure|interfaces import (do not extend the allow-list)")
                .isEmpty();
        assertThat(staleLayerAllowEntries(files, LAYER_ALLOW_LIST))
                .as("allow-list entry no longer violates: remove it from LAYER_ALLOW_LIST")
                .isEmpty();
    }

    @Test
    void noJavaxValidationServletAnnotationPersistenceImports() throws IOException {
        assertThat(javaxImports(mainSources())).isEmpty();
    }

    @Test
    void everyRequestBodyParameterIsValidated() throws IOException {
        List<String> missing = new ArrayList<>(requestBodyWithoutValid(mainSources()));
        List<String> unexpected = new ArrayList<>(missing);
        unexpected.removeAll(VALID_ALLOW_LIST);
        assertThat(unexpected).as("@RequestBody without @Valid").isEmpty();
        List<String> stale = new ArrayList<>(VALID_ALLOW_LIST);
        stale.removeAll(missing);
        assertThat(stale).as("VALID_ALLOW_LIST entry no longer needed").isEmpty();
    }

    // ---- fail-proof fixtures: each rule must report a constructed violation --------------------

    @Test
    void ruleFixturesProveEveryRuleCanFail() {
        String pkg = "package jp.ac.tohoku.qse.takahashi.AtcSimulator;\n";
        String imp = "import jp.ac.tohoku.qse.takahashi.AtcSimulator.";
        Map<String, String> bad = new TreeMap<>();
        bad.put(BASE + "domain/Spring.java", pkg + "import org.springframework.stereotype.Service;\nclass A {}\n");
        bad.put(BASE + "domain/Infra.java", pkg + imp + "infrastructure.fix.MsaCatalog;\nclass B {}\n");
        bad.put(BASE + "application/Dto.java", pkg + imp + "interfaces.dto.CreateAircraftDto;\nclass C {}\n");
        bad.put(BASE + "shared/Javax.java", pkg + "import javax.validation.Valid;\nclass D {}\n");
        bad.put(BASE + "interfaces/api/NoValid.java", pkg
                + "class E { void f(@RequestBody Foo foo) {} void g(@RequestBody @Valid Bar bar, int x) {}"
                + " void h(@Valid @RequestBody Baz baz) {} }\n");

        assertThat(domainSpringImports(bad)).containsExactly(BASE + "domain/Spring.java");
        assertThat(newLayerViolations(bad, Set.of()))
                .containsExactlyInAnyOrder(BASE + "domain/Infra.java", BASE + "application/Dto.java");
        assertThat(newLayerViolations(bad, Set.of(BASE + "domain/Infra.java")))
                .containsExactly(BASE + "application/Dto.java");
        assertThat(staleLayerAllowEntries(bad, Set.of(BASE + "domain/Spring.java", BASE + "domain/Gone.java")))
                .containsExactlyInAnyOrder(BASE + "domain/Spring.java", BASE + "domain/Gone.java");
        assertThat(javaxImports(bad)).containsExactly(BASE + "shared/Javax.java");
        assertThat(requestBodyWithoutValid(bad)).containsExactly(BASE + "interfaces/api/NoValid.java#Foo");
    }

    // ---- helpers ----------------------------------------------------------------------------

    private static Map<String, String> mainSources() throws IOException {
        Map<String, String> files = new TreeMap<>();
        try (Stream<Path> walk = Files.walk(MAIN_JAVA)) {
            for (Path p : (Iterable<Path>) walk.filter(f -> f.toString().endsWith(".java"))::iterator) {
                files.put(MAIN_JAVA.relativize(p).toString().replace('\\', '/'), Files.readString(p, StandardCharsets.UTF_8));
            }
        }
        assertThat(files).as("source scan must find the production tree").hasSizeGreaterThan(100);
        return files;
    }
}
````

## 付録 B: `Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/ReadmeApiTableTest.java`（新規、全文）

````java
package jp.ac.tohoku.qse.takahashi.AtcSimulator;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Every endpoint row in the Backend README table ({@code | METHOD | `/path` | ... |}) must exist in the
 * Spring request mappings (one direction on purpose: the README table is a curated subset).
 * Path variable names and query strings are normalized away.
 */
@SpringBootTest
class ReadmeApiTableTest {

    private static final Path README = Paths.get("README.md").toAbsolutePath().normalize();
    private static final Pattern ROW =
            Pattern.compile("(?m)^\\|\\s*(GET|POST|PUT|DELETE|PATCH)\\s*\\|\\s*`([^`]+)`\\s*\\|");

    @Autowired
    private RequestMappingHandlerMapping handlerMapping;

    static Set<String> documentedEndpoints(String markdown) {
        Set<String> out = new TreeSet<>();
        Matcher m = ROW.matcher(markdown);
        while (m.find()) {
            out.add(m.group(1) + " " + normalize(m.group(2)));
        }
        return out;
    }

    static String normalize(String path) {
        int q = path.indexOf('?');
        String p = q >= 0 ? path.substring(0, q) : path;
        return p.replaceAll("\\{[^}/]+}", "{}");
    }

    @Test
    void readmeEndpointTableMatchesSpringMappings() throws IOException {
        Set<String> actual = new TreeSet<>();
        for (RequestMappingInfo info : handlerMapping.getHandlerMethods().keySet()) {
            for (String pattern : info.getPatternValues()) {
                for (var method : info.getMethodsCondition().getMethods()) {
                    actual.add(method.name() + " " + normalize(pattern));
                }
            }
        }
        Set<String> documented = documentedEndpoints(Files.readString(README, StandardCharsets.UTF_8));
        assertThat(documented).as("README endpoint table must be found (rows parsed)").hasSizeGreaterThanOrEqualTo(15);
        List<String> missing = new ArrayList<>(documented);
        missing.removeAll(actual);
        assertThat(missing).as("README documents endpoints that Spring does not map").isEmpty();
    }

    @Test
    void parserFixtureProvesTheCheckCanFail() {
        String md = "| GET | `/api/procedures?airport=RJTT` | x |\n| POST | `/api/aircraft/{callsign}/hold` | y |\n| not | a row |\n";
        assertThat(documentedEndpoints(md))
                .containsExactly("GET /api/procedures", "POST /api/aircraft/{}/hold");
        assertThat(normalize("/api/atis/{airportIcao}")).isEqualTo("/api/atis/{}");
    }
}
````

## 付録 C: `HorizontalSeparationRequirementsTest.java`（差分）

````diff
diff --git a/Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/domain/model/service/conflict/HorizontalSeparationRequirementsTest.java b/Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/domain/model/service/conflict/HorizontalSeparationRequirementsTest.java
index d4f1e84..26966f5 100644
--- a/Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/domain/model/service/conflict/HorizontalSeparationRequirementsTest.java
+++ b/Backend/src/test/java/jp/ac/tohoku/qse/takahashi/AtcSimulator/domain/model/service/conflict/HorizontalSeparationRequirementsTest.java
@@ -94,6 +94,50 @@ class HorizontalSeparationRequirementsTest {
         assertEquals(WakeTurbulenceCategory.MEDIUM, applied.wakeFollowerCategory());
     }
 
+    // --- WAKE heading tolerance, including the 0/360 wrap -------------------------------------
+    // Leader flies north from (35.55, 139.78); follower sits 4 NM due south of it (relative bearing 180).
+    private static final double WAKE_LEADER_LAT = 35.55;
+    private static final double WAKE_LEADER_LON = 139.78;
+    private static final double WAKE_FOLLOWER_LAT = WAKE_LEADER_LAT - 4.0 / 60.0;
+
+    private static AppliedHorizontalSeparation resolveNorthboundTrail(double leaderHeading, double followerHeading) {
+        AircraftBase leader = aircraftAt(WAKE_LEADER_LAT, WAKE_LEADER_LON, "B787", leaderHeading);
+        AircraftBase follower = aircraftAt(WAKE_FOLLOWER_LAT, WAKE_LEADER_LON, "B738", followerHeading);
+        return HorizontalSeparationRequirements.resolve(leader, follower);
+    }
+
+    private static void assertWakeHeavyMedium(AppliedHorizontalSeparation applied) {
+        assertEquals(HorizontalMinimumKind.WAKE, applied.kind());
+        assertEquals(5.0, applied.requiredNm(), 0.01);
+        assertEquals(WakeTurbulenceCategory.HEAVY, applied.wakeLeaderCategory());
+        assertEquals(WakeTurbulenceCategory.MEDIUM, applied.wakeFollowerCategory());
+    }
+
+    private static void assertNoWake(AppliedHorizontalSeparation applied) {
+        assertEquals(HorizontalMinimumKind.TERMINAL, applied.kind());
+        assertEquals(3.0, applied.requiredNm(), 0.01);
+        assertNull(applied.wakeLeaderCategory());
+    }
+
+    @Test
+    void wakeTrailAcrossNorthLeaderOneFollowerThreeFiftyNineIsWake() {
+        // |359 - 1| normalizes to 358, which is within 30 deg of the track only through the 360 wrap.
+        assertWakeHeavyMedium(resolveNorthboundTrail(1.0, 359.0));
+    }
+
+    @Test
+    void wakeTrailAcrossNorthLeaderThreeFiftyNineFollowerOneIsWake() {
+        assertWakeHeavyMedium(resolveNorthboundTrail(359.0, 1.0));
+    }
+
+    @Test
+    void wakeHeadingToleranceIsInclusiveAtThirtyDegreesBothSides() {
+        assertWakeHeavyMedium(resolveNorthboundTrail(0.0, 30.0));
+        assertWakeHeavyMedium(resolveNorthboundTrail(0.0, 330.0));
+        assertNoWake(resolveNorthboundTrail(0.0, 30.5));
+        assertNoWake(resolveNorthboundTrail(0.0, 329.5));
+    }
+
     private static AircraftBase aircraftAt(double lat, double lon, String type, double heading) {
         var characteristics = new AircraftCharacteristics(3.0, 3.0, 1640.0, 500.0, 140.0, 42000.0, 0.0,
                 AircraftCharacteristics.AircraftCategory.COMMERCIAL_PASSENGER);
````

## 付録 D: `Frontend/.eslintrc.json`（差分）

````diff
diff --git a/Frontend/.eslintrc.json b/Frontend/.eslintrc.json
index 74218c7..ae53479 100644
--- a/Frontend/.eslintrc.json
+++ b/Frontend/.eslintrc.json
@@ -21,6 +21,10 @@
       {
         "selector": "CallExpression[callee.property.name='toFixed'][arguments.0.value=0]",
         "message": "整数表示は `formatDisplayWholeNumber` を使う（`(-1.5).toFixed(0)` は `-2`、`(-0.4).toFixed(0)` は `-0`）"
+      },
+      {
+        "selector": "JSXOpeningElement[name.name='input'] > JSXAttribute[name.name='type'][value.value='number']",
+        "message": "`<input type=\"number\">` は `1e`/`abc` を空文字にし、`0x10` を `010` に変える。`type=\"text\"` + `inputMode` + `Frontend/test-utils/commit.ts` の確定経路を使う。やむを得ない場合は `// eslint-disable-next-line no-restricted-syntax -- <理由>`"
       }
     ]
   },
````

## 付録 E: `Frontend/test-utils/eslintNoNumberInput.test.ts`（新規、全文）

````ts
/**
 * @jest-environment node
 *
 * Proves the committed ESLint config bans `<input type="number">` (and that the escape hatch works).
 * Reads the real rule entries from `.eslintrc.json`, so removing or weakening the selector fails here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

// `eslint` ships no types and `@types/eslint` is not a dependency, so keep a minimal local shape.
type LintMessage = { ruleId: string | null; message: string };
type LinterLike = {
  defineParser(name: string, parser: unknown): void;
  verify(
    source: string,
    config: unknown,
    options: { filename: string }
  ): LintMessage[];
};
/* eslint-disable @typescript-eslint/no-require-imports */
const { Linter } = require("eslint") as { Linter: new () => LinterLike };
const tsParser: unknown = require("@typescript-eslint/parser");
/* eslint-enable @typescript-eslint/no-require-imports */

type RestrictedEntry = { selector: string; message: string };

const config = JSON.parse(
  readFileSync(path.join(__dirname, "..", ".eslintrc.json"), "utf8")
) as { rules: Record<string, unknown[]> };
const restricted = (config.rules["no-restricted-syntax"]?.slice(1) ??
  []) as RestrictedEntry[];

function lint(source: string): LintMessage[] {
  const linter = new Linter();
  linter.defineParser("ts", tsParser);
  return linter.verify(
    source,
    {
      parser: "ts",
      parserOptions: { ecmaFeatures: { jsx: true }, sourceType: "module" },
      rules: { "no-restricted-syntax": ["error", ...restricted] },
    },
    { filename: "components/example.tsx" }
  );
}

describe("eslint: no <input type=number>", () => {
  it("reports a lowercase input with type=number", () => {
    const messages = lint(
      `export const A = () => <input type="number" value={1} />;`
    );
    expect(messages).toHaveLength(1);
    expect(messages[0]?.ruleId).toBe("no-restricted-syntax");
    expect(messages[0]?.message).toMatch(/type="number"/);
  });

  it("reports it when other attributes come first", () => {
    const messages = lint(
      `export const A = () => <input id="x" step={100} type="number" />;`
    );
    expect(messages).toHaveLength(1);
  });

  it("allows text inputs and unrelated type attributes", () => {
    expect(
      lint(`export const A = () => <input type="text" inputMode="numeric" />;`)
    ).toHaveLength(0);
    expect(
      lint(`export const A = () => <button type="submit">x</button>;`)
    ).toHaveLength(0);
  });

  it("honors a justified eslint-disable-next-line", () => {
    const source = [
      "export const A = () => (",
      "  <input",
      "    // eslint-disable-next-line no-restricted-syntax -- reason",
      '    type="number"',
      "  />",
      ");",
    ].join("\n");
    expect(lint(source)).toHaveLength(0);
  });
});
````

## 付録 F: `Frontend/components/selectedAircraftConflictsPanel.scroll.test.tsx`（新規、全文）

````tsx
"use client";

import React, { useEffect } from "react";
import { render, screen } from "@testing-library/react";
import SelectedAircraftConflictsPanel from "./selectedAircraftConflictsPanel";
import ControllerSidePanel from "./controllerSidePanel";
import {
  SelectedAircraftProvider,
  useSelectedAircraft,
} from "@/context/selectedAircraftContext";
import * as conflictApi from "@/utility/api/conflict";
import type { ConflictAlertDto } from "@/utility/api/conflict";

jest.mock("@/utility/api/conflict", () => {
  const actual = jest.requireActual<typeof import("@/utility/api/conflict")>(
    "@/utility/api/conflict"
  );
  return { ...actual, fetchAircraftConflicts: jest.fn() };
});

// Siblings of the conflicts panel inside ControllerSidePanel are irrelevant here.
jest.mock("@/components/selectedCallsignDisplay", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/flightPlanDisplay", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/instructionMemo", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/routeInfoDisplaySetting", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/radarViewSetting", () => ({
  __esModule: true,
  default: () => <div />,
}));
jest.mock("@/components/dataBlockDisplaySetting", () => ({
  __esModule: true,
  default: () => <div />,
}));

function SetCallsign({ callsign }: { callsign: string }) {
  const { setCallsign } = useSelectedAircraft();
  useEffect(() => {
    setCallsign(callsign);
  }, [callsign, setCallsign]);
  return null;
}

const pair = (other: string): ConflictAlertDto => ({
  callsignA: "ANA601",
  callsignB: other,
  riskLevel: 72,
  alertLevel: "RED_CONFLICT",
  timeToClosest: 30,
  closestHorizontalDistance: 2.5,
  closestVerticalDistance: 400,
  conflictPredicted: true,
  currentSeparationViolation: false,
  currentHorizontalDistance: 5.0,
  currentVerticalDistance: 1200,
  requiredHorizontalSeparationNm: 3.0,
  horizontalMinimumKind: "TERMINAL",
});

/** Tailwind (incl. variant-prefixed) or inline-style rules that make an element a scroll container. */
const SCROLL_CLASS = /^(?:[\w[\]-]+:)*overflow(?:-[xy])?-(?:auto|scroll)$/;

function scrollsReason(el: Element): string | null {
  const token = (el.getAttribute("class") ?? "")
    .split(/\s+/)
    .find((t) => SCROLL_CLASS.test(t));
  if (token) return `class "${token}"`;
  const style = (el as HTMLElement).style;
  for (const prop of ["overflow", "overflowX", "overflowY"] as const) {
    if (/^(auto|scroll)$/.test(style[prop]))
      return `style ${prop}:${style[prop]}`;
  }
  return null;
}

/** Ancestors of `from` (inclusive) up to, but excluding, `stopAt` (default: document.body's parent). */
function scrollingAncestors(from: Element, stopAt: Element | null): string[] {
  const hits: string[] = [];
  for (
    let el: Element | null = from;
    el && el !== stopAt && el !== document.documentElement;
    el = el.parentElement
  ) {
    const reason = scrollsReason(el);
    if (reason) {
      hits.push(
        `<${el.tagName.toLowerCase()} data-testid="${el.getAttribute("data-testid") ?? ""}"> ${reason}`
      );
    }
  }
  return hits;
}

describe("STCA pairs (selected) heading must never sit inside a scroll container", () => {
  beforeEach(() => {
    (conflictApi.fetchAircraftConflicts as jest.Mock).mockResolvedValue([
      pair("SKY605"),
      pair("JAL202"),
      pair("ANA404"),
    ]);
  });

  it("no ancestor of the heading scrolls when the panel is rendered alone", async () => {
    render(
      <SelectedAircraftProvider>
        <SetCallsign callsign="ANA601" />
        <SelectedAircraftConflictsPanel />
      </SelectedAircraftProvider>
    );
    const heading = await screen.findByTestId(
      "selected-aircraft-conflicts-heading"
    );
    expect(heading.textContent).toMatch(/^STCA pairs \(selected\) · 3$/);
    expect(scrollingAncestors(heading, null)).toEqual([]);
  });

  it("inside the controller side panel only the panel root scrolls, never anything between it and the heading", async () => {
    render(
      <SelectedAircraftProvider>
        <SetCallsign callsign="ANA601" />
        <ControllerSidePanel />
      </SelectedAircraftProvider>
    );
    const heading = await screen.findByTestId(
      "selected-aircraft-conflicts-heading"
    );
    const root = screen.getByTestId("controller-side-panel");
    expect(root.contains(heading)).toBe(true);
    expect(scrollsReason(root)).not.toBeNull(); // the one allowed scroller
    expect(scrollingAncestors(heading, root)).toEqual([]);
  });

  it("the detector itself flags the wrapping mistake (self-check)", () => {
    const wrapper = document.createElement("div");
    wrapper.className = "max-h-14 overflow-y-auto";
    const heading = document.createElement("div");
    wrapper.appendChild(heading);
    document.body.appendChild(wrapper);
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.className = "md:overflow-y-scroll";
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.className = "";
    wrapper.style.overflowY = "auto";
    expect(scrollingAncestors(heading, null)).toHaveLength(1);
    wrapper.style.overflowY = "";
    wrapper.className = "overflow-hidden";
    expect(scrollingAncestors(heading, null)).toHaveLength(0);
    wrapper.remove();
  });
});
````

## 付録 G: `<input type="number">` 13 か所への理由つき抑止コメント（差分）

````diff
diff --git a/Frontend/components/displayRangeSetting.tsx b/Frontend/components/displayRangeSetting.tsx
index fbc384b..7a91a53 100644
--- a/Frontend/components/displayRangeSetting.tsx
+++ b/Frontend/components/displayRangeSetting.tsx
@@ -25,6 +25,7 @@ const DisplayRangeSetting = ({ embedded = false }: { embedded?: boolean }) => {
         </label>
         <div className="flex items-center space-x-2">
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Range field with min/max; handleRangeChange parses and clamps the value
             type="number"
             id="displayRange"
             value={displayRange.range}
diff --git a/Frontend/components/flightPlanControl.tsx b/Frontend/components/flightPlanControl.tsx
index 4a541c7..0076e0f 100644
--- a/Frontend/components/flightPlanControl.tsx
+++ b/Frontend/components/flightPlanControl.tsx
@@ -135,6 +135,7 @@ const FlightPlanControl: React.FC = () => {
           GO AROUND (runway heading climb)
         </div>
         <input
+          // eslint-disable-next-line no-restricted-syntax -- Climb altitude: ATC_ALTITUDE_STEP_FT step/min and arrow keys are wanted; value is validated on submit
           type="number"
           step={ATC_ALTITUDE_STEP_FT}
           min={0}
@@ -195,6 +196,7 @@ const FlightPlanControl: React.FC = () => {
           DEPART (initial climb from physical threshold; no taxi)
         </div>
         <input
+          // eslint-disable-next-line no-restricted-syntax -- Departure climb altitude: ATC_ALTITUDE_STEP_FT step/min and arrow keys are wanted; value is validated on submit
           type="number"
           step={ATC_ALTITUDE_STEP_FT}
           min={0}
diff --git a/Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx b/Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx
index 9295865..f9aeb12 100644
--- a/Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx
+++ b/Frontend/components/flight-plan-setup/AircraftRouteEditor.tsx
@@ -384,6 +384,7 @@ export function AircraftRouteEditor({
             Cruise altitude (ft)
           </span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Cruise altitude: 100 ft step and arrow keys; rejected drafts are pinned in AircraftRouteEditor.test.tsx
             type="number"
             step={ATC_ALTITUDE_STEP_FT}
             min={0}
@@ -407,6 +408,7 @@ export function AircraftRouteEditor({
             Cruise speed (kt)
           </span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Cruise speed: commits on blur through commitCruiseField (accept and reject paths tested)
             type="number"
             value={cruiseSpdText}
             onChange={(event) => setCruiseSpdText(event.target.value)}
diff --git a/Frontend/components/flight-plan-setup/InitialPositionEditor.tsx b/Frontend/components/flight-plan-setup/InitialPositionEditor.tsx
index be6ded4..1cda1eb 100644
--- a/Frontend/components/flight-plan-setup/InitialPositionEditor.tsx
+++ b/Frontend/components/flight-plan-setup/InitialPositionEditor.tsx
@@ -86,6 +86,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">Lat</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={lat}
             onChange={(e) => setLat(e.target.value)}
@@ -97,6 +98,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">Lon</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={lon}
             onChange={(e) => setLon(e.target.value)}
@@ -108,6 +110,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">Alt (ft)</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={altitude}
             onChange={(e) => setAltitude(e.target.value)}
@@ -118,6 +121,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">Hdg</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={heading}
             onChange={(e) => setHeading(e.target.value)}
@@ -130,6 +134,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">GS (kt)</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={groundSpeed}
             onChange={(e) => setGroundSpeed(e.target.value)}
@@ -140,6 +145,7 @@ export function InitialPositionEditor({
         <label>
           <span className="mb-1 block text-xs text-[#6b6256]">VS</span>
           <input
+            // eslint-disable-next-line no-restricted-syntax -- Initial position field: commits on blur through applyField (accept and reject paths tested)
             type="number"
             value={verticalSpeed}
             onChange={(e) => setVerticalSpeed(e.target.value)}
diff --git a/Frontend/components/flight-plan-setup/OdGroupSection.tsx b/Frontend/components/flight-plan-setup/OdGroupSection.tsx
index 3fc202a..ddd294b 100644
--- a/Frontend/components/flight-plan-setup/OdGroupSection.tsx
+++ b/Frontend/components/flight-plan-setup/OdGroupSection.tsx
@@ -244,6 +244,7 @@ export function OdGroupSection({
                          focus:outline-none focus:border-atc-accent"
             />
             <input
+              // eslint-disable-next-line no-restricted-syntax -- Group cruise altitude: 100 ft step and arrow keys; rejected drafts are pinned in OdGroupSection.test.tsx
               type="number"
               step={ATC_ALTITUDE_STEP_FT}
               min={0}
@@ -259,6 +260,7 @@ export function OdGroupSection({
               aria-label="Group cruise altitude (ft)"
             />
             <input
+              // eslint-disable-next-line no-restricted-syntax -- Group cruise speed: value is validated before the group is applied
               type="number"
               value={cruiseSpd}
               onChange={(e) => setCruiseSpd(Number(e.target.value))}
````

