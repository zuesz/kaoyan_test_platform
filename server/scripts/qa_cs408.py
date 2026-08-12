"""只读扫描「计算机408」(computer_408) 全量题目，产出质检报告（不改库）。

检查项
------
(a) 结构检查：answer 中每个选项字母必须是 options 键集合的子集
    （填空题/简答题/论述题 options 可空，跳过该项）；
(b) 解析点名检查（信息提示，不自动修改）：解析中是否显式点名 answer 字母；
(c) 重复题干：列出 content 完全相同的组（精确重复）。

输出
----
Markdown 报告 -> server/scripts/cs408_qa_report.md
末尾附：结构错误数 / 重复组数 / 冗余行数。

预期：结构错误 0、重复 6 组 18 行（CPU中文含义×6、MySQL索引×4、进程与线程×4、
HTTP方法×4、TCP×4、传输层协议×2）。
"""
from __future__ import annotations

import json
import os
import sqlite3
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.normpath(os.path.join(HERE, "..", "kaoyan_dev.db"))
SUBJECT_CODE = "computer_408"
REPORT_PATH = os.path.join(HERE, "cs408_qa_report.md")

# options 可空、跳过结构检查的题型
SKIP_STRUCT_TYPES = {"blank", "short_answer", "essay"}


def load_cs408(subject_code: str):
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.execute("PRAGMA busy_timeout=10000")
    con.row_factory = sqlite3.Row
    cur = con.cursor()
    cur.execute(
        "SELECT id, subject_id, type, difficulty, content, options, answer, analysis "
        "FROM questions WHERE subject_id = ("
        "  SELECT id FROM subjects WHERE code = ?) ORDER BY rowid",
        (subject_code,),
    )
    rows = [dict(r) for r in cur.fetchall()]
    con.close()
    return rows


def parse_options(raw) -> dict | None:
    if raw is None:
        return None
    if isinstance(raw, dict):
        return raw
    if isinstance(raw, str):
        s = raw.strip()
        if not s or s in ("null", "None", "{}"):
            return None
        try:
            val = json.loads(s)
            return val if isinstance(val, dict) else None
        except json.JSONDecodeError:
            return None
    return None


def parse_answer_letters(answer: str) -> list:
    if not answer:
        return []
    return [a.strip().upper() for a in answer.split(",") if a.strip()]


def check_structure(rows):
    """返回结构错误列表：每个元素为 (idx, content, issue)。"""
    errors = []
    for idx, q in enumerate(rows, 1):
        qtype = (q.get("type") or "").lower()
        if qtype in SKIP_STRUCT_TYPES:
            continue
        opts = parse_options(q.get("options"))
        if not opts or not isinstance(opts, dict):
            errors.append((idx, q.get("content", ""),
                           f"题型 {qtype} 应有选项字典，但 options 为空/非法"))
            continue
        keys = set(k.upper() for k in opts.keys())
        letters = parse_answer_letters(q.get("answer") or "")
        missing = [L for L in letters if L not in keys]
        if missing:
            errors.append((idx, q.get("content", ""),
                           f"answer 字母 {missing} 不在 options 键 {sorted(keys)} 中"))
    return errors


def check_analysis_naming(rows):
    """信息提示：解析是否点名 answer 字母。返回提示列表（非错误）。"""
    hints = []
    for idx, q in enumerate(rows, 1):
        analysis = q.get("analysis") or ""
        letters = parse_answer_letters(q.get("answer") or "")
        if not letters or not analysis:
            continue
        # 在解析中查找答案字母作为独立标记（如 "A"、"A 项"、"选A"）
        not_named = []
        for L in letters:
            # 简单启发：解析中是否出现该大写字母（前后非字母）
            import re
            if not re.search(rf"(?<![\w]){re.escape(L)}(?![\w])", analysis):
                not_named.append(L)
        if not_named:
            hints.append((idx, q.get("content", "")[:30], not_named))
    return hints


def find_duplicate_groups(rows):
    groups = defaultdict(list)
    for idx, q in enumerate(rows, 1):
        groups[q.get("content", "")].append((idx, q.get("id"), q))
    dup = {c: v for c, v in groups.items() if len(v) > 1}
    return dup


def build_report(rows, struct_errors, naming_hints, dup_groups):
    total = len(rows)
    n_dup_groups = len(dup_groups)
    n_redundant = sum(len(v) - 1 for v in dup_groups.values())

    lines = []
    lines.append(f"# CS408（computer_408）题目质检报告\n")
    lines.append(f"- 扫描科目：`computer_408`")
    lines.append(f"- 扫描题目总数：**{total}**")
    lines.append(f"- 生成方式：只读直接查询 SQLite（未修改任何数据）\n")
    lines.append("## 一、核心指标\n")
    lines.append(f"| 指标 | 数值 |")
    lines.append(f"| --- | --- |")
    lines.append(f"| 结构错误数（answer 字母 ⊆ options 键） | **{len(struct_errors)}** |")
    lines.append(f"| 重复题干组数（content 精确重复） | **{n_dup_groups}** |")
    lines.append(f"| 冗余行数（各组行数-1 之和） | **{n_redundant}** |\n")

    lines.append("## 二、结构检查明细（检查项 a）\n")
    if struct_errors:
        lines.append("| # | 题干(截断) | 问题 |")
        lines.append("| --- | --- | --- |")
        for idx, content, issue in struct_errors:
            lines.append(f"| {idx} | {content[:40]!r} | {issue} |")
    else:
        lines.append("✅ 无结构错误：所有选择题 answer 字母均落在 options 键集合内。\n")

    lines.append("## 三、解析点名检查（检查项 b，仅供参考，不自动修改）\n")
    lines.append("> 说明：以下仅为信息提示，表示解析文本中未直接出现答案字母标记，"
                 "不代表答案错误；**本轮不依据此项自动修改任何 answer/analysis**。\n")
    if naming_hints:
        lines.append("| # | 题干(截断) | 未点名答案字母 |")
        lines.append("| --- | --- | --- |")
        for idx, content, not_named in naming_hints:
            lines.append(f"| {idx} | {content!r} | {not_named} |")
    else:
        lines.append("✅ 所有题目解析均点名了答案字母。\n")

    lines.append("## 四、重复题干组明细（检查项 c）\n")
    if dup_groups:
        lines.append("| 组 | 重复行数 | 保留(rowid最小) | 题干(content) |")
        lines.append("| --- | --- | --- | --- |")
        for i, (content, items) in enumerate(dup_groups.items(), 1):
            keep_id = items[0][1]
            lines.append(f"| {i} | {len(items)} | {keep_id} | {content[:50]!r} |")
        lines.append("")
        lines.append("### 各组成员 id（用于去重时核对 type/options/answer/analysis 一致性）\n")
        for i, (content, items) in enumerate(dup_groups.items(), 1):
            ids = ", ".join(it[1] for it in items)
            lines.append(f"- 组{i}（{len(items)}行）：{ids}")
    else:
        lines.append("✅ 无精确重复题干。\n")

    return "\n".join(lines), total, n_dup_groups, n_redundant


def main():
    rows = load_cs408(SUBJECT_CODE)
    struct_errors = check_structure(rows)
    naming_hints = check_analysis_naming(rows)
    dup_groups = find_duplicate_groups(rows)
    report, total, n_dup_groups, n_redundant = build_report(
        rows, struct_errors, naming_hints, dup_groups)

    with open(REPORT_PATH, "w", encoding="utf-8") as f:
        f.write(report)

    print(f"[OK] 扫描 {total} 题，报告已写入 {REPORT_PATH}")
    print(f"     结构错误数 = {len(struct_errors)}")
    print(f"     重复组数   = {n_dup_groups}")
    print(f"     冗余行数   = {n_redundant}")
    if struct_errors:
        print("[WARN] 存在结构错误，详见报告。", flush=True)


if __name__ == "__main__":
    main()
