#!/usr/bin/env python3
"""Validate required Horus PR body sections are present and non-placeholder.

Usage:
  PR_BODY='...' python3 .github/scripts/check_pr_body.py
  python3 .github/scripts/check_pr_body.py --self-test
  PR_BODY='...' BASE_SHA=<sha> python3 .github/scripts/check_pr_body.py --diff   # + diff gates
"""

from __future__ import annotations

import fnmatch
import json
import os
import re
import subprocess
import sys
from pathlib import Path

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

# Same-line reason only: do not let \s match a newline before the reason.
NASHI_WITH_REASON = re.compile(r"該当なし\s*[:：][ \t]*\S")
SPEC_NASHI_RE = re.compile(
    r"^(?:[-*][ \t]+|\*\*)?spec\s*[:：]\s*該当なし\s*[:：][ \t]*\S",
    re.M,
)
README_NASHI_RE = re.compile(
    r"^(?:[-*][ \t]+|\*\*)?README\s*[:：]\s*該当なし\s*[:：][ \t]*\S",
    re.M,
)
STAT_LINE_RE = re.compile(r"^.+\|\s*\d+\s*[+\-]*\s*$")
GIT_CMD_RE = re.compile(r"^(\$\s*)?git\s")
PATHISH_RE = re.compile(r"^[A-Za-z0-9_.@\-/*{}\[\]]+$")
BARE_DIR_NAMES = frozenset(
    {".cursor", ".github", "docs", "scripts", "aip", "Frontend", "Backend", "spec"}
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
    if re.fullmatch(r"```(?:\w*)\s*\n?\s*TODO\s*\n?```", text, flags=re.I):
        return True
    if re.fullmatch(r"`+\s*TODO\s*`+", text, flags=re.I):
        return True
    fence = re.search(r"```(?:\w*)\s*\n(.*?)```", text, flags=re.S)
    if fence:
        inner = fence.group(1).strip()
        if inner.upper() == "TODO" and strip_comments(
            text[: fence.start()] + text[fence.end() :]
        ) == "":
            return True
    if "|" in text and "TODO" in text:
        if TEMPLATE_TABLE_TODO.search(text):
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
    """True when the section is only 「該当なし」/「該当なし:」with no same-line reason."""
    if re.fullmatch(r"該当なし\s*[:：]?\s*", text):
        return True
    if re.match(r"該当なし\s*[:：][ \t]*$", text):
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
            if re.match(r"該当なし\s*[:：][ \t]*\S", text):
                continue
        if is_placeholder(text):
            failures.append(f"{h} (empty or template placeholder)")
    return failures


# ---------------------------------------------------------------------------
# Diff gates (need the PR's changed files and diff; run with --diff)
# ---------------------------------------------------------------------------

PRODUCTION_RE = re.compile(
    r"^(Backend/src/main/|Frontend/(app|components|utility|context)/)"
)
TEST_FILE_RE = re.compile(r"(^Backend/src/test/|\.test\.tsx?$|\.spec\.tsx?$)")
README_RE = re.compile(r"(^|/)README(\.md)?$|^docs/")
SPEC_PATH_RE = re.compile(r"spec/\d{8}-[\w-]+/spec\.md")
ASSERTION_RE = re.compile(
    r"\b(expect\(|assert\w*\(|assertThat\(|\.toBe\w*\(|\.toEqual\(|\.toHaveBeen\w*\(|"
    r"isEqualTo\(|isCloseTo\(|within\(|offset\(|Offset\.|delta|tolerance|\.skip\(|@Disabled|xit\()",
    re.I,
)


def is_production(path: str) -> bool:
    return bool(PRODUCTION_RE.match(path)) and not TEST_FILE_RE.search(path)


def section_text(body: str, heading: str) -> str:
    raw = parse_sections(body).get(heading)
    return strip_comments(raw) if raw is not None else ""


def looks_like_untouch_path(tok: str) -> bool:
    if not tok or not PATHISH_RE.match(tok):
        return False
    if "/" in tok or "*" in tok:
        return True
    if re.search(r"\.\w{1,10}$", tok):
        return True
    return tok in BARE_DIR_NAMES


def untouched_paths(body: str) -> list[str]:
    """Paths listed under 「触れないファイル」.

    Accepts list items, backticked paths, bare filenames, table-row cells, and
    plain path lines. Skips ``git diff --stat`` command lines and
    ``path | N +--`` stat output (the template asks authors to paste those).
    """
    text = section_text(body, "## 触れないファイル")
    out: list[str] = []
    for line in text.splitlines():
        s = line.strip()
        if not s or s.startswith("```") or s.startswith("(") or s.startswith("（"):
            continue
        if s.startswith("#") and not looks_like_untouch_path(s.lstrip("#").strip()):
            continue
        if GIT_CMD_RE.match(s) or s.endswith("\\"):
            continue
        if STAT_LINE_RE.match(s):
            continue
        if s.startswith("|"):
            for cell in s.strip().strip("|").split("|"):
                tok = cell.strip().strip("`")
                if looks_like_untouch_path(tok):
                    out.append(tok)
            continue
        ticks = re.findall(r"`([^`]+)`", s)
        if ticks:
            for t in ticks:
                tok = t.strip()
                if looks_like_untouch_path(tok):
                    out.append(tok)
            continue
        s2 = re.sub(r"^[-*][ \t]+", "", s)
        s2 = re.sub(r"^\*\*(.+?)\*\*$", r"\1", s2).strip()
        token = s2.split()[0].rstrip("\\").strip("`")
        if looks_like_untouch_path(token):
            out.append(token)
    return out


def removed_assertion_lines(
    diff_by_file: dict[str, str],
    new_files: set[str],
    skip_paths: set[str] | None = None,
) -> list[str]:
    """Removed assertion lines in pre-existing test files that were not re-added verbatim.

    Pure ``git mv`` (R100) paths are skipped. Known limits: does not flag constant-only
    changes or helpers extracted without deleting an assertion line.
    """
    skip = skip_paths or set()
    hits: list[str] = []
    for path, diff in diff_by_file.items():
        if not TEST_FILE_RE.search(path) or path in new_files or path in skip:
            continue
        removed, added = [], set()
        for ln in diff.splitlines():
            if ln.startswith("---") or ln.startswith("+++"):
                continue
            norm = re.sub(r"\s+", " ", ln[1:]).strip()
            if ln.startswith("-") and ASSERTION_RE.search(ln):
                removed.append(norm)
            elif ln.startswith("+"):
                added.add(norm)
        hits += [f"{path}: {r}" for r in removed if r not in added]
    return hits


def validate_diff_gates(
    body: str,
    changed: list[str],
    diff_by_file: dict[str, str],
    new_files: set[str],
    skip_weaken_paths: set[str] | None = None,
) -> list[str]:
    failures: list[str] = []
    for pat in untouched_paths(body):
        hit = [
            f
            for f in changed
            if fnmatch.fnmatch(f, pat)
            or f == pat
            or f.startswith(pat.rstrip("/") + "/")
            or Path(f).name == pat
        ]
        if hit:
            failures.append(f"触れないファイル lists {pat} but the diff changes {hit[0]}")
    weakened = removed_assertion_lines(diff_by_file, new_files, skip_weaken_paths)
    if weakened and section_text(body, "## 既存テストの変更") in ("", "なし"):
        failures.append(
            "既存テストの変更 is なし but existing assertions were removed/changed: "
            + weakened[0]
        )
    production = [f for f in changed if is_production(f)]
    if production:
        plain = strip_comments(body)
        linked = [m for m in SPEC_PATH_RE.findall(plain) if m in changed or os.path.exists(m)]
        if not linked and not SPEC_NASHI_RE.search(plain):
            failures.append(
                "production code changed but the body names no existing spec/<dir>/spec.md "
                "(or a line 'spec: 該当なし: <理由>')"
            )
        if not any(README_RE.search(f) for f in changed) and not README_NASHI_RE.search(
            plain
        ):
            failures.append(
                "production code changed but no README*.md / docs/ file changed "
                "(or a line 'README: 該当なし: <理由>')"
            )
    return failures


def git_inputs(
    base: str,
) -> tuple[list[str], dict[str, str], set[str], set[str]]:
    def git(*args: str) -> str:
        return subprocess.run(
            ["git", *args], check=True, capture_output=True, text=True
        ).stdout

    rng = f"{base}...HEAD"
    changed: list[str] = []
    new_files: set[str] = set()
    skip_weaken: set[str] = set()
    # -M100% so a pure git mv is R100, not delete+add (WEAKEN must not fire)
    for ln in git("diff", "--name-status", "-M100%", rng).splitlines():
        cols = ln.split("\t")
        status = cols[0]
        if status.startswith("R"):
            score = int(re.sub(r"\D", "", status) or "0")
            old, new = cols[1], cols[2]
            changed.append(new)
            if score == 100:
                skip_weaken.add(old)
                skip_weaken.add(new)
            else:
                # content changed in the rename — check the new path only
                pass
        else:
            path = cols[1]
            changed.append(path)
            if status.startswith("A"):
                new_files.add(path)
    diff_by_file = {
        f: git("diff", "-U0", "-M100%", rng, "--", f)
        for f in changed
        if TEST_FILE_RE.search(f) and f not in skip_weaken
    }
    return changed, diff_by_file, new_files, skip_weaken


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        return run_self_test()
    body = os.environ.get("PR_BODY") or ""
    failures = validate_pr_body(body)
    if "--diff" in argv and not failures:
        base = os.environ.get("BASE_SHA") or "origin/main"
        changed, diff_by_file, new_files, skip_weaken = git_inputs(base)
        failures = validate_diff_gates(
            body, changed, diff_by_file, new_files, skip_weaken
        )
    if failures:
        print("PR body check failed:")
        for f in failures:
            print(f"  - {f}")
        return 1
    print("All required PR sections are present and non-empty.")
    return 0


def run_diff_gate_self_test(filled: str) -> None:
    prod = "Backend/src/main/java/x/Foo.java"
    test = "Backend/src/test/java/x/FooTest.java"
    spec = "spec/20261206-x/spec.md"
    ok_body = filled + "\n関連 spec: " + spec + "\nREADME: 該当なし: 内部のみ\n"
    changed = [prod, test, spec]
    assert validate_diff_gates(ok_body, changed, {}, {test, spec}) == []

    bad = ok_body.replace("(empty diff)", "Backend/src/main/**\n")
    assert any(
        "触れないファイル" in f for f in validate_diff_gates(bad, changed, {}, set())
    ), "untouch"
    clean = ok_body.replace("(empty diff)", "Frontend/**\n")
    assert validate_diff_gates(clean, changed, {}, set()) == []

    # UNTOUCH: git diff --stat output must not be treated as paths
    stat_body = ok_body.replace(
        "(empty diff)",
        "Frontend/components/foo.tsx | 10 +++++-----\nFrontend/**\n",
    )
    # foo.tsx was changed but the | stat line is skipped; Frontend/** is listed and must fail
    assert "Frontend/components/foo.tsx" not in untouched_paths(stat_body)
    assert "Frontend/**" in untouched_paths(stat_body)
    assert validate_diff_gates(
        ok_body.replace("(empty diff)", "Frontend/components/foo.tsx | 10 +++\n"),
        changed + ["Frontend/components/foo.tsx"],
        {},
        set(),
    ) == []

    # backticked path
    tick = ok_body.replace("(empty diff)", "`Backend/src/main/java/x/Foo.java`\n")
    assert any(
        "触れないファイル" in f for f in validate_diff_gates(tick, changed, {}, set())
    ), "untouch-tick"
    # bare filename (basename match)
    bare = ok_body.replace("(empty diff)", "Foo.java\n")
    assert "Foo.java" in untouched_paths(bare)
    assert any(
        "触れないファイル" in f
        for f in validate_diff_gates(
            bare, ["Backend/src/main/java/x/Foo.java"], {}, set()
        )
    ), "untouch-bare"
    # table-row path
    table = ok_body.replace(
        "(empty diff)", "| Backend/src/main/** | pin |\n| --- | --- |\n"
    )
    assert "Backend/src/main/**" in untouched_paths(table)

    d = "--- a/t\n+++ b/t\n-    expect(x).toBeCloseTo(1.5, 2);\n+    expect(x).toBeCloseTo(1.5, 0);\n"
    assert any(
        "既存テストの変更" in f
        for f in validate_diff_gates(ok_body, changed, {test: d}, set())
    ), "weaken"
    moved = "--- a/t\n+++ b/t\n-    expect(x).toBe(1);\n+  expect(x).toBe(1);\n"
    assert validate_diff_gates(ok_body, changed, {test: moved}, set()) == []
    explained = ok_body.replace(
        "## 既存テストの変更\nなし",
        "## 既存テストの変更\nFooTest: 許容差を spec 4-2 に合わせた",
    )
    assert validate_diff_gates(explained, changed, {test: d}, set()) == []
    assert validate_diff_gates(ok_body, changed, {test: d}, {test}) == []

    # pure git mv (R100): do not WEAKEN
    old_t, new_t = "Backend/src/test/java/x/OldTest.java", "Backend/src/test/java/x/NewTest.java"
    assert (
        validate_diff_gates(
            ok_body,
            [prod, new_t, spec],
            {old_t: d},
            set(),
            skip_weaken_paths={old_t, new_t},
        )
        == []
    ), "weaken-git-mv"

    no_spec = ok_body.replace("関連 spec: " + spec, "")
    assert any(
        "spec" in f for f in validate_diff_gates(no_spec, [prod, test], {}, set())
    ), "spec"
    na_spec = no_spec + "\nspec: 該当なし: 1 行の typo 修正\n"
    assert not any(
        "spec" in f for f in validate_diff_gates(na_spec, [prod, test], {}, set())
    )
    # bullet / bold prefixes
    for line in (
        "- spec: 該当なし: typo\n",
        "* spec: 該当なし: typo\n",
        "**spec: 該当なし: typo**\n",
    ):
        assert not any(
            "spec" in f
            for f in validate_diff_gates(no_spec + "\n" + line, [prod, test], {}, set())
        ), line
    # empty reason on its own line must not count (\\s must not span newline)
    empty_reason = no_spec + "\nspec: 該当なし:\nnext line looks like a reason\n"
    assert any(
        "spec" in f
        for f in validate_diff_gates(empty_reason, [prod, test], {}, set())
    ), "empty-nashi-reason"
    assert validate_diff_gates(no_spec, [test], {}, set()) == []

    hint = no_spec + "\n<!-- spec: 該当なし: x -->\n"
    assert any(
        "spec" in f for f in validate_diff_gates(hint, [prod, test], {}, set())
    ), "comment"

    no_readme = ok_body.replace("README: 該当なし: 内部のみ", "")
    assert any(
        "README" in f for f in validate_diff_gates(no_readme, changed, {}, set())
    ), "readme"
    assert validate_diff_gates(no_readme, changed + ["Backend/README.md"], {}, set()) == []
    for line in (
        "- README: 該当なし: internal\n",
        "* README: 該当なし: internal\n",
        "**README: 該当なし: internal**\n",
    ):
        assert not any(
            "README" in f
            for f in validate_diff_gates(no_readme + "\n" + line, changed, {}, set())
        ), line


def run_historical_pr_fixtures() -> None:
    """#157–#164 and #166 bodies must PASS headings + diff gates (empty assertion diffs)."""
    root = Path(__file__).resolve().parent / "pr_body_fixtures"
    for n in (157, 158, 159, 160, 161, 162, 163, 164, 166):
        body = (root / f"pr{n}.md").read_text()
        meta = json.loads((root / f"pr{n}.json").read_text())
        vb = validate_pr_body(body)
        assert vb == [], f"pr{n} validate_pr_body: {vb}"
        vg = validate_diff_gates(
            body, meta["changed"], {}, set(meta.get("new_files") or [])
        )
        assert vg == [], f"pr{n} validate_diff_gates: {vg}"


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

    run_diff_gate_self_test(filled)
    run_historical_pr_fixtures()
    print("check_pr_body self-test: ok")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
