#!/usr/bin/env python3
"""Validate required Horus PR body sections are present and non-placeholder.

Usage:
  PR_BODY='...' python3 .github/scripts/check_pr_body.py
  python3 .github/scripts/check_pr_body.py --self-test
"""

from __future__ import annotations

import os
import re
import sys

HEADINGS = [
    "## 反証テスト",
    "## 確定経路",
    "## 変異テスト（変更行）",
    "## 既存テストの変更",
    "## 触れないファイル",
]

TEMPLATE_TABLE_TODO = re.compile(
    r"\|\s*TODO\s*\|\s*TODO\s*\|\s*TODO\s*\|",
    re.I,
)


def strip_comments(raw: str) -> str:
    return re.sub(r"<!--.*?-->", "", raw, flags=re.S).strip()


def parse_sections(body: str) -> dict[str, str]:
    parts = re.split(r"(?=^## )", body, flags=re.M)
    sections: dict[str, str] = {}
    for part in parts:
        for h in HEADINGS:
            if part.startswith(h + "\n") or part.startswith(h + "\r") or part == h:
                sections[h] = part[len(h) :]
                break
            if part.startswith(h):
                rest = part[len(h) :]
                if rest == "" or rest[0] in "\r\n":
                    sections[h] = rest
                    break
    return sections


def is_placeholder(text: str) -> bool:
    if not text:
        return True
    if text == "TODO" or text.startswith("TODO\n"):
        return True
    # Fenced code whose only content is TODO (PR template 「触れないファイル」)
    if re.fullmatch(r"```(?:\w*)\s*\n?\s*TODO\s*\n?```", text, flags=re.I):
        return True
    if re.fullmatch(r"`+\s*TODO\s*`+", text, flags=re.I):
        return True
    # Bare TODO inside a fence with optional language tag / blank lines
    fence = re.search(r"```(?:\w*)\s*\n(.*?)```", text, flags=re.S)
    if fence:
        inner = fence.group(1).strip()
        if inner.upper() == "TODO" and strip_comments(
            text[: fence.start()] + text[fence.end() :]
        ) == "":
            return True
    # Table whose data cells are only TODO (PR template 反証/確定経路)
    if "|" in text and "TODO" in text:
        if TEMPLATE_TABLE_TODO.search(text):
            # If every pipe-row data cell is TODO / empty / header labels, treat as template
            rows = [
                ln
                for ln in text.splitlines()
                if ln.strip().startswith("|")
                and not re.match(r"^\s*\|?\s*[-:]+", ln.strip())
            ]
            data_rows = []
            for i, ln in enumerate(rows):
                cells = [c.strip() for c in ln.strip().strip("|").split("|")]
                if i == 0 and cells and not any(c.upper() == "TODO" for c in cells):
                    continue
                data_rows.append(cells)
            if data_rows and all(
                all(c.upper() == "TODO" or c == "" for c in row) for row in data_rows
            ):
                return True
    return False


def nashi_without_reason(text: str) -> bool:
    """True when the section is only 「該当なし」/「該当なし:」with no reason."""
    if re.fullmatch(r"該当なし\s*[:：]?\s*", text):
        return True
    if re.match(r"該当なし\s*[:：]\s*$", text):
        return True
    return False


def validate_pr_body(body: str) -> list[str]:
    """Return a list of failure messages; empty means OK."""
    failures: list[str] = []
    if not (body or "").strip():
        return ["PR body is empty"]

    missing = [h for h in HEADINGS if h not in body]
    if missing:
        return [f"Missing required heading: {h}" for h in missing]

    sections = parse_sections(body)
    for h in HEADINGS:
        raw = sections.get(h)
        if raw is None:
            failures.append(f"{h} (section not parsed)")
            continue
        text = strip_comments(raw)
        if h == "## 既存テストの変更" and text == "なし":
            continue
        if h in ("## 反証テスト", "## 確定経路"):
            if nashi_without_reason(text):
                failures.append(f"{h} (該当なし without reason)")
                continue
            if re.match(r"該当なし\s*[:：]\s*\S", text):
                continue
        if is_placeholder(text):
            failures.append(f"{h} (empty or template placeholder)")
    return failures


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        return run_self_test()
    body = os.environ.get("PR_BODY") or ""
    failures = validate_pr_body(body)
    if failures:
        print("PR body check failed:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("All required PR sections are present and non-empty.")
    return 0


def run_self_test() -> int:
    filled = """## 反証テスト
| 振る舞い | 戻し方 | 落ちるテスト |
| a | b | c |
## 確定経路
該当なし: 入力欄を変えていない
## 変異テスト（変更行）
utility 0 unkilled
## 既存テストの変更
なし
## 触れないファイル
```
(empty diff)
```
"""
    assert validate_pr_body(filled) == [], validate_pr_body(filled)

    # Full template-like bodies for each of the five sections
    template_anti = """## 反証テスト
| 振る舞い | 戻し方 | 落ちるテスト |
|----------|--------|--------------|
| TODO | TODO | TODO |
## 確定経路
該当なし: ok
## 変異テスト（変更行）
ok
## 既存テストの変更
なし
## 触れないファイル
```
done
```
"""
    assert any("反証テスト" in f for f in validate_pr_body(template_anti)), validate_pr_body(
        template_anti
    )

    template_path = """## 反証テスト
| a | b | c |
| 1 | 2 | 3 |
## 確定経路
| 欄 | 経路 | テスト |
|----|------|--------|
| TODO | TODO | TODO |
## 変異テスト（変更行）
ok
## 既存テストの変更
なし
## 触れないファイル
```
done
```
"""
    assert any("確定経路" in f for f in validate_pr_body(template_path)), validate_pr_body(
        template_path
    )

    template_mut = """## 反証テスト
| a | b | c |
| 1 | 2 | 3 |
## 確定経路
該当なし: ok
## 変異テスト（変更行）
TODO
## 既存テストの変更
なし
## 触れないファイル
```
done
```
"""
    assert any("変異テスト" in f for f in validate_pr_body(template_mut)), validate_pr_body(
        template_mut
    )

    # 既存テストの変更: empty / TODO fails; 「なし」 ok (already in filled)
    template_exist = """## 反証テスト
| a | b | c |
| 1 | 2 | 3 |
## 確定経路
該当なし: ok
## 変異テスト（変更行）
ok
## 既存テストの変更
TODO
## 触れないファイル
```
done
```
"""
    assert any(
        "既存テストの変更" in f for f in validate_pr_body(template_exist)
    ), validate_pr_body(template_exist)

    template_untouched = """## 反証テスト
| a | b | c |
| 1 | 2 | 3 |
## 確定経路
該当なし: ok
## 変異テスト（変更行）
ok
## 既存テストの変更
なし
## 触れないファイル

```
TODO
```
"""
    assert any(
        "触れないファイル" in f for f in validate_pr_body(template_untouched)
    ), validate_pr_body(template_untouched)

    # 該当なし without reason
    nashi = """## 反証テスト
該当なし:
## 確定経路
該当なし: ok
## 変異テスト（変更行）
ok
## 既存テストの変更
なし
## 触れないファイル
```
done
```
"""
    assert any(
        "該当なし without reason" in f for f in validate_pr_body(nashi)
    ), validate_pr_body(nashi)

    nashi2 = """## 反証テスト
| a | b | c |
| 1 | 2 | 3 |
## 確定経路
該当なし
## 変異テスト（変更行）
ok
## 既存テストの変更
なし
## 触れないファイル
```
done
```
"""
    assert any(
        "該当なし without reason" in f for f in validate_pr_body(nashi2)
    ), validate_pr_body(nashi2)

    print("check_pr_body self-test: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
