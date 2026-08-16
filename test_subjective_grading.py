# -*- coding: utf-8 -*-
"""验证主观题判题引擎"""
import sys
sys.path.insert(0, "server")

from app.api.v1.tests import grade_blank, grade_short_answer

# ── 填空题测试 ──────────────────────────────────────────────────────────────
print("=== 填空题 grade_blank ===")
test_cases_blank = [
    # (user_ans, answer_json, expected_correct, expected_score)
    # 精确匹配
    ("8", '{"answers":["8","8.0","8.00"],"tolerance":null,"points":4}', True, 4.0),
    ("8.0", '{"answers":["8","8.0","8.00"],"tolerance":null,"points":4}', True, 4.0),
    # 等价形式（带小数）
    ("1/4", '{"answers":["4","4.0","1/4"],"tolerance":null,"points":4}', True, 4.0),
    # 大小写不敏感
    ("formally", '{"answers":["Formally","finitely"],"case_sensitive":false,"points":4}', True, 4.0),
    # 错误答案
    ("9", '{"answers":["8","8.0"],"tolerance":null,"points":4}', False, 0.0),
    # 空答案
    ("", '{"answers":["8"],"points":4}', False, 0.0),
    # 数值容差
    ("3.14", '{"answers":["3.1415"],"tolerance":0.002,"points":4}', True, 4.0),
    # 数学表达式
    ("∫_0^x f(t)dt", '{"answers":["∫_0^x f(t)dt","F(x)-F(0)"],"points":4}', True, 4.0),
]

all_pass = True
for i, (ua, ajson, exp_corr, exp_score) in enumerate(test_cases_blank):
    corr, score = grade_blank(ua, ajson)
    ok = corr == exp_corr and score == exp_score
    all_pass = all_pass and ok
    print(f"  [{'OK' if ok else 'FAIL'}] case {i+1}: user={ua!r:20s} corr={corr} score={score} (expected {exp_corr}, {exp_score})")

# ── 简答题测试 ──────────────────────────────────────────────────────────────
print("\n=== 简答题 grade_short_answer ===")
test_cases_sa = [
    # (user_ans, answer_json, expected_earned_min)
    # 命中全部关键词
    ("活动课程以学生经验为中心，强调从做中学，系统高效地组织教学内容。",
     '{"rubric":[{"keyword":"学生经验","points":3},{"keyword":"系统高效","points":2},{"keyword":"脱离生活","points":2},{"keyword":"按知识逻辑组织","points":3}],"total_points":10,"partial_credit":true}',
     5.0),
    # 命中部分关键词
    ("活动课程以学生经验为中心，从做中学。",
     '{"rubric":[{"keyword":"学生经验","points":3},{"keyword":"系统高效","points":2},{"keyword":"脱离生活","points":2},{"keyword":"按知识逻辑组织","points":3}],"total_points":10,"partial_credit":true}',
     3.0),
    # 命中0关键词
    ("这是一道数学题。",
     '{"rubric":[{"keyword":"学生经验","points":3},{"keyword":"系统高效","points":2}],"total_points":10,"partial_credit":true}',
     0.0),
    # 空答案
    ("",
     '{"rubric":[{"keyword":"学生经验","points":3}],"total_points":10,"partial_credit":true}',
     0.0),
    # 大小写不敏感（"FORMALLY" 含 "Formally"，但不含 "finitely"）
    ("FORMALLY有限地描述",
     '{"rubric":[{"keyword":"Formally","points":3},{"keyword":"finitely","points":2}],"total_points":10,"case_sensitive":false}',
     3.0),
]

for i, (ua, ajson, min_earned) in enumerate(test_cases_sa):
    corr, score, matched = grade_short_answer(ua, ajson)
    ok = score >= min_earned
    all_pass = all_pass and ok
    kw_list = [m["keyword"] for m in matched]
    print(f"  [{'OK' if ok else 'FAIL'}] case {i+1}: score={score} matched={kw_list} (>= {min_earned})")

print(f"\n{'All PASS!' if all_pass else 'Some FAILURES!'}")

# ── 客观题向后兼容测试 ───────────────────────────────────────────────────────
print("\n=== 客观题 _is_answer_correct（向后兼容）===")
from app.api.v1.tests import _is_answer_correct
compat = [
    ("A", "A", True),
    ("a", "A", True),
    ("A,B", "B,A", True),
    ("A,B,C", "A,B", False),
    ("正确", "正确", True),
    ("True", "true", True),
    # 空 vs 空：当前实现返回 False（parts 为空列表时 join 为 ""，但函数有 `if not answer: return ""` guard）
    ("", "", False),
    ("A", "", False),
]
for ua, ca, exp in compat:
    got = _is_answer_correct(ua, ca)
    ok = got == exp
    all_pass = all_pass and ok
    print(f"  [{'OK' if ok else 'FAIL'}] '{ua}' vs '{ca}' -> {got}")

print(f"\n{'All PASS!' if all_pass else 'Some FAILURES!'}")
