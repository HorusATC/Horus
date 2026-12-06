# 適用した水平間隔基準を STCA に示す（3海里・後方乱気流）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261017-terminal-separation-wake/spec.md](../20261017-terminal-separation-wake/spec.md)、[spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)、[spec/20260509-phase4-conflict-pair-ui-alerts/spec.md](../20260509-phase4-conflict-pair-ui-alerts/spec.md)、[spec/20260315-conflict-alert-dto-extraction/spec.md](../20260315-conflict-alert-dto-extraction/spec.md)
- **リポジトリ配置**: `spec/20261129-separation-minimum-indication/spec.md`
- **前提 main**: `b99438a`（#151 進入端残距離はインバウンドのみ マージ後）
- **API**: 既存コンフリクト DTO に適用水平基準を**加算**する（後述。パスと既存フィールドは変えない）。
- **触れないもの**: 既定到着サンプル、VAMOS 出発サンプル、位置 API、MSAW、進入端行、速度ポーリング。RECAT-JP（A–G）の表への切替、2.5 海里ファイナル、時間ベース後方乱気流は範囲外。運用使用を主張しない。
- **後続**: 検出器と conflict API の適用間隔一致のテスト固定、および `WAKE H-M` 再現 JSON は [20261206-wake-detector-api-agreement](../20261206-wake-detector-api-agreement/spec.md)。

## 概要

バックエンドはすでに、暫定レーダーサイト（RJTT）から 40 NM 以内のペアに水平 3 NM、それ以外に 5 NM を適用し、後続が近いときは後方乱気流の海里表との大きい方を `RiskAssessment` の間隔判定に使っている。しかしコンフリクト API はその適用基準を返さず、STCA パネルは実距離だけを出す。研究者は、ターミナルで 4.2 NM の警報が「3 NM を切った」のか「Heavy の後ろの Medium で 5 NM が要る」のかを画面から読めない。

本スライスは、既存の `HorizontalSeparationRequirements` と STCA ペア UI の上に、**適用した水平基準（海里と理由）を API と画面に出す**。あわせて、現行の訓練用表に欠けている ICAO カテゴリ **Super（J）** を足す（A388 を Heavy 扱いしている誤りを直す）。Horus はシミュレータであり、公式の管制間隔そのものではない。

## 背景・課題

### 優先度 1

main `bf2172c` 時点の歩きで、第一シナリオ（`./scripts/dev-up.sh` → START WITH SAMPLE）に新しいブロッカーは無かった。#150 / #151 のあと、既知の第一経路摩擦は残っていない。本ゴールは優先度 2（ターミナルレーダーの能力ギャップ）を切る。

### 現状（main `b99438a` で確認）

- [20261017-terminal-separation-wake](../20261017-terminal-separation-wake/spec.md) は Status Done で、`HorizontalSeparationRequirements` と `RiskAssessment.isSeparationViolation()` がペア基準を使うことだけを完了条件にしている。
- 実装: 両機が暫定サイト（35.5494 N, 139.7798 E、羽田）から 40 NM 以内なら基数 3.0 NM、否则 5.0 NM。後続判定（リーダーから見て相対方位 135–225°、針路差 30° 以内、水平 15 NM 以内、垂直 1,000 ft 以内）があるとき、表との `max` を取る。
- 現行の表（Super なし）: H–H 4、H–M 5、H–L 6、M–L 5。その他は 0（基数だけ）。`WakeTurbulenceCategory.fromAircraftType` は A388 を **HEAVY** に分類する。
- `ConflictDetector` はこの海里を `RiskAssessment` に渡す。違反判定は「最接近水平 < 適用海里 かつ 垂直 < 1,000 ft」。
- **`ConflictAlertDto` / `RiskAssessmentDto` に適用海里は含まれない。** `toDto` は実距離・リスク・TCPA だけを写す。
- Frontend の選択機パネル（`selectedAircraftConflictsPanel` / `formatConflictPairLine`）は `H 2.5 NM · V 400 ft · R72 · TCPA 30s` のみ。理由も要距離も無い。
- ギャップ台帳と `Backend/README.md` はまだ「水平 5 海里固定」と書いており、実装とずれている。
- 既定到着サンプルには Heavy（B787 / B777）と Medium（B737 / A320）が混在する。後続になれば基数 3 NM より wake 5 NM が勝ち得る。画面にはその区別が出ない。

### 一次資料（間隔の根拠）

Horus の数値は訓練用の近似である。公式システムや運航判断の代替ではない。

**水平レーダー間隔（3 NM / 5 NM）**

- **ICAO Doc 4444 (PANS-ATM) 第 16 版、Amendment 12**（適用 2024-11-28）。本文は有償。公開資料と二次引用で確認できる範囲:
  - 8.7.3: ATS 監視システムに基づく水平間隔。基本は 5 NM。当局が当該システムの能力を認めるときは 3 NM まで縮小できる（通例 8.7.3.1 / 8.7.3.2。改正 12 で項番号が動いている可能性あり）。
  - **8.7.3.4**（ICAO SAIOSEACG/4 IP/03、2025-03 が改正後本文を引用）: レーダー / ADS-B / MLAT に基づく間隔の最低値は、当該 ATS 監視システムが位置を正確に識別できる能力に応じて、**当局が定める**。
  - 同一ファイナル・進入端 10 NM 以内の 2.5 NM は追加条件付きであり、本スライスの対象外。
- **FAA JO 7110.65BB Change 3**（効力 2026-07-09）**5-5-4** TERMINAL（単一センサ ASR / DTAS）: アンテナから 40 miles 未満は 3 miles、40 miles 以上は 5 miles。ウェイクは別項。FAA の重量区分（Small / Large / B757 特例）は使わない。既存コードの「サイトから 40 NM」は、この公開されている距離条件と、Done 済み子 spec の暫定サイトに合わせた訓練用の近似である。
- **日本**: 国内の根拠は**管制方式基準**。現行全文の公式公開 HTML は本調査では取得できなかった。AIP Japan ENR 1.6 の間隔条文も、公式 PDF を一次引用できる形では取得していない。公開されている二次資料の一致点:
  - 学科解説（LOG BOOK、2026-10、AIP / 管制方式基準の学習用整理）: 国内では一般に**ターミナルレーダー管制 3 NM、航空路レーダー管制 5 NM**。後方乱気流が必要なときはそちらの海里を適用する。
  - 松田宏『航空管制におけるセパレーションの推移』（2018、2021 一部改定）: レーダー距離間隔として 3 NM または 5 NM、40 NM 以内 / 以外の説明。
  - したがって本スライスは、既存実装の「暫定 RJTT サイト 40 NM 以内なら 3、以外は 5」を維持し、**日本のターミナルで 3 NM が使われること**を画面に出す。サイト半径を公式の管制方式基準そのものと主張しない。

**後方乱気流（距離ベース、監視下）**

- **ICAO Doc 4444** 距離ベース（進入・出発、監視下。通例 8.7.3.5 / 適用 8.7.3.7）。公開二次資料（SKYbrary、Amendment 12 解説）で一致する表:

  | 先行 \ 後続 | J | H | M | L |
  |---|---|---|---|---|
  | J（Super、A380 等） | — | 5 | 7 | 8 |
  | H | — | 4 | 5 | 6 |
  | M | — | — | — | 5 |
  | L | — | — | — | — |

  空欄はウェイク上乗せなし（レーダー基数 3 または 5 を使う）。適用の典型条件は、同一高度または 1,000 ft 未満下で直後、同一滑走路、中心線間隔 760 m 未満の平行、または直後横断。Horus の現行は幾何的な後続判定であり、滑走路単位の条件までは再現しない（本スライスでも必須にしない）。
- **FAA 5-5-4** のウェイク表は区分が違い、採用しない。
- **日本・RECAT-JP**: 2020-03 から羽田・成田で試行、2020-11-05 に管制方式基準が PANS-ATM 改正に合わせて改訂（ALPA Japan 技術情報 45-T01、2021-08; JAPA E-journal 2020-006; JAXA 解説 2020-06; MLIT/CARATS 資料）。カテゴリ J/H/M/L の表に加え、最大離陸重量と全幅による **グループ A–G** のレーダー間隔を、グループを画面表示できる官署（当面、羽田・成田を管轄する東京進入）で適用できる。例: B–B 3 NM、C–D 3 NM（カテゴリ H–H 4、H–M 5 より短い）。**本スライスでは RECAT 表に切り替えない**（機種への翼幅・重量カタログと 7×7 表は次のゴールにする）。まずは既存のカテゴリ表を Super 込みで正しくし、適用海里を見せる。

### 課題（Problem Statement）

- 間隔判定はペアごとに 3 / 5 / wake を使い分けているが、研究者には実距離しか見えない。到着順序の訓練（ギャップ台帳が挙げた不足）が、画面上では完結しない。
- A388 を Heavy にすると、J の後ろの M は 7 NM ではなく 5 NM になり、表として誤る。
- README と台帳が「5 海里固定」のままで、実装と説明が食い違う。

### なぜ今か（Motivation）

第一シナリオ経路は短い。残る高い価値は、既にある STCA ドメインを研究者が使える形にすることである。API は加算だけ、UI は既存パネルの延長、表の修正は Super の追加に閉じ、1 PR に収まる。速度ポーリングの衛生は、通常利用では位置途絶バナーが既に出るため、今は劣後する。

---

## 方針

### 決定方針（Decision）

1. **適用水平基準をコンフリクト API に加算して返す。** `GET /api/conflict/all` および同じ `ConflictAlertDto` を使う critical / violations / aircraft/{callsign} に、次を**必須の加算フィールド**として付ける（既存フィールドの削除・改名なし）:
   - `requiredHorizontalSeparationNm`（number、海里。`RiskAssessment` と同じ値）
   - `horizontalMinimumKind`（string: `TERMINAL` | `ENROUTE` | `WAKE`）。`Math.max(基数, wake表)` で勝った側。wake が基数より大きいときだけ `WAKE`。
   - `wakeLeaderCategory` / `wakeFollowerCategory`（`J` | `H` | `M` | `L` または省略 / null）。`kind === WAKE` のとき必須。それ以外は出さないか null。
   - `RiskAssessmentDto` を API が返すなら、同じ加算を揃える。パス・ステータス・既存キーは変えない。
2. **画面に出す。** 選択機の STCA ペア行（`formatConflictPairLine`）に、実距離に加えて適用海里と種類を出す。例: `H 4.2 NM / req 5.0 NM WAKE H-M · V 800 ft · …`。違反バナーまたはストリップに同じ要距離を出す（少なくとも選択パネルは必須。バナーは既存テキストを壊さず要距離を足せるなら足す）。単位は NM。公式手続き用語のコピー（MILES FROM TOUCHDOWN 等）は使わない。
3. **訓練用カテゴリ表に Super（J）を足す。** `WakeTurbulenceCategory` に `SUPER`（射影は `J`）を追加する。A388（および明示的に Super とした型）は HEAVY に落とさない。表は上記 ICAO / 管制方式基準カテゴリ表どおり（J–H 5、J–M 7、J–L 8）。既存の H/M/L の数字は変えない。型→区分の定義源は単一のまま。
4. **3 / 5 / 後続判定の幾何は維持する。** 暫定サイト、40 NM、後続の方位・針路差・15 NM / 1,000 ft は、この PR で作り直さない。サイトを公式レーダーアンテナとは書かない。
5. **運用使用を主張しない。** README に、訓練用の近似であること、RECAT-JP や公式の管制方式基準そのものではないこと、運航判断に使わないことを書く。画面に恒常の警告バナーは出さない（既存の AIP データ方針に合わせる）。
6. **既定サンプルは触らない。** 到着 5 機・VAMOS の STCA/MSAW ガードをこの目的で緩めたり締めたりしない。

### 検討した他案（Alternatives Considered）

| 案 | 内容 | 判断 |
|---|---|---|
| A. 適用海里と理由を API と STCA UI に出し、カテゴリ表に J を足す（採用） | 既存判定を活かし、到着間隔の訓練が画面で完結する。Super の誤りも直る。 | 採用。 |
| B. 速度ポーリングにタイムアウト／飛行中ガードを先にする | ハング時にリクエストが積もる衛生問題。位置途絶バナーは既にある。通常の第一シナリオでは見えない。 | 却下。次点。 |
| C. 本 PR で RECAT-JP（A–G）に切り替える | 羽田・成田の実際の表に近い。ただし翼幅・重量カタログと 7×7 表、表示文字の追加が要り、適用海里の可視化と同時だと 1 PR を超えやすい。指示 UI が先に無いと、切り替えても理由が読めない。 | 後続ゴール。 |
| D. 方位目盛、公示ホールディング／EAT を先にする | ギャップ台帳上は残るが、到着間隔の訓練より画面装飾・待機の残りに近い。 | 本スライスでは却下。 |
| E. 適用海里を Frontend だけで再計算する | 判定が二重化し、後続幾何や表の変更でずれる。ソースは Backend に置く。 | 却下。 |
| F. API を変えず README だけ直す | ユーザーは README を見ながら間隔を訓練しない。 | 却下。 |

### トレードオフ（Trade-offs）

- **メリット**: 既存 STCA の「なぜ今警報か」が読める。A388 の表が直る。ドキュメントの 5 海里固定表記が消える。
- **デメリット / 受容する制約**: API にフィールドが足る（加算であり、既存キーは残す）。RECAT を使っている羽田の実際より、カテゴリ表では H–M が 5 NM のまま（C–D なら 3 NM）になる。2.5 NM ファイナルと時間ベース間隔は入らない。フロントとバックを同時に出す必要がある。

---

## 完了条件（Success Criteria）

測定可能であること。実装の型名はこの限りではない。

1. **DTO が適用海里を返す。** `ConflictAlertDto`（当該エンドポイントすべて）に `requiredHorizontalSeparationNm` と `horizontalMinimumKind` がある。ターミナル・ウェイク無しのペアは `3.0` かつ `TERMINAL`。航空路・ウェイク無しは `5.0` かつ `ENROUTE`。ターミナルで H の後ろの M（後続条件を満たす）は `5.0` かつ `WAKE`、リーダー / 後続は `H` / `M`。
2. **Super が正しい。** `fromAircraftType("A388")` は SUPER/J。表は J–H 5、J–M 7、J–L 8。A388 を後続 Medium のリーダーにした `requiredHorizontalSeparationNm` は 7.0（5.0 ではない）。B787 は引き続き Heavy。B738 / E190 / C172 の既存区分は変わらない。
3. **画面に出る。** `formatConflictPairLine`（または後継）が実距離と `req {n} NM` と種類を含む。選択機 STCA パネルがそれを表示する。`kind` や要距離を無視した行は、新しいテストで失敗する。
4. **既存フィールドとパスは不変。** `callsignA` / `callsignB` / `riskLevel` / `alertLevel` / `timeToClosest` / `closestHorizontalDistance` / `closestVerticalDistance` / `conflictPredicted` の意味を変えない。エンドポイントパスを変えない。
5. **既定サンプルのガードを壊さない。** 到着 10 分ガードと VAMOS 出発ガード（STCA / MSAW）は、この変更だけでは落ちない。
6. **ドキュメント。** ルート `README.md`、`Backend/README.md`（「水平 5 海里固定」をやめる）、`Frontend/README.md` に、3 / 5 / wake 表、暫定 40 NM サイト、加算フィールド、訓練用近似である旨、RECAT-JP は未実装である旨を書く。ギャップ台帳 [20261017-terminal-radar-gaps](../20261017-terminal-radar-gaps/spec.md) の「5 海里固定」現状記述を、ドメインは実装済み・**適用基準の表示と Super が本スライス**と更新する。
7. **ミューテーションで落ちるテストを先に書く。** 少なくとも次は、対応するテストが失敗すること。
   - **M1**: `toDto` が `requiredHorizontalSeparationNm` / `horizontalMinimumKind` を出さない → DTO / サービステストが失敗する。
   - **M2**: ペア行フォーマッタが要距離・種類を無視する → Frontend テストが失敗する。
   - **M3**: A388 を HEAVY のままにする、または J–M を 5 にする → 条件 2 のテストが失敗する。
   - **M4**: ターミナルの Medium–Medium（ウェイク無し）を 5.0 にする → 既存の 3.0 テストが失敗する。
   - **M5**: H の後ろの M で `kind` を `TERMINAL` のままにする（要距離 5.0 でも理由が無い）→ kind / カテゴリを断言するテストが失敗する。
8. **Frontend の typecheck / lint / format / jest / build が通る。** Backend は spotless と、間隔・コンフリクト・クイックスタート関連テストを含むテストが通る。
9. **ブラウザ。** Controller（および同じパネルを持つ Operator）で、適用海里が見えること。既定サンプルに近いペアが無い場合は、再現手順を README または本 spec の検証に書く（例: フライトプランで、暫定サイト 40 NM 以内に B787 と、その直後・ほぼ同針路の B738 を置き、B738 を選択して `req 5.0 NM WAKE H-M` を確認する。同条件の B738 同士なら `req 3.0 NM TERMINAL`）。通常時に位置途絶バナーは出さない。公式運用という文言を画面に出さない。

## 影響範囲

- **変えるもの**: `WakeTurbulenceCategory`、`HorizontalSeparationRequirements`（表と、kind を返せる形。幾何は維持）、`ConflictAlertDto`（および必要なら `RiskAssessmentDto`）と `ConflictAlertService.toDto`、Frontend の conflict 型・`formatConflictPairLine`・選択パネル（必要なら違反バナー）、テスト、README、ギャップ台帳の現状行、本 spec。
- **変えないもの**: 位置 API、既定サンプル JSON、DEPART / SID、MSAW、進入端行、速度ポーリング、STCA の予測時間窓やリスク合成の式（適用海里の入力が Super で変わるペアを除く）。
- **README**: ルート、`Backend/README.md`、`Frontend/README.md`。

## 実装計画

### Phase 1（本 PR）

1. Super（J）と表の行を追加し、型マッピングを直す。単体テスト（M3）。
2. 適用結果（海里 + kind + 任意のカテゴリ）を単一の定義源から返す。`ConflictDetector` はそれを `RiskAssessment` に渡す（既存の海里フィールドで足りるなら、kind は DTO 組み立て時に同じ定義源から取ってもよい）。
3. DTO に加算し、サービステストで M1 / M5 を殺す。OpenAPI / Springdoc はレコードから追随させる。
4. Frontend 型とフォーマッタ、パネル（必要ならバナー）を更新する。Jest で M2 を殺す。
5. README とギャップ台帳を更新する。
6. ブラウザで TERMINAL 3.0 と WAKE 5.0 の両方を確認する。

### 範囲外

- 速度ポーリングのタイムアウト / 飛行中ガード。
- RECAT-JP グループ A–G の表と、翼幅・重量カタログ。
- 2.5 NM ファイナル、時間ベース間隔、FAA 区分、視認間隔。
- 後続判定を「同一滑走路 / 760 m 平行 / 横断」の公式条件に置き換えること。
- データブロックへ常時 H/M/L/J を出すこと（必須にしない。出すなら位置 DTO 加算が要るため、出すなら本 PR の加算方針に従い、必須完了条件にはしない）。
- 既定サンプルの機種入れ替え。

## 検証

- Backend: `HorizontalSeparationRequirementsTest`、`WakeTurbulenceCategoryTest`、`ConflictAlertServiceTest`、既存 ConflictDetector テスト、クイックスタート到着 / 出発ガード。
- Frontend: `pairId`（または後継）の書式テスト、パネルがあればコンポーネントテスト、typecheck / lint / format / jest / build。
- ブラウザ: 上記の 3.0 TERMINAL と 5.0 WAKE の手順。スクリーンショットを残す。
- ミューテーション M1–M5 が実際にテストを落とすこと。

## 未解決事項（Unresolved Questions）

なし。RECAT-JP への切替は後続ゴールとして固定する。40 NM 暫定サイトは本 PR では動かさない。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261017-terminal-separation-wake/spec.md](../20261017-terminal-separation-wake/spec.md)
- [spec/20261017-terminal-radar-gaps/spec.md](../20261017-terminal-radar-gaps/spec.md)
- [spec/20260509-phase4-conflict-pair-ui-alerts/spec.md](../20260509-phase4-conflict-pair-ui-alerts/spec.md)
- ICAO Doc 4444 第 16 版 Amendment 12（8.7.3 / 8.7.3.4、ウェイク表は公開二次引用）
- FAA JO 7110.65BB Change 3、5-5-4
- ALPA Japan 技術情報 45-T01（2021-08）、JAPA E-journal 2020-006、JAXA「日本の RECAT 導入」（2020-06）
