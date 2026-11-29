# 表示値の一貫性（STCA の CPA ラベルと高度の整フィート）

## メタデータ

- **Status**: Done
- **Author**: Kazuki Futawatari
- **Date**: 2026-11-29
- **関連**: [spec/20261129-stca-current-violation/spec.md](../20261129-stca-current-violation/spec.md)、[spec/20260509-phase4-conflict-pair-ui-alerts/spec.md](../20260509-phase4-conflict-pair-ui-alerts/spec.md)
- **リポジトリ配置**: `spec/20261129-display-value-consistency/spec.md`
- **前提 main**: `56b5509`（#153 現在の間隔欠如警報 マージ後）
- **API**: 変えない。シミュレーション値も変えない。表示だけ。

## 概要

レーダーとパネルに出す数値が、同じ意味なのに書き方と精度が揃っていない。予測のみの STCA 行は水平にだけ `CPA` と書き、垂直は後段の素の `V` になっている。Instruction memo の「Current state」は位置 API の高度をそのまま出し、`11653.999999999904 ft` のように見える。本スライスは表示だけを直す。

## 背景・課題

### 現状（main `56b5509`）

**(1) STCA の CPA ラベル**

定義源は `Frontend/utility/conflict/pairId.ts` の `formatConflictPairLine`。選択機パネル（`selectedAircraftConflictsPanel.tsx`）と違反バナー（`separationViolationAlerts.tsx`）が同じ関数を使う。

- 現在欠如あり: `CURRENT · now H … V … / req … · CPA H 2.7 NM V 2330 ft · …`（水平と垂直が同じ `CPA` の下）
- 予測のみ: `CPA H 2.5 NM / req 3.0 NM TERMINAL · V 400 ft · R72 · TCPA 30s`（`V` が `req` の後ろにあり、CPA 鉛直だと読めない）

既存テスト（`pairId.test.ts`、`separationViolationAlerts.test.tsx`）もこの予測のみ書式を固定している。

**(2) 生の浮動小数高度**

Omotenus を読んだ結果、ユーザーに生の `ft` が出る場所は次のとおり。

| 場所 | ファイル | 状況 |
|---|---|---|
| Instruction memo「Current state」 | `components/instructionMemo.tsx`（`memoEntryFromLocation` が `loc.position.altitude` をそのまま入れ、`{currentState.altitude}ft` と出す） | **既知の欠陥。** 3 s ポーリングで生値が更新される。入力欄への初回セットだけ `Math.round`。 |
| Instruction memo「Recorded memo」と「Refresh inputs from current」 | 同ファイル（`handleFillFromCurrent` が未丸めを入力へコピーし、RECORD 後の `{memo.altitude}ft` にも残る） | 同じ行の地速・針路も未丸め。API 送信時だけ `Math.round`。コンポーネントテストなし。 |
| フライトプラン設定の開始高度 | `utility/flightPlanSetup/initialPositionForm.ts` の `positionToFormStrings`（`p.altitude.toString()`）と `components/flight-plan-setup/InitialPositionEditor.tsx` の Alt (ft) | シナリオや地図操作で非整数になると入力にそのまま出る。 |
| フライトプラン設定の巡航高度 | `components/flight-plan-setup/AircraftRouteEditor.tsx`（`String(cruiseAltitude)`） | 同上。整数なら問題にならない。 |
| フライトプランパネルの制約高度 | `components/flightPlanDisplay.tsx`（`` `${constraint} ${detail.altitude}` ``） | 公示制約は整数が多いが、生値を文字列化している。 |

すでに整数または既存の FL 規約で出しているもの（本スライスで変えない）:

- データブロック 2 行目: `utility/aircraft/altitudeDataBlockLabel.ts`（`Math.floor(ft / 100)` の FL 百）
- レーダーの管制メモ行: `utility/aircraft/atcClearanceMemoLine.ts` の `flHundreds`
- 機体選択時の ControlAircraft 入力: `radarCanvas.tsx` が `instructedVector.altitude` を `Math.round` してから入れる
- STCA の垂直 ft: 既に `Math.round`（ラベルだけ直す）
- MSAW バナーは `msaFt` を数字として出さない（`MSA` / `LOW` のみ）
- `selectedGeo.altitude` は表示せず、ホールレグ既定の計算にだけ使う

### 課題

予測のみの行は、垂直が CPA なのか現在値なのかが現在欠如行と揃っていない。Instruction memo は実測高度が長い小数で見え、訓練表示として読めない。

### なぜ今か

#153 で現在行に `CPA H … V …` が入り、予測のみが取り残された。高度の生表示は表示層だけ直せばよく、API を触らず 1 PR に収まる。

---

## 方針

### 決定方針

1. **予測のみの STCA 行も、現在行の CPA 断片と同じにする。** 例: `CPA H 2.5 NM V 400 ft / req 3.0 NM TERMINAL · R72 · TCPA 30s`。`formatConflictPairLine` だけを変えればバナーと選択パネルは両方直る。現在欠如行の書式は維持する。
2. **フィート表示は整フィートにする。** 単一の表示用ヘルパ（例: `Math.round` した整数を出す。非有限は出さないか `—`）を定義源にする。Instruction memo の Current state / Recorded memo / 入力への現在値コピーに必ず使う。同じ 2 行の地速・針路も整数（kt / °）にする。フライトプラン設定の Alt (ft)・巡航高度、フライトプランパネルの制約高度も、出すときは同じヘルパ（または同等の整フィート）にする。`POST` する値の意味は変えない（memo の RECORD は既に `Math.round`）。
3. **既存の FL 規約は残す。** データブロックと管制メモ行の百フィート表示は変えない。
4. **API とシミュレーションは変えない。** 位置 DTO、コンフリクト DTO、バックエンドの高度・CPA 計算を変えない。丸めは Frontend の表示（と表示用にコピーする入力の見え方）に閉じる。

丸めは JavaScript の `Math.round`（`.5` は正では +∞ 側。負は `Math.round(-1.5) === -1`）で固定し、テストでピンする。

### 検討した他案

| 案 | 判断 |
|---|---|
| A. フォーマッタとフィート表示ヘルパだけ直す（採用） | 定義源が少なく、API 不要。 |
| B. 予測行だけ直し、高度は後回し | 同じ表示一貫性の問題を残す。 |
| C. バックエンドで高度を整数にする | シミュレーションと API を変える。禁止。 |
| D. データブロックの FL 百も整フィートの生値に変える | 既存規約を壊す。却下。 |

### トレードオフ

表示が揃い、長い小数が消える。FL 行は従来どおり百フィート単位のままなので、そこでは 50 ft 未満の差は見えない（既存の意図）。

---

## 完了条件

1. **予測のみの STCA 行**が `CPA H {h} NM V {v} ft / req …` になる（`V` を `CPA` の外に置かない）。バナーと選択パネルは同じ文字列。現在欠如行は引き続き `CPA H … V …`。
2. **Instruction memo** の Current state と Recorded memo に、`11653.999999999904` のような生の高度を出さない。`.5` と負の境界を含む整フィート。Refresh inputs で入力欄に入る高度も整フィート。
3. **上記で挙げた他の生 ft 表示**（開始高度、巡航高度、制約高度）も、出すときは整フィート。FL 規約の行は変更なし。
4. **フロントのコンポーネント／純関数テスト**がラベルと丸めを固定する。少なくとも: 予測のみと現在欠如の STCA 書式、`11653.999999999904 → 11654`、`n.5` の正負、負の非 `.5`。Instruction memo の Current state が表示丸めを使うこと。
5. **バックエンドの挙動は変えない。** Backend のテスト差分をこの目的で出さない。
6. **Frontend README** の STCA 書式例（いま予測のみが `CPA H …` だけになっている箇所）と、Instruction memo が実測高度を出す旨を、整フィートに合わせて更新する。
7. **Frontend の typecheck / lint / format / jest / build が通る。** CI（Detect / Backend / Frontend / Docker Compose）が通る。

ミューテーションで落ちること:

- **M1**: 予測のみ行で `V` を `CPA` の外に戻す → 条件 1 のテストが失敗する。
- **M2**: Instruction memo が `currentState.altitude` を未丸めのまま出す → 条件 2 のテストが失敗する。
- **M3**: `.5` または負の丸めを切り捨て／切り上げに変える → 丸めテストが失敗する。

## 影響範囲

- **変えるもの**: `formatConflictPairLine` とテスト、Instruction memo とそのテスト、フィート表示ヘルパ、`positionToFormStrings` / 巡航高度表示 / `flightPlanDisplay` の高度文字列（表示のみ）、Frontend README、本 spec。
- **変えないもの**: Backend、位置・コンフリクト API、シミュレーション、既定サンプル、データブロック FL、管制メモ行の FL 規約、STCA の判定。
- **README**: `Frontend/README.md`（該当表示を書いている場合はルート README も）。

## 範囲外

- STCA の判定、DTO、危険度。
- データブロック / 管制メモ行の FL 百表示の変更。
- 緯度経度や TAS/IAS 全般の丸め（memo の同一ステータス行以外）。
- 高度の単位を FL 表示に統一し直すこと、磁方位、運用使用の主張。

## 検証

Frontend の当該テスト、lint / format / jest / build、CI。ブラウザで予測のみバナーと Instruction memo の Current state を目視（長い小数が無いこと、予測行が `CPA H … V …` であること）。

## 未解決事項

なし。丸めは `Math.round` で固定する。

## 関連ドキュメント

- [docs/DEVELOPMENT.md](../../docs/DEVELOPMENT.md)
- [spec/20261129-stca-current-violation/spec.md](../20261129-stca-current-violation/spec.md)
