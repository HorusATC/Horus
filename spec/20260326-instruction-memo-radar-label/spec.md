# 指示メモをレーダーラベル隣に表示（2-6）

## メタデータ

- **Status**: Done。後回し／任意: POST 認証・BFF、管制メモ vs `instructedVector` 不一致ハイライト、日本語ロケール
- **Date**: 2026-03-26（実装反映追記: 2026-12-27 / spec-74・spec-75）
- **関連 Issue**: [#54](https://github.com/Futty93/Horus/issues/54)
- **親インデックス**: [spec/spec.md Phase 2-6](../spec.md)

## 概要

**管制官（Controller）が発出したクリアランス**を、`InstructionMemo` で記録している内容と同一の意味で、レーダー上のデータブロック近傍に短いテキストとして表示する。表示は **管制クリアランス（ATC メモ）** と **航空機の実測**（位置・針路・速度など）の関係を示すためのものであり、**パイロット（Operator）がバックエンドへ送った操縦目標**（API 上の `instructedVector`）とは概念上分離する。

実測が管制メモの内容に**許容誤差以内**で一致したら、当該メモを消すか、色・強調を変えて「遵守済み」と分かるようにする。教育・研究用シミュレータとして、ストリップ／FDPS に近い「管制側が保持するクリアランス」と「レポート（実際）」の併記に近い状況認識を提供する。

---

## Horus における役割とデータの定義（設計の前提）

本プロジェクトでは **Controller と Operator を別クライアント**とみなし、次の用語を仕様・実装・README で揃える。

| 用語（日本語） | 役割 | 主な UI / データ |
|----------------|------|-------------------|
| **管制クリアランス（ATC メモ）** | 管制官が無線で与えた内容を、管制官側が記録した値 | `InstructionMemo`（現状はブラウザローカルのみ）。2-6 ではラベル隣表示のソース。**将来・複数端末ではサーバ永続化**して Operator 画面のラベルとも共有する。 |
| **パイロット操縦目標** | 管制官の指示を聞いたパイロットが、機体に入力した目標（高度・針路・速度） | Operator の `ControlAircraft` → `POST /api/aircraft/control/{callsign}` → バックエンドが機体のナビ目標に反映。**API / DTO / `Aircraft` のフィールド名は従来どおり `instructedVector`**（英語名は歴史的だが、意味は「パイロット適用目標」と定義する）。 |
| **実測（レポート）** | シミュレーション上の実際の位置・ベクトル | `position` / `vector`（および API の同等フィールド）。 |

**重要**: `instructedVector` を「管制官がサーバに書き込んだクリアランス」と読まない。管制官のメモは **別データ**（本 spec では **clearance memo** または `atcClearance` 等の名前で API 化を想定）として設計する。

---

## 背景・課題

### 現状

| 項目 | 状態 |
|------|------|
| **管制メモ** | Controller の `InstructionMemo` のみ。記録は**ローカル state**、バックエンド未送信。ラーダー上には**出ない**。 |
| **パイロット目標** | Operator が `POST .../control/{callsign}` で送信。バックエンドが `instructedVector` として保持し、機動計算に利用。 |
| **ラベル・高度行** | `drawAircraftLabel` で `instructedVector`（パイロット目標）と `position.altitude`（実測）を比較し、`目標FL ↑/↓ 現在FL` 形式で併記。これは **パイロット目標 vs 実測** の表示（2-6 の「管制メモ行」とは別レイヤー）。 |
| **針路・速度** | パイロット目標と実測の差はラベル上では高度以外ほぼ未表現。 |

### 課題（Problem Statement）

- 管制官がメモした**クリアランス**がレーダー上に無く、**パネルだけ**に依存する
- 2 人体制では、Operator 側のラベルでも「管制が何を言ったか」を共有するには **メモのサーバ同期**が必要
- 既存の高度行は有用だが、用語上 **管制クリアランス** と混同しやすい → ドキュメントと将来ラベル copy で区別する

### なぜ今か（Motivation）

- Phase 2 の 2-6、Issue #54 の正式化
- 役割分離（Controller は API で機体を動かさない）を維持したまま、**管制側の状況認識**をレーダーに載せる

---

## 実運用における表示（調査メモ）

公開資料に基づく要約。**クリアランス系**と**レポート（監視）系**を併記するのが一般的。

### 実運用の用語と Horus の対応（更新）

| 概念 | 意味（典型） | Horus での対応 |
|------|----------------|----------------|
| **レポート** | Mode C 等に基づく実際の高度・位置のイメージ | `position` / `vector` |
| **クリアランス（管制が与えた指示）** | ストリップ／FDPS に保持 | **管制クリアランスメモ**（InstructionMemo → 2-6 で API 化した値） |
| **パイロットが従う目標** | FCU 等に設定 | **`instructedVector`**（Operator 入力・サーバ保持） |

### 公開資料・出典

（変更なし）

1. **FAA FOA Ch.8 §3** — [8-3-2 DATA DISPLAY FOR BLOCK ALTITUDE FLIGHTS](https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap8_section_3.html)
2. **Mode C** — レポート側のイメージ
3. **選択高度とクリアランス** — [Bolt Flight / Mode S selected altitude](https://boltflight.com/understanding-how-air-traffic-controllers-use-selected-altitude-data-from-mode-s/)（参考）
4. **ストリップ / FDPS** — クリアランスと実測の別フィールド管理

---

## 方針

### 決定方針（Decision）

1. **ラベル隣の「指示メモ」行（2-6 の主成果物）**
   - **データソース**: **管制クリアランスメモ**（InstructionMemo と同義の数値セット: 高度・針路・地速など）。
   - **現状の実装ステップ**: メモがローカルのみのため、**Phase 1** でバックエンドに **機体単位の管制クリアランス DTO** を持ち、`POST` で Controller（または将来の専用 API）が更新、`GET /api/aircraft/location/all`（または同等）で **全クライアントが同じ `atcClearance` を受け取れる**ようにする（**レーダー上のメモ行は Controller 画面のみ**に描画し、Operator ではパイロット目標行との見かけ上の重複を避ける）。
   - **表示内容**: 実測と異なる軸について、ラベルの**右または下**に短いテキスト（例は実装で確定。管制メモであることが分かる接頭辞や色を検討）。

2. **既存の高度併記行（`instructedVector` vs 実測）**
   - **意味**: **パイロット操縦目標 vs 実測**。2-6 ではこれを「管制メモ行」と混ぜない。
   - **ドキュメント**: README・本 spec・型の JSDoc で上記の意味を固定。必要なら UI ラベル（開発者向けコメントではなくユーザー向け表記があれば）で「目標」がパイロット入力由来であることを明示。

3. **メモ行のクリア（遵守済み）条件**
   - **主条件**: **実測**が**管制クリアランスメモ**の当該軸に**許容誤差以内**で一致。
   - **オプション（後続）**: メモと `instructedVector` の不一致を別色で示し「読み違い／未入力」を訓練表示する（必須ではない）。

4. **Controller の位置ポーリング方針**
   - 位置ポーリングは `Aircraft.applyPolledFields` でサーバ所有フィールド（`instructedVector` 含む）を同期する（目標高度の stale 防止。詳細は [20261122-controller-stale-target-altitude](../20261122-controller-stale-target-altitude/spec.md)）。管制メモは **API の clearance フィールド**から読む。

### 検討した他案（Alternatives Considered）

- **案 A**: ラベルメモを `instructedVector` だけから生成する。却下: **管制官のメモとパイロット入力は別**というドメインに反する。
- **案 B**: メモを永続化せず Controller のみ Canvas に描画。却下: Operator 画面と教員視点で**共有できない**。
- **案 C**: 全文自然言語メモ。却下: 占有面積。短縮記号＋ツールチップは Phase 3 可。

### トレードオフ（Trade-offs）

- **メリット**: 役割分離を保ったまま、管制側クリアランスのレーダー上可視化と多画面一貫性
- **デメリット**: バックエンド＋API の追加が必須 → **Phase 1 で最小 DTO と 1～2 本の API** に限定して段階導入
- **混雑**: データブロック設定（2-3）と **「管制メモ行」ON/OFF** を完了条件に含める

---

## データモデルと API（案）

実装時に名前は調整してよいが、概念は以下とする。

| 項目 | 案 |
|------|-----|
| **サーバ保持** | 各 `callsign` に対し、最後に登録された **管制クリアランス**（高度・heading・groundSpeed 等） |
| **更新** | `POST /api/aircraft/{callsign}/atc-clearance`（仮）— Body は `ControlAircraftDto` と同型でも可（意味は管制記録）。Controller 専用 BFF からのみ呼ぶ制約は後続で検討。 |
| **配信** | `GET .../location/all` の各要素に `atcClearance`（仮）を追加、または別 GET でバッチ取得 |
| **フロント** | `InstructionMemo` の「記録」で上記 POST を呼ぶ。ラベルは `atcClearance` vs 実測でメモ行を生成 |

既存の `POST .../control/{callsign}` は **Operator 専用・パイロット目標**のまま変更しない（エンドポイント名の rename は別タスク）。

---

## 表示仕様（ラベル）

| 領域 | 内容 | データ |
|------|------|--------|
| **既存・高度中心** | パイロット目標と実測の関係（現行ロジックを踏襲・文言整理のみ可） | `instructedVector` vs `position` / `vector` |
| **2-6 追加行** | **管制クリアランス**と実測の差（未充足軸を短縮表示） | `atcClearance`（仮）vs 実測 |
| **凡例 / 設定** | 管制メモ行の ON/OFF、色 | `DataBlockDisplaySetting` 拡張を検討 |

---

## 完了条件（Success Criteria）

- [x] **管制クリアランス**がサーバ経由で取得でき、**Controller 画面**のレーダーでメモ行に描画できる（Operator 画面では描画しない）→ `POST .../atc-clearance`、`AircraftLocationDto.atcClearance`、`radarCanvas.tsx` で Operator は `atcClearanceMemo: false`
- [x] メモ行は **InstructionMemo の記録操作**と連動（記録＝POST、または同等の一貫性）→ `instructionMemo.tsx` → `postAtcClearance`
- [x] 実測が管制メモの各軸に**許容内**で一致したとき、当該表示が消える／状態が変わる（テスト可能）→ `formatAtcClearanceMemoLine` が全軸一致時 `null`（色変化ではなく消去）
- [x] **誤差閾値**がコードまたは設定で明示されている→ `ATC_*_TOLERANCE_*` in `atcClearanceMemoLine.ts`
- [x] README・本 spec・主要 DTO / `Aircraft` で **`instructedVector` = パイロット操縦目標**、管制メモ = 別フィールドと説明されている
- [x] `npm run lint`（Frontend）および関連テストが通る（`atcClearanceMemoLine.test.ts`。本追記は docs only）

**ロードマップ上は ✅**: Recorded memo の機体切替再水和は [20261227-instruction-memo-rehydration](../20261227-instruction-memo-rehydration/spec.md)（spec-75）で Done。pending RECORD の A→B→A 復帰は [20261227-instruction-memo-pending-record-return](../20261227-instruction-memo-pending-record-return/spec.md)（spec-76）で Done。残るのは POST 認証・BFF（後回し）と不一致ハイライト／日本語ロケール（任意）。

---

## 影響範囲

- **Backend**: 管制クリアランスの保持、`ScenarioService` または `Aircraft` 集約へのフィールド追加、API 1～2 本
- **Frontend**: `InstructionMemo`（POST 連携）、`location` DTO / `mapDtoToAircraft`、`drawAircraftLabel`、任意で `DataBlockDisplaySetting`
- **Proto / OpenAPI**: プロジェクト方針に従い位置情報レスポンスを拡張
- **ドキュメント**: `Frontend/README.md`（役割・用語・エンドポイント）

---

## 実装計画

### Phase 1 — 管制クリアランスの永続化と配信

- バックエンドに `atcClearance`（仮）を保持し、更新 API と location レスポンスへの埋め込み
- `InstructionMemo` から更新 API を呼ぶ（記録ボタンまたは自動デバウンスは UX で決定）

### Phase 2 — ラベル描画と閾値

- `drawAircraftLabel` に **管制メモ行**を追加（パイロット目標行と視覚的に区別）
- 閾値定数・色・消去条件の単体テスト

### Phase 3 — 設定・拡張（任意）

- データブロック設定での ON/OFF、ツールチップ
- 管制メモ vs `instructedVector` の不一致ハイライト（訓練用）
- 用語のリネーム（コード上 `instructedVector` → `pilotTarget` 等）は大きな破壊的変更のため別 spec

---

## 検証

- [x] Controller 画面で管制メモ行が期待どおり描画され、Operator 画面では当該行が出ないこと（`radarCanvas.tsx` の `operator ? false`）
- [x] Operator がパイロット目標を変えても、管制メモ行が**勝手に**パイロット値に置き換わらないこと（別フィールド `atcClearance`）
- [x] 実測がクリアランスに収束したときの表示変化の自動テスト（`atcClearanceMemoLine.test.ts`）
- [ ] 手動 E2E（任意）

---

## 決定事項（実装・運用）

### Operator 画面と Controller 画面のレーダー表示の差

- **管制メモ行**（`atcClearance` vs 実測）は **Controller ルート（`/controller`）のレーダーにのみ**描画する。Operator ルート（`/operator`）では**描画しない**。
- **理由**: 当該行は管制側の「発出クリアランスと実測の差」の状況認識用であり、Operator は既に **パイロット操縦目標 vs 実測**（`instructedVector` と `position` / `vector`）を別行で持つ。両方を出すと、クリアランスとパイロット目標が同じ数値のとき**同じ比較が二重**に見える（下記「二重表示」参照）。

### Controller 画面の 2 行目（高度）と管制メモ行の役割分担

- **2 行目**は既定で **パイロット操縦目標 vs 実測**（`instructedVector.altitude` vs `position.altitude`）だが、**管制クリアランスに高度が記録されているとき**は **クリアランス高度 vs 実測**に切り替える。パイロットがまだ FCU を更新しておらず `instructedVector` が古いままでも、管制画面では**発出済みクリアランス**に整合した矢印・数値が出る。
- **水色の管制メモ行**は、上記で高度を **2 行目に既に出している場合**、**高度ペアは重ねて出さない**（針路・地速の未充足軸のみ）。

### 管制クリアランス POST の認証・BFF

**後回し。** 単一ユーザ／ローカル開発では `POST .../atc-clearance` を無認証のままとし、将来 **Controller セッション（またはロール）限定**にする認証・BFF 方針は別タスクで検討する。

### メモ行の具体表記：略号 vs 日本語とは何か

議題になっていたのは、**レーダーラベル横の1行（または短い複数行）で、管制クリアランスと実測の差をどう書くか**のスタイルである。

**略号行の前提**: 本事象の補助行は、同一機の **主データブロック**（FL・針路・地速などの並び・桁）と **視覚的・慣習的に連続**するようにする。[FAA FOA Chapter 8 Section 3](https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap8_section_3.html) および本プロジェクトのデータブロック仕様（[spec/20260318-data-block-display-items/spec.md](../20260318-data-block-display-items/spec.md)）に沿い、**固定桁・冗長ラベル少なめ**を優先する（装飾記号や長い接頭辞でブロック本体と異なる「別 UI」にしない）。

| スタイル | 意図 | 具体例（同じ状況の言い換え） |
|----------|------|------------------------------|
| **略号・記号中心** | **実際のデータブロック**に近い：主行と同じ単位・桁幅の英数字中心。 | 高度は主ブロックと同様 **FL を3桁**（例: `350`）。クリアと実測の併記は **`350/340`**（左をクリア・右を実測）のように **スラッシュ区切り・同桁** が一般的な読み方に近い。針路は **度3桁**（例: `270/285`）。地速は **3桁＋必要最小限の単位**（多くの表示では kt 省略；Horus では紛らわしい場合のみ `kt`）。遵守時は **差分のない軸は出さない**（同一データソースの主ブロックと二重にしない）。 |
| **「二重」に見える場合** | 主ブロックの **2 行目**は **パイロット操縦目標 vs 実測**、**管制メモ行**は **管制クリアランス vs 実測**でありデータソースが異なる。 | 数値が一致すると **`300/287` と `300 ↑ 287`** のように**見かけ上**同じ情報が並ぶことがあるが、spec 上は**別レイヤー**の比較である。Operator 画面では管制メモ行を出さず、この混同を避ける。 |
| **日本語中心** | 訓練・デモで意味が一目で伝わることを優先。 | `管制350 実340`、`針路 指示270° 実285°`、`速度 指示250 実240kt`、`遵守済` など。 |

**方針**: 既定実装は **略号ベース**（上表の1行目）。**主データブロックの FL／針路／地速表記と桁・単位を揃える**ことを優先し、日本語表記は **表示設定・ロケール・将来オプション**で追加できるようにしてよい（必須ではない）。

### クリアランスの履歴の持ち方

**決定: 履歴は持たない。**

- 機体（callsign）あたり、保存するのは **現在のクリアランスメモ 1 スナップショット**（高度・針路・地速のセット）のみ。
- **時系列の複数クリアランス**（「5分前の指示」「直前の指示」などのログ）は保持しない。
- **指示可能フィールドごと**に見た場合も、保存されるのは **そのフィールドについて「今記録されている1値」だけ**（過去に別値で記録していた履歴は残らない）。
- 管制官が **RECORD / POST** するたびに、そのスナップショット **全体が上書き**される（部分更新の履歴スタックは作らない）。

---

## 未解決事項（Unresolved Questions）

- 略号表記の**細部**（スラッシュ順、地速の `kt` 省略可否、主ブロックと完全同一フォントサイズか等）は、**実データブロックの見え方**に合わせて実装時の UI レビューで調整可。
- 日本語表示をオンにする**設定の有無**（データブロック設定への追加タイミング）。

---

## 関連ドキュメント

- [spec/20260318-data-block-display-items/spec.md](../20260318-data-block-display-items/spec.md)
- [Issue #54](https://github.com/Futty93/Horus/issues/54)
- [FAA FOA Chapter 8 Section 3](https://www.faa.gov/air_traffic/publications/atpubs/foa_html/chap8_section_3.html)
