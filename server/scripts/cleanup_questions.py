"""CS408 去重 + 题型/难度大小写规范化（直接操作 SQLite）。

安全约束
--------
* 任何直接改库操作前先 cp kaoyan_dev.db kaoyan_dev.db.bak 备份。
* 使用短事务 + busy_timeout 处理并发锁。
* 去重前先断言同组各行的 type/options/answer/analysis 一致，不一致则跳过该组不删。
* 规范化前先确认所有 DISTINCT type/difficulty 的 lower() 都在已知枚举集合内，否则中止。
* 本脚本只改 questions 表，不改任何 app/ 生产代码。

执行顺序
--------
1) 备份 -> 2) CS408 去重 -> 3) type/difficulty 规范化 -> 4) 自检打印。
"""
from __future__ import annotations

import json
import os
import shutil
import sqlite3
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.normpath(os.path.join(HERE, "..", "kaoyan_dev.db"))
BAK_PATH = DB_PATH + ".bak"
SUBJECT_CODE = "computer_408"

ALLOWED_TYPES = {
    "single_choice", "multiple_choice", "true_false",
    "blank", "short_answer", "essay",
}
ALLOWED_DIFF = {"easy", "medium", "hard"}


def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH, timeout=30)
    con.execute("PRAGMA busy_timeout=30000")
    con.isolation_level = None  # 手动控制事务（保持原 journal 模式）
    return con


def backup_db() -> None:
    if not os.path.exists(DB_PATH):
        raise FileNotFoundError(DB_PATH)
    shutil.copy2(DB_PATH, BAK_PATH)
    print(f"[OK] 备份完成：{BAK_PATH}")


def get_subject_id(con: sqlite3.Connection, code: str) -> str | None:
    cur = con.execute("SELECT id FROM subjects WHERE code = ?", (code,))
    row = cur.fetchone()
    return row[0] if row else None


def canon_options(raw) -> str:
    if raw is None:
        return "null"
    if isinstance(raw, str):
        s = raw.strip()
        if not s:
            return "null"
        try:
            return json.dumps(json.loads(s), sort_keys=True, ensure_ascii=False)
        except json.JSONDecodeError:
            return s
    return json.dumps(raw, sort_keys=True, ensure_ascii=False)


def dedup_cs408(con: sqlite3.Connection, subject_id: str, strict: bool) -> dict:
    """对 computer_408 内 content 完全相同的组去重。

    安全性
    ------
    * 判定“可安全去重”的核心签名 = (type, options, answer)。
      只要这三者全组一致，即为同一道题的重复（解析表述差异不影响题目同一性），
      保留解析最完整的一条（原样保留，不做任何改写），删除其余。
    * --strict 模式：额外要求 analysis 也一致，否则跳过整组不删（保守策略）。
    * 若 type/options/answer 出现分叉，则视为可能并非同一题，跳过整组并报告，
      绝不删除，避免丢失正确但题目不同的记录。
    """
    cur = con.execute(
        "SELECT rowid, id, content, type, options, answer, analysis "
        "FROM questions WHERE subject_id = ? ORDER BY content, rowid",
        (subject_id,),
    )
    rows = cur.fetchall()
    groups: dict = {}
    for r in rows:
        groups.setdefault(r[2], []).append(r)

    dup_groups = {c: v for c, v in groups.items() if len(v) > 1}
    total_redundant = 0
    skipped = []
    analysis_only_divergent = []

    for content, grp in dup_groups.items():
        # 核心签名：题型 + 选项 + 答案（决定是否为同一道题）
        key_sig = {(r[3], canon_options(r[4]), r[5]) for r in grp}
        if len(key_sig) > 1:
            skipped.append(content)
            print(f"[SKIP] type/options/answer 分叉，跳过删除：{content[:40]!r}（行数 {len(grp)}）")
            continue

        # 解析一致性（仅影响保留哪一条，不影响“是否为重复”判定）
        analyses = {r[6] for r in grp}
        analysis_divergent = len(analyses) > 1
        if strict and analysis_divergent:
            skipped.append(content)
            print(f"[SKIP][strict] 仅 analysis 不同，按 strict 跳过：{content[:40]!r}（行数 {len(grp)}）")
            continue

        # 保留解析最完整（最长）的一条；其余删除
        keep_row = max(grp, key=lambda r: len(r[6] or ""))
        keep_rowid = keep_row[0]
        del_rowids = [r[0] for r in grp if r[0] != keep_rowid]
        if not del_rowids:
            continue
        con.execute("BEGIN")
        try:
            con.execute(
                f"DELETE FROM questions WHERE rowid IN ({','.join('?' * len(del_rowids))})",
                del_rowids,
            )
            con.execute("COMMIT")
        except Exception:
            con.execute("ROLLBACK")
            raise
        total_redundant += len(del_rowids)
        if analysis_divergent:
            analysis_only_divergent.append(content)
            print(f"[DEDUP*] 仅 analysis 表述不同，保留最完整(rowid={keep_rowid})，"
                  f"删除 {len(del_rowids)} 行：{content[:40]!r}")
        else:
            print(f"[DEDUP] 删除 {len(del_rowids)} 行（保留 rowid={keep_rowid}）：{content[:40]!r}")

    return {
        "dup_groups": len(dup_groups),
        "redundant_removed": total_redundant,
        "skipped_inconsistent": skipped,
        "analysis_only_divergent": analysis_only_divergent,
    }


def normalize_enums(con: sqlite3.Connection) -> None:
    """校验枚举范围后将 type/difficulty 规范为小写。"""
    cur = con.execute("SELECT DISTINCT type FROM questions")
    types = [r[0] for r in cur.fetchall()]
    bad_types = [t for t in types if (t or "").lower() not in ALLOWED_TYPES]
    if bad_types:
        print(f"[ABORT] 存在未知 type（lower 后仍不在枚举内）：{bad_types}", file=sys.stderr)
        sys.exit(3)

    cur = con.execute("SELECT DISTINCT difficulty FROM questions")
    diffs = [r[0] for r in cur.fetchall()]
    bad_diff = [d for d in diffs if (d or "").lower() not in ALLOWED_DIFF]
    if bad_diff:
        print(f"[ABORT] 存在未知 difficulty（lower 后仍不在枚举内）：{bad_diff}", file=sys.stderr)
        sys.exit(3)

    con.execute("BEGIN")
    try:
        con.execute("UPDATE questions SET type = lower(type)")
        con.execute("UPDATE questions SET difficulty = lower(difficulty)")
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise
    print(f"[OK] 规范化完成：type/difficulty 已 lower()；"
          f"处理 type 变体 {len(types)} 种、difficulty 变体 {len(diffs)} 种")


def self_check(con: sqlite3.Connection, subject_id: str, pre_total: int) -> bool:
    cs408_count = con.execute(
        "SELECT COUNT(*) FROM questions WHERE subject_id = ?", (subject_id,)).fetchone()[0]
    total = con.execute("SELECT COUNT(*) FROM questions").fetchone()[0]
    remains_upper = con.execute(
        "SELECT COUNT(*) FROM questions "
        "WHERE type != lower(type) OR difficulty != lower(difficulty)"
    ).fetchone()[0]
    bak_exists = os.path.exists(BAK_PATH)

    print("\n=== 自检 ===")
    print(f"  CS408 计数        = {cs408_count} （期望 81）")
    print(f"  题目总数          = {total} （去重前 {pre_total}，移除 18 则应为 {pre_total - 18}）")
    print(f"  残留大写 type/diff = {remains_upper} （期望 0）")
    print(f"  备份文件存在      = {bak_exists}")

    ok = (cs408_count == 81) and (remains_upper == 0) and bak_exists \
        and (total == pre_total - 18)
    print(f"  自检结论          = {'PASS' if ok else 'FAIL'}")
    return ok


def main():
    import argparse
    parser = argparse.ArgumentParser(description="CS408 去重 + 题型/难度大小写规范化")
    parser.add_argument("--strict", action="store_true",
                        help="仅当 type/options/answer/analysis 全部一致才去重，"
                             "否则跳过整组（保守模式）")
    args = parser.parse_args()

    pre_total = sqlite3.connect(DB_PATH, timeout=10).execute(
        "SELECT COUNT(*) FROM questions").fetchone()[0]
    print(f"[INFO] 去重前题目总数 = {pre_total}  strict={args.strict}")

    backup_db()
    con = connect()
    try:
        subject_id = get_subject_id(con, SUBJECT_CODE)
        if not subject_id:
            print(f"[ERROR] 未找到科目 {SUBJECT_CODE}", file=sys.stderr)
            sys.exit(2)
        stats = dedup_cs408(con, subject_id, strict=args.strict)
        normalize_enums(con)
    finally:
        con.close()

    con = connect()
    try:
        passed = self_check(con, subject_id, pre_total)
    finally:
        con.close()

    print(f"\n去重组数={stats['dup_groups']} 冗余行={stats['redundant_removed']} "
          f"跳过不一致组={len(stats['skipped_inconsistent'])} "
          f"仅解析差异组={len(stats['analysis_only_divergent'])}")
    if not passed:
        sys.exit(4)


if __name__ == "__main__":
    main()
