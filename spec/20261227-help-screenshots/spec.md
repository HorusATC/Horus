# /help usage-guide screenshots（spec-113）

## メタデータ

- **Status**: Done
- **Author**: Cursor Agent（PdM 決定 D1–D5 反映）
- **Date**: 2026-12-27
- **関連**: ユーザー要望「使い方ガイドにスクリーンショット」
- **リポジトリ配置**: `spec/20261227-help-screenshots/spec.md`
- **前提 main**: `23f2af01726a26a719816dab82ca47315b4843b3`
- **スロット**: Frontend のみ。Backend / OpenAPI / 生成型は非変更。

## 概要

アプリ内使い方ガイド `/help` の該当セクションに、再生可能な Playwright キャプチャ由来の WebP を埋め込む。UI 変更時は `npm run help:screenshots` で `Frontend/public/help/` を再生成できる。

## 背景・課題

### 現状

- `/help` は ja/en の静的テキストのみで、画面の見た目を示さない。

### 課題（Problem Statement）

- 初見利用者が Controller / Operator / Setup / 気象などの UI を文章だけで想像しにくい。

### なぜ今か（Motivation）

- プロダクトオーナーが使い方ガイドへのスクリーンショットと再生成手順を明示要求（spec-113）。

---

## 方針

### 決定方針（Decision）— PdM D1–D5

1. **D1 Generator**: 既存の Playwright verify-horus（`.cursor/skills/verify-horus/` の stack/harness）を再利用する sibling スクリプト `Frontend/scripts/capture-help-screenshots.mjs`（`npm run help:screenshots`）。スタック起動・同梱サンプル（気象は `tokyo-weather-scenario`）で固定 viewport・`deviceScaleFactor` 2 の WebP を `Frontend/public/help/` に確定名で出力。コマンドは `Frontend/README.md` に記載。目標サイズは各ファイルおおむね 300 KB 未満。寸法 JSON は実ファイルの画素サイズと一致させる。
2. **D2 Coverage**: トップ、Flight Plan Setup（経路編集が見える状態）、Controller レーダー（交通＋データブロック）、指示メモ、気象レイヤー、Operator（操縦入力と AUTO SPAWN を別画像）、Session recording（WEATHER ALERTS 展開・実アラート行）を関連 `/help` セクションへ配置。スクロール領域の切り出しは可視領域とスクロール容器・viewport の交差に限る。
3. **D3 Locales**: Controller / Operator / レーダー系は英語のみのため共有 WebP を両ロケールで表示。トップと Flight Plan Setup は ja/en を別キャプチャし、現在ロケールに合わせる。
4. **D4 Presentation**: `helpGuide` 内で翻訳 alt（型付き辞書）、`loading="lazy"`、intrinsic CSS 幅を上限にした `max-width`（狭い切り出しを拡大しない）と中央寄せ、intrinsic width/height。`next/image` を静的 `public/help` 向けに使用（lint 例外なし）。
5. **D5 Tests**: 各セクションの src/alt（ロケール別）、参照ファイルが `public/help` に存在すること、`helpScreenshotDimensions.json` が WebP 実寸と一致することの Jest。既存 `/help` 文言・構成は不変。

### 検討した他案（Alternatives Considered）

- **案 A**: 手動スクリーンショットのみコミット。採用しない理由: UI 変更時の再生成が破綻する（D1）。
- **案 B**: 動画埋め込み。採用しない理由: ガイドは静止画 1 枚/節で足り、容量と再生制御が増える。

### トレードオフ（Trade-offs）

- **メリット**: ガイドが画面実体を示し、キャプチャをスクリプトで再現できる。
- **デメリット / 受容する制約**: WebP のバイナリ差分が PR に載る。再生成にはローカルでスタック起動が必要。

### 非目標（Non-goals）

- Backend / OpenAPI / 生成型の変更
- `japan-outline.json` / RoutePreviewMap / atsRoutesLoader の変更（別レーン）
- Controller / Operator 本文の i18n

---

## 完了条件（Success Criteria）

- [x] D1–D5
- [x] Jest: セクション画像の src/alt、参照ファイル存在、寸法 JSON と WebP 実寸の一致
- [x] Frontend `npm test` / build、Backend `./gradlew test`
- [x] `/help` 1440×900 の ja/en レビュー用スクショ
- [x] child spec・`spec/spec.md`・README（ルート / Backend / Frontend）

---

## 影響範囲

- **Frontend help / i18n**: `helpSections`・辞書 alt・`helpGuide`・`public/help/*.webp`
- **Frontend scripts**: `capture-help-screenshots.mjs`、`npm run help:screenshots`
- **Docs**: 本 spec、`spec/spec.md`、ルート / Backend / Frontend README
- **触れない**: Backend 本番コード、OpenAPI、`japan-outline.json`、RoutePreviewMap、atsRoutesLoader

---

## 実装計画

### Phase 1

1. キャプチャスクリプトと WebP
2. help セクション配線・辞書・next/image
3. Jest・ドキュメント・レビュー用スクショ

---

## 検証

- [x] `npm test` / `npm run build`
- [x] `./gradlew test`（Backend）
- [x] `/help` で ja/en 切替時にロケール画像が切り替わること

---

## 未解決事項（Unresolved Questions）

なし（D1–D5 で固定）
