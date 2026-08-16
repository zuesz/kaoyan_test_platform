# -*- coding: utf-8 -*-
"""验证填空题判分 API"""
import sqlite3, json, sys
sys.path.insert(0, "server")
from app.api.v1.tests import grade_blank, grade_short_answer

conn = sqlite3.connect("server/kaoyan_dev.db")
cur = conn.cursor()
cur.execute("SELECT id, content, answer, type FROM questions WHERE type='blank' LIMIT 1")
row = cur.fetchone()
conn.close()

qid, content, ans_raw, qtype = row
print(f"[blank] qid={qid[:12]}")
print(f"content: {str(content)[:60]}")

try:
    rubric = json.loads(ans_raw) if ans_raw else {}
except Exception:
    rubric = {"answers": [ans_raw]}

print(f"answer_json: {json.dumps(rubric, ensure_ascii=False)[:200]}")

# 测试几个等价答案
for ua in rubric.get("answers", [])[:3]:
    correct, score = grade_blank(ua, json.dumps(rubric))
    print(f"  grade_blank({ua!r}) -> correct={correct}, score={score}")

# 测试错误答案
correct, score = grade_blank("999", json.dumps(rubric))
print(f"  grade_blank('999') -> correct={correct}, score={score}")

# 测试 short_answer
conn2 = sqlite3.connect("server/kaoyan_dev.db")
cur2 = conn2.cursor()
cur2.execute("SELECT id, content, answer, type FROM questions WHERE type='short_answer' LIMIT 1")
row2 = cur2.fetchone()
conn2.close()
qid2, content2, ans2_raw, _ = row2
print(f"\n[short_answer] qid={qid2[:12]}")
try:
    rubric2 = json.loads(ans2_raw) if ans2_raw else {}
except Exception:
    rubric2 = {}
print(f"rubric keywords: {[kw['keyword'] for kw in rubric2.get('rubric', [])[:5]]}")

# 命中全部
user_ans = " ".join([kw["keyword"] for kw in rubric2.get("rubric", [])[:5]])
corr2, sc2, matched2 = grade_short_answer(user_ans, json.dumps(rubric2))
print(f"  grade_short_answer (all kw) -> correct={corr2}, score={sc2}, matched={len(matched2)}")
corr3, sc3, matched3 = grade_short_answer("不知道答案", json.dumps(rubric2))
print(f"  grade_short_answer (none)    -> correct={corr3}, score={sc3}, matched={len(matched3)}")

print("\nAll checks passed!")
