# Horus: Agent Guidelines

日本のレーダー管制シミュレータ。Backend = Uranus（Spring Boot / Java）、Frontend = Omotenus（Next.js）。バージョン・コマンド・lint 規則の正はコードと設定（`Backend/build.gradle`、`Frontend/package.json`、`Frontend/.eslintrc.json`、`.github/workflows/`）。ここには書かない。Java は 21 のみ（22 / 24 は使わない）。

## 進め方

- 新機能・設計変更の前に spec を書く（`npm run spec:new <slug>`、書式は `docs/DEVELOPMENT.md`）。
- コードを変えたら、該当する README（ルート / Backend / Frontend）を同じ変更で更新する。
- フックと CI が最終ゲート。`--no-verify` は使わない。PR 本文の必須節は `.github/PULL_REQUEST_TEMPLATE.md`。判断ゲートは `.cursor/rules/pr-quality-gates.mdc`（R1–R10）。

## テスト（レビューで繰り返し落ちた点）

- 変えた振る舞いごとに、戻すと落ちるテストを書く。コンポーネントやハンドラ越しに確かめる。テストは製品コードを import し、ロジックをコピーしない。
- 2 値のどちらを使ったかを見るテストは、2 値が異なる fixture にする。「ちょうど」は境界そのもの（許容誤差なし）で固定し、`<` と `<=` を内側・境界・外側で分ける。
- 入力欄は、確定経路（blur / Enter / ボタン / 他欄の blur）ごとに、受理と拒否の両方をテストする（`Frontend/test-utils/commit.ts`）。表示は送信値を変えない。
- 新しいエラー表示は、編集・対象の切替・成功のそれぞれで消えることをテストする。
- 既存テストの期待値・許容差を、spec にない理由で弱めない。
- README と PR 本文には、最終 head で測った事実だけを書く。未実装を書かない。

## 注意

- ドメイン定数は、型付きの単一ソース（Backend は `shared/constants/*`、Frontend は各カタログと型）に置く。`config/globals/GlobalConstants` は参照ゼロの遺物。
- 訓練用近似（間隔基準、MSAW 区域など）は公式基準ではない。その旨を保つ。

## 構造ルール（spec 20261206-code-rule-checks のマージ後に、この節ごと削除）

- 依存は一方向（Clean Architecture）: `domain` は Spring に依存せず、`domain` / `application` は `interfaces` / `infrastructure` に依存を足さない。
- API 境界の `@RequestBody` には `@Valid` を付ける。`javax.*` ではなく `jakarta.*`。
- `<input type="number">` を増やさない。
