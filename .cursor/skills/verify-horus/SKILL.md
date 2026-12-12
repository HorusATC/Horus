---
name: verify-horus
description: Horus（Backend Uranus + Frontend Omotenus）を実際に起動し、ブラウザと API で変更の動作を証明する。画面や API の振る舞いを変えたあと、完了と言う前、「動作確認して」と言われたときに使う。
---

# verify-horus

全コマンドはリポジトリルートで実行する。Java 21、Node.js 20 以上、Google Chrome（または `HORUS_VERIFY_CHROME` に実行ファイル）が要る。初回の `drive` が `npm ci`（`playwright-core` のみ）を自動で行う。

```bash
node .cursor/skills/verify-horus/verify.mjs run [feature…]
```

`run` は up → drive → down を 1 回で行い、down は失敗しても必ず実行する。1 件でも FAIL なら終了コード 1。feature を省くと全部。一覧は `features/README.md`。

## Launch

- `node .cursor/skills/verify-horus/verify.mjs up`。`scripts/dev-up.sh` を起動し、`Horus is ready.` と Frontend 経由の `/api/atis` 往復が通るまで待つ。空の状態から使える（Backend はメモリ上、サンプルは各 drive が読み込む）。
- ポートは `HORUS_BACKEND_PORT`（既定 8080）と `HORUS_FRONTEND_PORT`（既定 3333）。使用中なら起動を拒否する。他人のプロセスは止めない。
- 1 チェックアウトにつき 1 スタック（状態は `.verify/` に置く）。並走するなら別の worktree と別ポートを使う。
- Docker Compose で上げた場合は `up` の代わりに `docker compose up --build -d`、`drive --url http://localhost:3333 [feature…]`、`docker compose down` を使う。

## Doctor

`node .cursor/skills/verify-horus/verify.mjs doctor`（読み取りのみ）。起動プロセスが生きている、2 ポートの待受がこのスタックの子孫である（待受 PID は `lsof` → `ss` → Linux `netstat`）、`/docs.html` が 200、`/api/atis` が Backend の一覧を返す、HEAD と `Backend/` の差分が起動時と同じ、を確かめる。何か変なら最初にこれを実行する。Backend を変えたら `down` して `up` し直す（Frontend は hot reload）。

## Drive

`node .cursor/skills/verify-horus/verify.mjs drive [feature…]`。各 feature の手順は `drive/<feature>.mjs`、期待する終状態は `features/<feature>.md`。drive は実際の画面操作（ARIA role と名前、`data-testid`）で操作し、結果を位置 API・ATIS API・コンフリクト API で読み直す。`features/<feature>.md` の Sub-features ID が 1 つでも assert されなければ FAIL。

## Evidence

`.verify/evidence/<時刻>/<feature>/*.png` と `.verify/evidence/<時刻>/results.json`、ログは `.verify/logs/`。PR には `drive` の末尾（`N/N checks passed`）と、変更した機能の PNG を添える。`.verify/` は gitignore 済みで、`down` は消さない。

証明の基準:

- 内部の setter やテスト専用 API で状態を作らない。画面で操作し、API で結果を確かめる。
- 画面の表示だけで済ませない。API の値を第二の目で読む。
- 変えた機能が `features/` に無ければ、同じ変更で feature ファイルと drive を足す（`scripts/check-doc-facts.mjs` が漏れを落とす）。

## Cleanup

`node .cursor/skills/verify-horus/verify.mjs down`。起動時に記録したプロセスの子孫だけを止め、2 ポートが空くのを確かめる。失敗した drive のあとも実行する。
