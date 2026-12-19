# Horus: Agent Guidelines

日本のレーダー管制シミュレータ。Backend = Uranus（Spring Boot / Java）、Frontend = Omotenus（Next.js）。バージョン・コマンド・lint 規則の正はコードと設定（`Backend/build.gradle`、`Frontend/package.json`、`Frontend/.eslintrc.json`、`.github/workflows/`）。ここには書かない。

## 進め方

- 新機能・設計変更の前に spec を書く（`npm run spec:new <slug>`）。
- 画面や API の振る舞いを変えたら、完了と言う前に `node .cursor/skills/verify-horus/verify.mjs run` で動かして確かめる。
- `--no-verify` は使わない。PR 本文の必須節は `.github/scripts/check_pr_body.py`（CI: `pr-body.yml`）。

## 注意

- ドメイン定数は、型付きの単一ソース（Backend は `shared/constants/*`、Frontend は各カタログと型）に置く。
- 訓練用近似（間隔基準、MSAW 区域など）は公式基準ではない。その旨を保つ。
