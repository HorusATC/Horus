# Horus 検証マップ

ユーザーから見える機能ごとに 1 ファイル。コード・テスト・spec の場所と、`verify.mjs` で証明する観測可能な終状態を書く。`drive:` の先が実際に動く手順で、各ファイルの Sub-features ID は `verify.mjs drive` が必ず検査する。

## 前提

- 起動は `node .cursor/skills/verify-horus/verify.mjs up`、確認は `doctor`、終了は `down`。一連は `verify.mjs run`。
- 各 drive は自分の先頭でシナリオを読み込む。互いの状態に依存しない。
- 画面操作は ARIA role と名前、または `data-testid` で指す。座標は使わない（レーダーの機選択のみ走査）。

## Features

- [サンプルシナリオの開始](./sample-scenarios.md)
- [言語切替とアプリ内使い方ガイド](./i18n-help.md)
- [Operator の指示入力（高度・速度・針路）](./operator-instruction.md)
- [シミュレーションの開始・停止・倍速](./simulation-control.md)
- [ATIS（使用滑走路・風）](./atis-runway.md)
- [STCA コンフリクト表示](./conflict-alerts.md)
- [フライトプラン設定](./flight-plan-setup.md)
