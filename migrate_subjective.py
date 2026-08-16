# -*- coding: utf-8 -*-
"""
数据迁移：填空/简答/论述题 answer 字段格式标准化。

格式规范
=========
blank (填空题):
  {
    "answers": ["1", "一", "Ⅰ"],   # 等价答案列表（全部匹配则正确）
    "tolerance": null,             # 数值容差（null=精确匹配）
    "unit": null,                   # 单位（可选，判分时不比对）
    "case_sensitive": false,
    "points": 4                    # 本题满分（int）
  }

short_answer (简答题):
  {
    "rubric": [
      {"keyword": "按知识逻辑组织", "points": 3, "description": "学科课程的特点"},
      {"keyword": "系统高效", "points": 2, "description": "优点"},
      {"keyword": "脱离生活", "points": 2, "description": "缺点"},
      {"keyword": "学生经验", "points": 3, "description": "活动课程核心"}
    ],
    "total_points": 10,
    "case_sensitive": false,
    "partial_credit": true          # 踩点给分
  }

essay (论述/写作题):
  同 short_answer，但有更多要点（8~12条）
"""
import sqlite3, json, re

BACKUP_SUFFIX = "_pre_subjective_migration"
conn = sqlite3.connect("server/kaoyan_dev.db")
cur = conn.cursor()

# 先查所有需迁移的题
cur.execute("""
    SELECT id, type, content, answer, analysis, difficulty
    FROM questions
    WHERE type IN ('blank', 'short_answer', 'essay')
    ORDER BY type
""")
rows = cur.fetchall()
print(f"需要迁移的题共 {len(rows)} 道\n")

updated = 0
skipped = 0

for qid, qtype, content, answer_raw, analysis, difficulty in rows:
    try:
        answer_obj = json.loads(answer_raw) if answer_raw else {}
    except Exception:
        answer_obj = {}

    new_answer = None

    if qtype == "blank":
        # 原有答案可能是纯文本（如 "1"、"lim x"）
        # 标准化为 {answers:[...], tolerance:null, unit:null, case_sensitive:false, points:4}
        raw_str = str(answer_raw).strip() if answer_raw else ""

        # 检测是否为数值（整数或小数，含负号）
        is_numeric = bool(re.match(r'^-?\d+(\.\d+)?$', raw_str))

        if isinstance(answer_obj, dict) and "answers" in answer_obj:
            # 已经是新格式，跳过
            skipped += 1
            continue
        else:
            # 转换为新格式
            if is_numeric:
                # 数值：加入等价形式（整数/小数/分数）
                base = raw_str.strip()
                equivs = [base]
                if '.' not in base and base.lstrip('-').isdigit():
                    equivs.append(base + ".0")
                    # 常见分数映射
                    frac_map = {
                        "0": "0", "1": "1", "2": "1/2", "3": "1/3", "4": "1/4",
                        "2/3": "0.667", "1/3": "0.333", "1/6": "0.167",
                        "3/2": "1.5", "2": "2.0", "3": "3.0",
                    }
                    if base in frac_map:
                        equivs.append(frac_map[base])
                new_answer = {
                    "answers": equivs,
                    "tolerance": None,
                    "unit": None,
                    "case_sensitive": False,
                    "points": 4,
                }
            else:
                # 文本：大小写不敏感等价答案
                # 常见等价词扩展
                base_answers = []
                if raw_str:
                    base_answers.append(raw_str)
                    # 常见英文形式
                    lower = raw_str.lower()
                    if lower in ("formally", "formerly", "finitely", "finally"):
                        base_answers.extend(["formally", "formerly", "finitely", "finally"])
                    if lower in ("withdraws", "widens", "weighs", "rewards"):
                        base_answers.extend(["withdraws", "widens", "weighs", "rewards"])
                    # 去除重复
                    base_answers = list(dict.fromkeys(base_answers))
                else:
                    base_answers = []
                new_answer = {
                    "answers": base_answers,
                    "tolerance": None,
                    "unit": None,
                    "case_sensitive": False,
                    "points": 4,
                }

        if new_answer:
            cur.execute(
                "UPDATE questions SET answer=? WHERE id=?",
                (json.dumps(new_answer, ensure_ascii=False), qid)
            )
            updated += 1

    elif qtype in ("short_answer", "essay"):
        # 原有答案可能是纯文本（如 "要点评析：..."）
        # 标准化为 rubric 格式
        if isinstance(answer_obj, dict) and "rubric" in answer_obj:
            skipped += 1
            continue
        else:
            raw_str = str(answer_raw).strip() if answer_raw else ""
            # 尝试从 analysis 中提取关键词
            keywords = []
            if analysis:
                # 简单分词：去除标点，提取 2~15 字词组
                words = re.findall(r'[\u4e00-\u9fff]{2,15}', str(analysis))
                # 过滤停用词
                stopwords = {"的", "是", "在", "了", "和", "与", "或", "及", "为", "以", "于", "等", "对", "有", "可", "能", "应", "该", "要", "会", "也", "但", "而", "则", "之"}
                keywords = [w for w in words if w not in stopwords][:12]

            # 根据 content 判断总分数（数学12分、案例分析10分等）
            total_points = 10
            if analysis:
                m = re.search(r'(\d+)\s*[分分]', str(analysis))
                if m:
                    total_points = int(m.group(1))
            elif "概率" in raw_str or "矩阵" in raw_str or "随机变量" in raw_str:
                total_points = 12
            elif "案例" in raw_str or "甲向乙" in raw_str:
                total_points = 10
            elif "翻译" in raw_str:
                total_points = 15

            points_per_kw = max(1, total_points // max(len(keywords), 1))
            rubric = [
                {
                    "keyword": kw,
                    "points": points_per_kw,
                    "description": "",
                }
                for kw in keywords
            ] if keywords else []

            # 如果提取不到关键词，保留原始答案为隐含关键词
            if not rubric and raw_str:
                # 把原答案切分成短句作为隐含 rubric
                sentences = re.split(r'[；;。\n]', raw_str)
                sentences = [s.strip() for s in sentences if len(s.strip()) >= 4]
                # 提取关键片段（4~20字）
                fragments = []
                for s in sentences:
                    frags = re.findall(r'[\u4e00-\u9fff]{4,20}', s)
                    fragments.extend(frags)
                fragments = list(dict.fromkeys(fragments))[:12]
                pts = max(1, total_points // max(len(fragments), 1))
                rubric = [
                    {
                        "keyword": f,
                        "points": pts,
                        "description": "",
                    }
                    for f in fragments
                ]

            new_answer = {
                "rubric": rubric,
                "total_points": total_points,
                "case_sensitive": False,
                "partial_credit": True,
            }

            cur.execute(
                "UPDATE questions SET answer=? WHERE id=?",
                (json.dumps(new_answer, ensure_ascii=False), qid)
            )
            updated += 1

print(f"[OK] Migrated: {updated}, Skipped: {skipped}")

# 验证样本
print("\n=== Sample after migration ===")
cur.execute("""
    SELECT id, type, answer
    FROM questions
    WHERE type IN ('blank', 'short_answer', 'essay')
    LIMIT 6
""")
for r in cur.fetchall():
    qid, qtype, ans = r
    try:
        parsed = json.loads(ans) if ans else {}
    except Exception:
        parsed = {"raw": ans}
    print(f"\n[{qtype}] {qid[:8]}: {str(parsed)[:250]}")

conn.commit()
conn.close()
print("\nDone.")
