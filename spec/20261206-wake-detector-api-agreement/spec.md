# 検出器と API の適用間隔を一致させ、WAKE を再現できるシナリオを置く

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-12-06
- **関連**: [spec/20261129-separation-minimum-indication/spec.md](../20261129-separation-minimum-indication/spec.md)、[spec/20261017-terminal-separation-wake/spec.md](../20261017-terminal-separation-wake/spec.md)、[spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- **リポジトリ配置**: `spec/20261206-wake-detector-api-agreement/spec.md`
- **前提 main**: `1fecee6`（#163 MSAW heading-aligned corridor マージ後）。下記の行番号と API 形はこの commit のもの。
- **API / 表の数値**: 変えない（3 / 5 NM 基数、ウェイク表、暫定サイト 40 NM、後続幾何、加算フィールド名、既定到着／出発サンプル）。
- **範囲**: Backend（Uranus）と README / spec / `Backend/docs/test-data/`。**Frontend の製品コードは変えない**（とくに #162 が触る Controller 右パネル一式、`Frontend/data/`、ランディングのサンプルボタン）。本スライスは MSAW 進入廊の選択識別子を **spec 本文にも書かない**（静的許可リストの更新は不要）。

## 概要

水平間隔の適用値は `HorizontalSeparationRequirements.resolve` が決め、`ConflictDetector.calculateConflictRisk`（main `:125–144`）はそれを 1 回だけ取り、危険度・予測違反・現在隔離欠如と `RiskAssessment` に同じ `applied` を渡している。`ConflictAlertService.toDto`（`:181–199`）もその `applied` を返す。一方、#152 の検出器変異 D1（検出器がリスク計算と DTO に別の海里を渡す）は、当時のテストでは生き残り、**検出器→DTO の一致を固定するテストは main `1fecee6` にも無い**。既定到着サンプルも、t = 0 では `WAKE` が出ない（H と M が同じ水平位置でも垂直 4,000 ft）。研究者は画面や API で `req 5.0 NM WAKE H-M` を、再現手順なしでは見られない。

本スライスは、(1) 検出器がリスク判定と DTO に **同じ** `AppliedHorizontalSeparation` を使うことをテストで固定し、(2) `Backend/docs/test-data/` に、既存の `POST /api/scenario/load`（または画面の既存「LOAD SCENARIO JSON FILE」）で読める **H の直後の M** シナリオを置き、README に再現手順を書く。表の切替や Frontend はしない。1 PR。

## 背景・課題

### 現状（main `1fecee6`、コードで確認）

- `ConflictDetector.calculateConflictRisk` は `var applied = HorizontalSeparationRequirements.resolve(...)` のあと、`minHorizontalNm = applied.requiredNm()` を `assessRiskLevel` / `predictSeparationViolation` / `isCurrentSeparationViolation` に渡し、コンストラクタにも同じ `applied` を渡す。実装はすでに単一源である。
- `isCurrentSeparationViolation`（`:410–414`）は `currentHorizontalNm < minHorizontalNm` かつ `currentVerticalFt < MINIMUM_VERTICAL_SEPARATION`（排他の未満）。
- ウェイク後続の条件（`HorizontalSeparationRequirements`）: 水平 **15.0 NM 以下**（`>` で除外）、垂直 **1,000 ft 以下**（`>` で除外）、リーダーから後続への相対方位 **135–225°**、針路差 **30.0° 以内**（一周回り込みあり）。ウェイク海里が基数より **大きいときだけ** kind は `WAKE`。したがってターミナル外の H–M（表 5、基数 5）は kind が `ENROUTE` のままになる。
- `ConflictAlertService.toDto` は `/api/conflict/all` / `filtered` / `critical` / `violations` / `aircraft/{callsign}` が共有する。`ConflictAlertServiceTest` は手で組んだ `AppliedHorizontalSeparation` の射影を見るだけで、検出器の `resolve` 結果との一致は見ていない。
- `ControlAircraftDto` の IAS `@Min(1) @Max(600)` と IAS 0 の 400 テストは既にある。速度ポーリングのタイムアウトは Frontend。どちらも本スライスの対象外。
- 既定到着サンプル（`Backend/docs/test-data/quickstart-arrival-sample.json`）: `JAL202`（B777, H, 12,000 ft）と `ANA404`（A320, M, 16,000 ft）は初期水平位置が同じだが垂直差 4,000 ft のため、t = 0 ではウェイク後続にならない。

### 一次資料（間隔の根拠）

数値は訓練用の近似であり、公式の管制間隔・STCA・RECAT-JP の代替ではない。本スライスは表を変えず、既存実装の一致と再現だけを扱う。出典は [20261129-separation-minimum-indication](../20261129-separation-minimum-indication/spec.md) と同じ。

- **ICAO Doc 4444 (PANS-ATM) 第 16 版、Amendment 12**（適用 2024-11-28）。本文は有償（[ICAO Store](https://store.icao.int/)）。8.7.3 系: 監視に基づく水平間隔の基本は 5 NM、当局が認めれば 3 NM まで縮小可。距離ベースの後方乱気流表（通例 8.7.3.5 / 適用 8.7.3.7）は公開二次資料と一致する: J–H 5 / J–M 7 / J–L 8 / H–H 4 / H–M 5 / H–L 6 / M–L 5。改正後本文の引用: ICAO SAIOSEACG/4 IP/03（2025-03）。概要と表の二次確認: [SKYbrary — ICAO Wake Turbulence Category](https://skybrary.aero/articles/icao-wake-turbulence-category)、[SKYbrary — Wake Vortex Turbulence](https://skybrary.aero/articles/wake-vortex-turbulence)。
- **FAA Order JO 7110.65** **5-5-4** TERMINAL（単一センサ ASR）: アンテナから 40 miles 未満は 3 miles、以上は 5 miles。ウェイクは別項で、FAA の重量区分は採用しない。[公式 HTML Chapter 5 Section 5](https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_5.html)。
- **日本**: 根拠は管制方式基準。現行全文の公式 HTML は未取得。AIP Japan ENR 1.6 の公式 PDF も一次引用できる形では未取得。ポータル: [AIS JAPAN](https://aisjapan.mlit.go.jp/)。二次資料（学科解説、松田 2018/2021）はターミナル 3 NM・航空路 5 NM、後方乱気流が必要なときはそちらの海里、と一致する。RECAT-JP（A–G）は後続であり本 PR では切り替えない（ALPA Japan 技術情報 45-T01、2021-08; [JAPA E-journal 2020-006](https://www.japa.or.jp/); JAXA「日本の RECAT 導入」、2020-06）。

Horus の後続幾何（15 NM・1,000 ft・針路 30°・相対方位 135–225°）は、公示の「同一滑走路 / 760 m 未満の平行 / 直後横断」までは再現しない訓練近似である。本スライスでも幾何は変えない。

### 課題（Problem Statement）

- 検出器と API が同じ適用海里・kind・カテゴリを使うことを、テストが固定していない。D1 型のずれ（リスクは 5.0 で判定し DTO は `TERMINAL` 3.0、またはその逆）が再発しても、既存テストは通りうる。
- 既定サンプルでは `WAKE` が見えない。#152 の再現はアドホックなカスタム配置に依存し、リポジトリに残るロード用 JSON が無い。
- 境界（ちょうど 5.0 NM、垂直ちょうど 1,000 ft、15 NM、針路 30°、サイト 40 NM で H–M が `WAKE` にならないこと）が、検出器＋API の経路でピン留めされていない。

### なぜ今か（Motivation）

優先 2（ターミナルレーダー能力の不足を、一次資料付きで埋める）のうち、間隔ドメインは実装済みだが、研究者が `WAKE` を再現できない。優先 1 にも少し効く（既存のシナリオロードだけで第一サンプルの次にウェイクを見られる。新しい Frontend ボタンは足さない）。#161 と #163 で MSAW を 2 本続けたあとなので、重複条件の整理のような第三の MSAW スライスは選ばない。IAS 1–600 のサーバ検証は DTO と IAS 0 テストが既にあり、STAR / TOD は運動モデルが大きく #147 の教訓がある。速度ポーリングは Frontend で #162 と重なりうる。本スライスは Backend＋docs に閉じ、1 人のクラウドエージェントが完了できる。

---

## 方針

### 決定方針（Decision）

1. **単一の `resolve` 結果を固定する。** `calculateConflictRisk` は、危険度・予測違反・現在隔離欠如・`RiskAssessment` の保持値に、同じ `AppliedHorizontalSeparation`（`requiredNm` / `kind` / ウェイクカテゴリ）を使う。実装がすでにそうならコードは変えない。テストが、DTO の値と検出器の判定が食い違う変異を落とす（自己チェック 26）。
2. **再現用シナリオを Backend の docs に置く。** `Backend/docs/test-data/wake-heavy-medium-intrail.json`（名称はこのままでよい）。暫定サイト（35.5494 N, 139.7798 E）から 40 NM **以内**に、東向き（針路 090）の先行 B787（H）と、測地水平が **3.0 NM 超 5.0 NM 未満**（目標 4.2 NM）で同針路・同高度の後続 B738（M）を置く。垂直差 0。`POST /api/scenario/load` の直後（シミュレーション未開始でよい）に、`GET /api/conflict/all`・`/violations`・`/aircraft/{後続コールサイン}` がすべて `requiredHorizontalSeparationNm = 5.0`、`horizontalMinimumKind = WAKE`、`wakeLeaderCategory = H`、`wakeFollowerCategory = M`、`currentSeparationViolation = true` を返す。経度差の手計算ではなく、テストは `GeodeticUtils.calculateHorizontalDistance` で 3–5 NM に入っていることを先に assert する。
3. **既定サンプルは変えない。** 到着・出発・open-vector のクイックスタート JSON（Backend と Frontend の両方）と、ランディングの START WITH SAMPLE は触らない。
4. **Frontend は変えない。** Controller 右パネル、STCA 行の書式、`Frontend/data/` は対象外。研究者は既存の「LOAD SCENARIO JSON FILE」または curl で 2 の JSON を読む。画面確認は必須にしない（#162 とファイルが重ならないようにするため）。
5. **表・幾何・サイトは変えない。** RECAT-JP、2.5 NM ファイナル、時間ベースウェイク、公式「同一滑走路」条件への拡張は後続。
6. **MSAW と指示 IAS は触らない。**

### 代替案とトレードオフ（Alternatives considered）

| 案 | 採用しない理由 |
|---|---|
| 既定到着サンプルに H–M 後続を埋め込む | 第一シナリオの見え方が変わり、既存の「t = 0 で WAKE が無い」前提と STCA パネル高さ（#162）を動かす。別 JSON のほうが安全。 |
| Frontend に「WAKE サンプル」ボタンを足す | #162 のランディング／パネル周辺と重なりうる。既存ロードで足りる。 |
| RECAT-JP（A–G）へ切り替える | 翼幅・重量カタログと 7×7 表が要り、1 PR を超える。 |
| MSAW の重複条件整理 | 利用者に見えず、MSAW が 3 本連続になる。 |
| IAS 1 / 600 / 601 のバリデーションテストだけ | サーバ検証は既に `@Valid` と IAS 0 テストがある。境界テストの追加だけでは優先 2 の不足を埋めない。 |

### 受容する制約

- 既定サンプルのままでは `WAKE` は出ない（再現 JSON が必要、と README に書く）。
- ターミナル外の H–M は表が 5 で基数も 5 のため kind は `ENROUTE`（仕様どおり）。再現 JSON は必ずサイト 40 NM 以内に置く。
- Frontend を変えないので、本 PR の完了条件にブラウザスクリーンショットは含めない。

---

## 完成条件（Completion Criteria）

1. **検出器と resolve の一致。** `ConflictDetector.calculateConflictRisk` が返す `getAppliedHorizontalSeparation()` は、同じ 2 機に対する `HorizontalSeparationRequirements.resolve` と、`requiredNm` / `kind` / リーダー・後続カテゴリが一致する。危険度・予測フラグ・`isCurrentSeparationViolation` は、その `requiredNm` を使ったときと同じ結果になる。
2. **API がその値を返す。** 再現シナリオを `POST /api/scenario/load` した直後、次の 3 エンドポイントが **同じ** 適用フィールドを返す: `GET /api/conflict/all`、`GET /api/conflict/violations`、`GET /api/conflict/aircraft/{後続コールサイン}`。値は `5.0` / `WAKE` / `H` / `M`、`currentSeparationViolation = true`。kind とカテゴリまで assert する（「TERMINAL ではない」だけでは不可。自己チェック 24・26）。
3. **変異が落ちる（自己チェック 26）。** 次のいずれかを検出器または DTO 側でやると、新しいテストが失敗する: (a) `RiskAssessment` に渡す `applied` だけを `TERMINAL` 3.0 にし、判定用 `minHorizontalNm` は 5.0 のままにする、(b) 判定は 5.0 のまま DTO だけ 3.0 / `TERMINAL` を返す、(c) `/all` だけ正しく、`/violations` または `/aircraft/{callsign}` の射影を変える。既存の手組み `ConflictAlertServiceTest` だけでは不足。
4. **境界と通常運用の非退行**（下表 B / N）。ちょうど 5.0 NM、垂直 1,000 ft、後続 15.0 NM、針路 30.0°、サイト 40 NM の H–M kind、既定到着サンプル t = 0、M–M の 3 NM 違反、同一速度並行（TCPA = ∞）の現在違反（#153）を含む。
5. **再現 JSON とドキュメント。** `Backend/docs/test-data/wake-heavy-medium-intrail.json` を追加する。ルート `README.md` と `Backend/README.md` に、ロード手順と期待する API フィールド、訓練用近似である旨、既定サンプルでは `WAKE` が出ない旨を書く。`spec/spec.md`（またはギャップ台帳 / `20261129-separation-minimum-indication`）から本 spec へリンクする。
6. **触れないもの。** Frontend 製品コード、`Frontend/data/`、既定クイックスタート JSON、ウェイク表の数値、40 NM サイト、後続幾何定数、MSAW、RECAT-JP。`git diff --stat` で確認する。
7. **ビルド。** `./gradlew spotlessCheck test` が通る。

### 静的許可リスト

本スライスは MSAW 進入廊の選択関数名を **spec・テスト・製品コードのいずれにも新たに書かない**。Backend / Frontend の静的許可リストは更新しない（名前を 1 箇所でも足すと、許可リスト側の追加が必要になる）。

### 試験表（自己チェック 24–26）

自己チェック 25（「スクロールなしで収まる」の計測）は本 Backend スライスでは対象外。24 は境界の inclusive / exclusive と通常運用の非退行。26 は複数コールサイト（検出器の判定と保持、`toDto` を共有する 3 API）ごとに、引数や射影を変えるとテストが失敗すること。通常運用行は「WAKE ではない」だけでなく、kind・海里・違反フラグまで書く。

| ID | ケース | 期待 |
|---|---|---|
| B1 | ターミナル内 H–M 後続、水平 4.999 NM、垂直 0 | kind `WAKE`、req 5.0、H–M、`currentSeparationViolation` true |
| B2 | 同幾何、水平 **5.000** NM | kind `WAKE`、req 5.0、`currentSeparationViolation` **false**（`<` 排他） |
| B3 | 同幾何、水平 5.001 NM | kind `WAKE`、req 5.0、`currentSeparationViolation` false |
| B4 | 同幾何、水平 4.2 NM、垂直 **1,000.0** ft | 後続判定は残る（垂直は `>` 1,000 で除外）ので kind `WAKE` 5.0。現在違反は垂直 `<` 1,000 のため **false** |
| B5 | 同幾何、垂直 1,000.1 ft | ウェイク対象外、kind `TERMINAL` 3.0、カテゴリ null、現在違反 false（4.2 > 3） |
| B6 | 水平 **15.000** NM、垂直 0、後続幾何を満たす H–M（ターミナル内） | kind `WAKE` 5.0（15 は `>` で除外）、現在違反 false |
| B7 | 水平 15.001 NM、ほか同じ | kind `TERMINAL` 3.0 |
| B8 | 針路差 **30.0°**（inclusive）の H–M 後続、4.2 NM | kind `WAKE` 5.0。**30.001°** は `TERMINAL` 3.0。針路 359° と 1° のような一周回りも 30° 以内なら `WAKE` |
| B9 | リーダーから後続の相対方位 **135°** と **225°**（inclusive）、4.2 NM | kind `WAKE`。134.9° / 225.1° は `TERMINAL` |
| B10 | 両機がサイトから 40.0 NM **以内**のぎりぎり（inclusive）の H–M 後続 4.2 NM | 基数 3 なので kind `WAKE` 5.0。一方が 40.001 NM なら基数 5、表も 5 のため kind は **`ENROUTE` 5.0**（`WAKE` ではない）。この差をテストで固定する |
| B11 | 両機がサイト外の J（A388）–M 後続 | 表 7 > 基数 5 なので kind `WAKE`、req 7.0、J–M |
| N1 | 再現 JSON を load。`/all`・`/violations`・`/aircraft/{後続}` | 3 者とも 5.0 / `WAKE` / H / M、`currentSeparationViolation` true。水平が 3–5 NM にあることを先に測地で確認 |
| N2 | 既定到着サンプルを load、t = 0 | どのペアも kind が `WAKE` ではない。とくに `JAL202` / `ANA404`（水平同一、垂直 4,000 ft）は `TERMINAL` または位置関係に応じた基数で、ウェイク上乗せなし |
| N3 | 検出器 `calculateConflictRisk`（N1 と同じ 2 機） | `applied` が `resolve` と一致。現在違反・予測フラグが同じ `requiredNm` で計算した値と一致。`applied` だけ 3.0 `TERMINAL` に差し替えるとテストが失敗する |
| N4 | 針路差 90° の交差、H と M、4.2 NM、垂直 0、ターミナル内 | kind `TERMINAL` 3.0（後続ではない） |
| N5 | 針路差 180°（対向）、H と M、4.2 NM | kind `TERMINAL` 3.0 |
| N6 | M が先行、H が直後（4.2 NM） | 表に上乗せなし、kind `TERMINAL` 3.0 |
| N7 | ターミナル内 A388 の直後の B738、4.2 NM | kind `WAKE`、req 7.0、J–M（Super の非退行） |
| N8 | ターミナル内 M–M、水平 2.5 NM、同針路、垂直 0 | kind `TERMINAL` 3.0、`currentSeparationViolation` true。ウェイクカテゴリは出さない |
| N9 | ターミナル内 M–M、水平 2.5 NM、同一速度・同一針路（TCPA = ∞） | `currentSeparationViolation` true、kind `TERMINAL` 3.0（#153 の非退行。予測だけに頼らない） |
| N10 | 手組みではなく検出器経由の H–H 後続 3.5 NM（表 4） | kind `WAKE` 4.0、H–H、現在違反 true。DTO 3 エンドポイントでも同じ |

位置はテスト内で測地距離を測ってから assert する。経度を固定しただけで 4.2 / 5.0 / 15.0 と書かない。

---

## 検証

- [x] 試験表 B1–B11、N1–N10（`WakeDetectorApiAgreementTest` / `WakeHeavyMediumIntrailScenarioIntegrationTest`）
- [x] 自己チェック 26: `RiskAssessment` に渡す `applied` だけを `TERMINAL` 3.0 にすると N3 / N1 が失敗することを手で確認
- [x] `./gradlew spotlessCheck test`
- [x] 再現 JSON が `POST /api/scenario/load` で読める（統合テスト）
- [x] ルート `README.md` と `Backend/README.md` の再現手順
- [x] Frontend 製品コードと既定サンプルの `git diff --stat` が空
- [x] 許可リストを触っていない（本 spec に進入廊選択の識別子を書いていない）

---

## 未解決事項（Unresolved Questions）

なし（採用案は上のとおり）。再検討候補（本 PR の範囲外）:

- RECAT-JP（A–G）への切替と翼幅・重量カタログ
- 既定サンプルやランディングボタンへの WAKE デモの組み込み（#162 のあと、第一シナリオを増やさない前提で検討）
- IAS 指示の 1 / 600 / 601 境界を `ControlAircraftValidationIntegrationTest` に足す（0 と null は既存）
- 速度ポーリングの AbortController タイムアウト（Frontend）
- STAR 旋回（0.135 NM/fix）と 2 NM AT_OR_BELOW の TOD バイアス
- MSAW の重複条件（進入端越え）整理、Frontend 進入端距離のトラック優先

---

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-separation-minimum-indication/spec.md](../20261129-separation-minimum-indication/spec.md)
- [spec/20261017-terminal-separation-wake/spec.md](../20261017-terminal-separation-wake/spec.md)
- [spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- ICAO Store (Doc 4444): https://store.icao.int/
- SKYbrary — ICAO Wake Turbulence Category: https://skybrary.aero/articles/icao-wake-turbulence-category
- SKYbrary — Wake Vortex Turbulence: https://skybrary.aero/articles/wake-vortex-turbulence
- FAA Order JO 7110.65 Chapter 5 Section 5 (5-5-4): https://www.faa.gov/air_traffic/publications/atpubs/atc_html/chap5_section_5.html
- AIS JAPAN (AIP Japan): https://aisjapan.mlit.go.jp/
- 参照実装: `ConflictDetector.java` `:125–144`、`HorizontalSeparationRequirements.java`、`ConflictAlertService.java` `:181–199`（main `1fecee6`）。#152 変異 D1（検出器がリスクと DTO に別の海里を渡す）は当時 SURVIVED。
