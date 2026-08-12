#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
考研模拟卷 → kaoyan_test_platform 题库 批量导入器

读取 D:/rep/leaning/考研全科资料/模拟卷 下的 Markdown 模拟卷，
解析为统一题目结构，并通过后端 admin API 入库（建缺失科目 + 幂等补题）。

支持两种答案布局：
  A. 内联式：题后紧跟 `**答案：X**` + `> 解析`
  B. 卷末答案块式：题目内联，答案集中在文末 `## 参考答案与解析`（按 ### 子节拆分后与题目小节按序配对）

用法：
  python import_mock_papers.py            # 默认 --dry-run，仅打印预览与统计
  python import_mock_papers.py --apply   # 真实入库（幂等：已存在的题跳过）
"""
import os
import re
import json
import sys
import urllib.request
import urllib.error
from collections import Counter

BASE = r"D:/rep/leaning/考研全科资料/模拟卷"
API = "http://localhost:8000"
ADMIN_EMAIL = "admin@test.com"
ADMIN_PWD = "Admin123456"

# (相对路径, 科目code, 科目名, 类别, 年份)
# 综合卷(理工/经管/人文社科/医学农学)是分科卷的母卷，跳过避免重复
FILES = [
    ("政治(101)模拟卷.md", "political_2024", "考研政治(101)", "political", 2026),
    ("数学一(301)模拟卷.md", "math_1", "考研数学一(301)", "math", 2026),
    ("数学二(302)模拟卷.md", "math_2", "考研数学二(302)", "math", 2026),
    ("数学三(303)模拟卷.md", "math_3", "考研数学三(303)", "math", 2026),
    ("英语一(201)模拟卷.md", "english_1", "考研英语一(201)", "english", 2026),
    ("英语二(204)模拟卷.md", "english_2", "考研英语二(204)", "english", 2026),
    ("专业分科/408 模拟卷.md", "computer_408", "计算机学科专业基础(408)", "specialized", 2026),
    ("专业分科/035101-刑法学 模拟卷.md", "criminal_law_035101", "刑法学(035101)", "specialized", 2026),
    ("专业分科/035101-民法学 模拟卷.md", "civil_law_035101", "民法学(035101)", "specialized", 2026),
    ("专业分科/431-公司理财 模拟卷.md", "431", "金融学综合·公司理财(431)", "specialized", 2026),
    ("专业分科/431-国际金融 模拟卷.md", "431", "金融学综合·国际金融(431)", "specialized", 2026),
    ("专业分科/431-投资学 模拟卷.md", "431", "金融学综合·投资学(431)", "specialized", 2026),
    ("专业分科/431-金融学 模拟卷.md", "431", "金融学综合·金融学(431)", "specialized", 2026),
    ("专业分科/信号与系统 模拟卷.md", "signal_system", "信号与系统", "specialized", 2026),
    ("专业分科/材料·结构力学 模拟卷.md", "mechanics", "材料力学·结构力学", "specialized", 2026),
    ("专业分科/物理化学 模拟卷.md", "physical_chem", "物理化学", "specialized", 2026),
    ("专业分科/自动控制原理 模拟卷.md", "control_theory", "自动控制原理", "specialized", 2026),
    ("统考分科/306 模拟卷.md", "subj_306", "临床医学综合(306)", "specialized", 2026),
    ("统考分科/311 模拟卷.md", "subj_311", "教育学(311)", "specialized", 2026),
    ("统考分科/312 模拟卷.md", "subj_312", "心理学(312)", "specialized", 2026),
    ("统考分科/313 模拟卷.md", "subj_313", "历史学(313)", "specialized", 2026),
    ("统考分科/414 模拟卷.md", "subj_414", "植物生理生化(414)", "specialized", 2026),
    ("统考分科/415 模拟卷.md", "subj_415", "动物生理生化(415)", "specialized", 2026),
]

# ---------- 题型识别 ----------
def detect_type(title):
    if any(k in title for k in ["单选", "单项选择题", "单选题"]):
        return "single_choice"
    if any(k in title for k in ["多选", "多项选择题", "多选题", "x型题", "x 型题"]):
        return "multiple_choice"
    if "填空" in title:
        return "blank"
    if any(k in title for k in ["判断", "是非"]):
        return "true_false"
    if any(k in title for k in ["名词解释", "名解", "简答"]):
        return "short_answer"
    if any(k in title for k in ["论述", "分析", "案例", "法条", "综合应用",
                                 "解答", "计算", "证明", "材料", "翻译", "写作",
                                 "作文", "阅读", "新题型", "完形", "知识运用"]):
        return "essay"
    return None

OPTION_RE = re.compile(r"^\s*([A-Ja-j])[\.、]\s*(.*)$")
NUM_RE = re.compile(r"^\*\*\s*(\d+)\s*\.\s*\**\s*(.*)$")
ANS_RE = re.compile(r"\*\*答案[：:]\s*\**\s*([^*]+?)\s*\**\s*$")
SECTION_RE = re.compile(r"^(#{2,4})\s*(.+)$")
KEYLINE_RE = re.compile(r"^\s*[-*]?\s*\*\*\s*(\d+)\s*\.\s*\**\s*答案[：:]\s*\**\s*(.+)$")


def norm_ans_letters(raw):
    raw = raw.strip().strip("*").strip()
    letters = re.findall(r"[A-Ja-j]", raw)
    if letters and len(set(raw.upper()) - set("ABCDEFGHIJ,， ")) == 0:
        return ",".join(sorted(set(l.upper() for l in letters)))
    return raw


def parse_options(lines):
    opts = {}
    for ln in lines:
        m = OPTION_RE.match(ln)
        if m:
            opts[m.group(1).upper()] = m.group(2).strip()
    return opts


def parse_analysis(all_lines, ans_idx):
    text = []
    for ln in all_lines[ans_idx + 1:]:
        s = ln.strip()
        if s.startswith(">"):
            text.append(s.lstrip(">").strip())
        elif s == "":
            break
        else:
            break
    return "\n".join(text).strip()


def parse_file(path):
    with open(path, encoding="utf-8") as f:
        lines = f.read().splitlines()

    q_sections = []      # [{type,title,questions:[{num,content,options,inline_answer}]}]
    key_sections = []    # [{title,questions:[{num,answer,analysis}]}]
    cur_section = None
    cur_q = None
    in_key = False
    cur_key_sub = None

    def flush_q():
        nonlocal cur_q
        if cur_q is None:
            return
        opts = parse_options(cur_q["all_lines"])
        ans = cur_q["ans"]
        analysis = parse_analysis(cur_q["all_lines"], cur_q["ans_idx"]) if cur_q["ans_idx"] is not None else ""
        if opts:
            content = cur_q["content"]
        else:
            # 无选项：题干可能跨多行，合并 all_lines 中题干部分
            content = cur_q["content"]
        cur_section["questions"].append({
            "num": cur_q["num"],
            "content": content.strip(),
            "options": opts,
            "inline_answer": ans,
            "inline_analysis": analysis,
        })
        cur_q = None

    for ln in lines:
        m_sec = SECTION_RE.match(ln)
        if m_sec:
            flush_q()
            title = m_sec.group(2).strip()
            if "参考答案" in title or "答案与解析" in title:
                in_key = True
                cur_key_sub = None
                cur_q = None
                continue
            if in_key:
                # 答案块内的子节标题（### 一、...），开始新的答案子块
                cur_key_sub = {"title": title, "questions": []}
                key_sections.append(cur_key_sub)
                cur_q = None
                continue
            in_key = False
            cur_key_sub = None
            t = detect_type(title)
            cur_section = {"type": t, "title": title, "questions": []}
            q_sections.append(cur_section)
            cur_q = None
            continue

        if in_key:
            # 子节标题（### 一、...）开始新的答案子块
            if ln.strip().startswith("###") or (ln.strip().startswith("##") and "参考答案" not in ln):
                cur_key_sub = {"title": ln.strip("# ").strip(),
                               "questions": [], "seq": [], "mode": None}
                key_sections.append(cur_key_sub)
                continue
            mkey = KEYLINE_RE.match(ln)
            if mkey and cur_key_sub is not None:
                num = int(mkey.group(1))
                rest = mkey.group(2).strip().strip("*").strip()
                ans_part = rest
                analysis_part = ""
                if "｜" in rest:
                    ans_part, analysis_part = rest.split("｜", 1)
                elif "解析" in rest:
                    idx = rest.find("解析")
                    ans_part = rest[:idx].strip("*").strip()
                    analysis_part = rest[idx:]
                cur_key_sub["mode"] = "numbered"
                cur_key_sub["questions"].append({
                    "num": num,
                    "answer": norm_ans_letters(ans_part.strip("*").strip()),
                    "analysis": analysis_part.strip().strip("：:").strip(),
                })
                continue
            # 主观题答案块：> 参考答案：... （无题号，按出现顺序配对）
            s_ref = ln.strip()
            if s_ref.startswith("> 参考答案") or s_ref.startswith(">参考答案"):
                txt = s_ref.lstrip(">").strip()
                txt = re.sub(r"^参考答案[：:]\s*", "", txt).strip()
                if cur_key_sub is not None:
                    cur_key_sub.setdefault("seq", [])
                    cur_key_sub["mode"] = "sequential"
                    cur_key_sub["seq"].append(txt)
                continue
            if s_ref.startswith(">") and cur_key_sub is not None and cur_key_sub.get("mode") == "sequential" and cur_key_sub.get("seq"):
                # 主观答案续行
                cur_key_sub["seq"][-1] += " " + s_ref.lstrip(">").strip()
                continue
            continue

        # 题目区
        mnum = NUM_RE.match(ln)
        if mnum:
            flush_q()
            cur_q = {
                "num": int(mnum.group(1)),
                "content": mnum.group(2).strip(),
                "all_lines": [],
                "ans": None,
                "ans_idx": None,
            }
            continue
        if cur_q is not None:
            cur_q["all_lines"].append(ln)
            s = ln.strip()
            if OPTION_RE.match(ln):
                pass  # options 稍后提取
            elif cur_q.get("ref_pending"):
                if s == "" or s.startswith(">"):
                    cur_q["ref_pending"] = False
                else:
                    cur_q["ans"] = (cur_q.get("ans") or "") + " " + s.lstrip("*").rstrip("*").strip()
                    cur_q["ans_idx"] = len(cur_q["all_lines"]) - 1
            else:
                m_ans = re.match(r"\*\*\s*答案[：:]\s*\**\s*(.*)$", ln)
                m_ref = re.match(r"\*\*\s*参考[一-龥]*[：:]\s*\**\s*(.*)$", ln)
                if m_ans and m_ans.group(1).strip():
                    cur_q["ans"] = m_ans.group(1).strip()
                    cur_q["ans_idx"] = len(cur_q["all_lines"]) - 1
                elif m_ref:
                    ref = m_ref.group(1).strip()
                    if ref:
                        cur_q["ans"] = ref
                        cur_q["ans_idx"] = len(cur_q["all_lines"]) - 1
                    else:
                        cur_q["ref_pending"] = True
                elif cur_q["ans"] is None:
                    cur_q["content"] += " " + s
    flush_q()

    return q_sections, key_sections


def merge_answers(q_sections, k_sections):
    for si, sec in enumerate(q_sections):
        ks = k_sections[si] if si < len(k_sections) else None
        if ks and ks.get("mode") == "sequential":
            seq = ks.get("seq", [])
            for i, q in enumerate(sec["questions"]):
                if q["inline_answer"]:
                    q["answer"] = norm_ans_letters(q["inline_answer"])
                    q["analysis"] = q.get("inline_analysis", "") or ""
                    q["answer_source"] = "inline"
                elif i < len(seq):
                    q["answer"] = seq[i]
                    q["analysis"] = ""
                    q["answer_source"] = "key"
                else:
                    q["answer"] = None
                    q["answer_source"] = "MISSING"
            continue
        # 编号模式
        km = ks["questions"] if ks else []
        km_by_num = {q["num"]: q for q in km}
        for q in sec["questions"]:
            if q["inline_answer"]:
                q["answer"] = norm_ans_letters(q["inline_answer"])
                q["analysis"] = q.get("inline_analysis", "") or ""
                q["answer_source"] = "inline"
            elif q["num"] in km_by_num:
                q["answer"] = km_by_num[q["num"]]["answer"]
                q["analysis"] = km_by_num[q["num"]].get("analysis", "") or ""
                q["answer_source"] = "key"
            else:
                q["answer"] = None
                q["answer_source"] = "MISSING"
    return q_sections


def build_questions(q_sections, code):
    out = []
    for sec in q_sections:
        sec_type = sec["type"]
        for q in sec["questions"]:
            content = (q.get("content") or "").strip()
            if not content:
                continue
            opts = q.get("options") or {}
            ans = q.get("answer")
            analysis = (q.get("analysis") or "").strip()
            if opts:
                if sec_type in ("single_choice", "multiple_choice", "true_false", "blank"):
                    qtype = sec_type
                else:
                    qtype = "single_choice"  # 阅读/完形/新题型等带选项→单选
                if qtype == "multiple_choice" and ans:
                    ans = norm_ans_letters(ans)
                elif qtype == "single_choice" and ans:
                    ans = norm_ans_letters(ans).split(",")[0]
                elif qtype == "true_false" and ans:
                    ans = norm_ans_letters(ans).split(",")[0]
            else:
                if sec_type == "blank":
                    qtype = "blank"
                elif sec_type == "short_answer":
                    qtype = "short_answer"
                elif sec_type == "true_false":
                    qtype = "true_false"
                else:
                    qtype = "essay"
            if ans is None:
                continue  # 客观/主观均需要答案，缺失则跳过
            out.append({
                "subject_code": code,
                "type": qtype,
                "difficulty": "medium",
                "content": content,
                "options": opts if opts else {},
                "answer": ans,
                "analysis": analysis,
                "source": f"模拟卷-{code}",
                "year": 2026,
            })
    return out


import urllib.parse

# ---------- API ----------
def api(method, url, token=None, data=None):
    req = urllib.request.Request(url, method=method)
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    if data is not None:
        req.add_header("Content-Type", "application/json")
        req.data = json.dumps(data, ensure_ascii=False).encode("utf-8")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, json.loads(r.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")


def main():
    apply = "--apply" in sys.argv
    all_records = []
    summary = []
    for rel, code, name, cat, year in FILES:
        path = os.path.join(BASE, rel)
        if not os.path.exists(path):
            summary.append((rel, code, "FILE MISSING", 0))
            continue
        qs, ks = parse_file(path)
        qs = merge_answers(qs, ks)
        recs = build_questions(qs, code)
        c = Counter(r["type"] for r in recs)
        missing = sum(1 for s in qs for q in s["questions"] if q.get("answer_source") == "MISSING")
        all_records.append((code, name, cat, year, recs))
        summary.append((rel, code, f"OK({len(recs)})", dict(c), f"missing={missing}"))
        print(f"[preview] {rel} -> {code}: {len(recs)} 题 {dict(c)} missing={missing}")

    if not apply:
        preview = [{"code": c, "name": n, "category": cat, "year": y, "count": len(r), "questions": r}
                   for c, n, cat, y, r in all_records]
        outp = os.path.join(os.path.dirname(__file__), "mock_papers_preview.json")
        with open(outp, "w", encoding="utf-8") as f:
            json.dump(preview, f, ensure_ascii=False, indent=1)
        total = sum(len(r[4]) for r in all_records)
        print(f"\n=== DRY-RUN：共 {total} 题，覆盖 {len(all_records)} 个科目文件 ===")
        for s in summary:
            print("  ", s)
        print(f"\n预览已写出: {outp}")
        return

    # ---- APPLY ----
    st, resp = api("POST", f"{API}/api/v1/auth/login",
                   data={"email": ADMIN_EMAIL, "password": ADMIN_PWD})
    if st != 200 or not isinstance(resp, dict) or "access_token" not in resp:
        print("LOGIN FAILED", st, resp)
        return
    token = resp["access_token"]

    st, subs = api("GET", f"{API}/api/v1/subjects", token)
    subj_by_code = {s["code"]: s["id"] for s in subs} if st == 200 and isinstance(subs, list) else {}

    def ensure_subject(code, name, cat, year):
        if code in subj_by_code:
            return subj_by_code[code]
        params = urllib.parse.urlencode({
            "name": name, "code": code, "category": cat,
            "year": year, "total_score": 100, "pass_score": 60
        })
        st, r = api("POST", f"{API}/api/v1/admin/subjects?{params}", token)
        if st == 200 and isinstance(r, dict) and "id" in r:
            subj_by_code[code] = r["id"]
            print(f"  + 新建科目 {code} ({name})")
            return r["id"]
        print(f"  ! 建科目失败 {code}: {st} {r}")
        return None

    def existing_contents(subj_id):
        st, r = api("GET", f"{API}/api/v1/admin/questions?subject_id={subj_id}&limit=3000", token)
        if st == 200 and isinstance(r, dict):
            return {re.sub(r"\s+", "", q.get("content", "")) for q in r.get("data", [])}
        return set()

    norm = lambda s: re.sub(r"\s+", "", s or "")

    total_added = total_skip = 0
    for code, name, cat, year, recs in all_records:
        sid = ensure_subject(code, name, cat, year)
        if not sid:
            continue
        exist = existing_contents(sid)
        added = skipped = 0
        for rec in recs:
            if norm(rec["content"]) in exist:
                skipped += 1
                continue
            payload = {
                "subject_id": sid, "type": rec["type"], "difficulty": rec["difficulty"],
                "content": rec["content"], "options": rec["options"], "answer": rec["answer"],
                "analysis": rec["analysis"], "source": rec["source"], "year": rec["year"],
            }
            st, r = api("POST", f"{API}/api/v1/admin/questions", token, data=payload)
            if st == 200:
                added += 1
                exist.add(norm(rec["content"]))
            else:
                print(f"  ! 入库失败 [{code}] {st}: {str(r)[:120]}")
        total_added += added
        total_skip += skipped
        print(f"[apply] {code}: +{added} / skip {skipped}")
    print(f"\n=== 入库完成：新增 {total_added} 题，跳过已存在 {total_skip} 题 ===")


if __name__ == "__main__":
    main()
