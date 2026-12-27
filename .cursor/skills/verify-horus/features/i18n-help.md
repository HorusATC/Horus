---
code:
  - Frontend/app/help/page.tsx
  - Frontend/app/page.tsx
  - Frontend/app/providers.tsx
  - Frontend/components/helpGuide.tsx
  - Frontend/components/languageSwitcher.tsx
  - Frontend/context/localeContext.tsx
  - Frontend/utility/i18n/messages.ts
tests:
  - Frontend/app/homePage.test.tsx
  - Frontend/components/helpGuide.test.tsx
  - Frontend/components/languageSwitcher.test.tsx
  - Frontend/context/localeContext.test.tsx
  - Frontend/utility/i18n/translate.test.ts
spec:
  - spec/20261227-i18n-usage-guide/spec.md
drive: .cursor/skills/verify-horus/drive/i18n-help.mjs
---

# 言語切替とアプリ内使い方ガイド

トップと `/help` で ja/en を切り替え、使い方ガイドの各セクションを読める。

## Sub-features

- `home-help-link` トップに `/help` へのリンクと 日本語/EN 切替がある。
- `help-sections-ja` `/help` が日本語で 9 セクションと戻るリンクを出す。
- `help-sections-en` EN に切り替えると英語タイトルと Contents が出る。

## How to get to it (user POV)

- トップ `/` の「使い方 / HOW TO USE」を開く。
- 右上の 日本語 / EN で言語を切り替える。

## Driving it with verify.mjs

前提: `node .cursor/skills/verify-horus/verify.mjs doctor` が ok。

- **実行。** `node .cursor/skills/verify-horus/verify.mjs drive i18n-help`。上記の各 ID が PASS し、スクリーンショットと結果 JSON が `.verify/evidence/<時刻>/i18n-help/` に残る。
- 証拠: `home.png`、`help-ja.png`、`help-en.png`。

## Gotchas

- 初回描画は常に `ja`。localStorage の復元はマウント後。
- Controller / Operator は意図的に英語のまま。Flight Plan Setup の言語切替は `flight-plan-setup` で確かめる。
