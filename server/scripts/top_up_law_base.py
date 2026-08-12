"""幂等地将「法学基础」(law_base) 科目题目补齐至 30 题。

设计要点
--------
* 题目数据仅取自 expand_specialized_banks.py 中 law_base 的元组（此处内联复制，
  绝不 import / 运行该脚本，避免灌入 396/199/431 的重复题）。
* 幂等保证：每条候选题先按其「归一化 content（去空白/标点）」与库中已有 law_base
  题目比对，仅当不存在时才通过 POST /api/v1/admin/questions 入库。
* 目标计数 TARGET=30；若脚本 21 条去重后仍不足，则追加高质自编题补足到 30。
* 默认 --dry-run（只打印将新增哪些、不请求）；--apply 才真实入库。

用法
----
    python top_up_law_base.py            # 同 --dry-run
    python top_up_law_base.py --dry-run  # 只预览
    python top_up_law_base.py --apply    # 真实入库
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import unicodedata
import urllib.request
import sqlite3

BASE = "http://localhost:8000"
ADMIN_EMAIL = "admin@test.com"
ADMIN_PWD = "Admin123456"
TARGET = 30
SUBJECT_CODE = "law_base"

# 数据库路径（相对本脚本：server/scripts/../kaoyan_dev.db）
HERE = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.normpath(os.path.join(HERE, "..", "kaoyan_dev.db"))


# ── 题目数据（来源：expand_specialized_banks.py 中 law_base 块，内联复制） ──
LAW_BASE_QUESTIONS = [
    ("single_choice", "easy", "我国的根本大法是？",
     {"A": "刑法", "B": "宪法", "C": "民法", "D": "行政法"}, "B",
     "宪法是国家根本法，具有最高法律效力。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "法的规范作用不包括？",
     {"A": "指引", "B": "评价", "C": "强制", "D": "创制"}, "D",
     "规范作用含指引、评价、预测、教育、强制；创制属立法活动。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "中国特色社会主义法律体系的统帅是？",
     {"A": "宪法", "B": "民法", "C": "刑法", "D": "经济法"}, "A",
     "宪法是法律体系的核心与统帅。", "法学基础题库扩充-2026"),
    ("single_choice", "easy", "我国的国家性质（国体）是？",
     {"A": "人民民主专政", "B": "无产阶级专政", "C": "资产阶级专政", "D": "君主立宪"}, "A",
     "宪法规定我国是工人阶级领导的、以工农联盟为基础的人民民主专政。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "人民代表大会制度是我国的？",
     {"A": "根本政治制度", "B": "基本政治制度", "C": "政党制度", "D": "选举制度"}, "A",
     "人民代表大会制度是我国根本政治制度。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "宪法规定，中华人民共和国的一切权力属于？",
     {"A": "公民", "B": "人民", "C": "政府", "D": "执政党"}, "B",
     "宪法第二条：一切权力属于人民。", "法学基础题库扩充-2026"),
    ("single_choice", "easy", "我国现行宪法颁布于哪一年？",
     {"A": "1954", "B": "1975", "C": "1978", "D": "1982"}, "D",
     "现行宪法为 1982 年宪法（后经多次修正）。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "“法律面前人人平等”主要体现了法的？",
     {"A": "规范性", "B": "普遍性", "C": "国家意志性", "D": "程序性"}, "B",
     "平等适用体现了法对主体的普遍约束力。", "法学基础题库扩充-2026"),
    ("single_choice", "hard", "“法无明文规定不为罪，法无明文规定不处罚”体现了？",
     {"A": "罪刑法定原则", "B": "类推适用", "C": "从旧兼从轻", "D": "法律溯及力"}, "A",
     "这是罪刑法定原则的经典表述。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "我国最高国家行政机关是？",
     {"A": "全国人大", "B": "国务院", "C": "中央军委", "D": "最高人民法院"}, "B",
     "国务院即中央人民政府，是最高国家行政机关。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "下列属于我国公民基本权利的是？",
     {"A": "选举权", "B": "征税权", "C": "审判权", "D": "立法权"}, "A",
     "选举权与被选举权是公民基本政治权利；其余为国家机关职权。", "法学基础题库扩充-2026"),
    ("single_choice", "easy", "《唐律疏议》制定于哪个朝代？",
     {"A": "汉代", "B": "唐代", "C": "宋代", "D": "明代"}, "B",
     "《唐律疏议》为唐代长孙无忌等奉敕编订。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "春秋时期“铸刑书”公布成文法的是？",
     {"A": "郑国子产", "B": "晋国赵盾", "C": "魏国李悝", "D": "秦国商鞅"}, "A",
     "公元前 536 年郑国子产“铸刑书于鼎”。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "我国历史上第一部系统成文法典是？",
     {"A": "《法经》", "B": "《唐律》", "C": "《九章律》", "D": "《大清律例》"}, "A",
     "战国李悝编撰《法经》，为第一部系统成文法典。", "法学基础题库扩充-2026"),
    ("single_choice", "hard", "明代中央司法“三法司”指？",
     {"A": "刑部、大理寺、都察院", "B": "刑部、御史台、大理寺",
      "C": "廷尉、御史、丞相", "D": "以上都不对"}, "A",
     "明代三法司为刑部（审判）、大理寺（复核）、都察院（监察）。", "法学基础题库扩充-2026"),
    ("true_false", "easy", "宪法是国家的根本法，具有最高法律效力。",
     {"A": "正确", "B": "错误"}, "A",
     "宪法规定国家根本制度，效力高于普通法律。", "法学基础题库扩充-2026"),
    ("true_false", "medium", "习惯法在当代中国属于正式法律渊源。",
     {"A": "正确", "B": "错误"}, "B",
     "我国正式法律渊源以制定法为主，习惯并非法的主要正式渊源。", "法学基础题库扩充-2026"),
    ("multiple_choice", "medium", "下列属于我国宪法规定的公民基本权利的有？（多选）",
     {"A": "平等权", "B": "政治权利和自由", "C": "宗教信仰自由", "D": "依法纳税"}, "A,B,C",
     "平等权、政治自由、宗教信仰自由均属基本权利；依法纳税是基本义务。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "法治的核心要求是？",
     {"A": "法律至上、制约公权力", "B": "以言代法", "C": "个人权威", "D": "特权豁免"}, "A",
     "法治强调法律权威与对公权力的约束。", "法学基础题库扩充-2026"),
    ("single_choice", "easy", "法律关系由哪三要素构成？",
     {"A": "主体、客体、内容", "B": "立法、执法、司法",
      "C": "权利、义务、责任", "D": "以上都不对"}, "A",
     "法律关系三要素：主体、客体、内容（权利义务）。", "法学基础题库扩充-2026"),
    ("single_choice", "medium", "我国处理民族关系的基本政策是？",
     {"A": "民族自治", "B": "民族区域自治", "C": "民族同化", "D": "民族隔离"}, "B",
     "民族区域自治是解决民族问题的基本政治制度。", "法学基础题库扩充-2026"),
]

# 自编高质量法学基础题（仅在脚本 21 条去重后仍不足 30 时启用）
EXTRA_LAW_BASE = [
    ("single_choice", "easy", "我国宪法规定，国家机构实行什么组织和活动原则？",
     {"A": "民主集中制", "B": "三权分立", "C": "议行合一", "D": "权力制衡"}, "A",
     "宪法第三条：国家机构实行民主集中制原则。", "法学基础自编-2026"),
    ("single_choice", "medium", "下列属于我国国家审判机关的是？",
     {"A": "人民检察院", "B": "人民法院", "C": "公安机关", "D": "司法局"}, "B",
     "人民法院是国家的审判机关；人民检察院是法律监督机关。", "法学基础自编-2026"),
    ("single_choice", "medium", "我国宪法规定的国家元首职权由哪一机关行使？",
     {"A": "国务院总理", "B": "全国人大常委会委员长", "C": "国家主席", "D": "中央军委主席"}, "C",
     "国家主席代表国家，行使国家元首职权。", "法学基础自编-2026"),
    ("true_false", "easy", "我国实行依法治国，建设社会主义法治国家。",
     {"A": "正确", "B": "错误"}, "A",
     "1999 年宪法修正案将“依法治国，建设社会主义法治国家”写入宪法。", "法学基础自编-2026"),
    ("single_choice", "medium", "下列属于我国正式法律渊源的是？",
     {"A": "学说", "B": "判例", "C": "制定法", "D": "政策"}, "C",
     "我国以制定法为主要正式渊源；学说、判例、政策非正式渊源。", "法学基础自编-2026"),
    ("single_choice", "hard", "我国划分法律部门的主要依据是？",
     {"A": "法律效力等级", "B": "调整对象和调整方法", "C": "制定机关", "D": "适用范围"}, "B",
     "划分部门法主要看其调整的社会关系（对象）及调整方法。", "法学基础自编-2026"),
    ("single_choice", "medium", "我国刑法关于法律溯及力原则上采取？",
     {"A": "从新原则", "B": "从旧兼从轻", "C": "从新兼从轻", "D": "从旧原则"}, "B",
     "刑法第十二条确立从旧兼从轻原则。", "法学基础自编-2026"),
    ("multiple_choice", "medium", "下列属于我国国家象征的有？（多选）",
     {"A": "国旗", "B": "国徽", "C": "首都", "D": "货币"}, "A,B,C",
     "国旗、国歌、国徽、首都均为国家象征；货币不是。", "法学基础自编-2026"),
    ("single_choice", "easy", "我国公民年满多少周岁享有选举权和被选举权？",
     {"A": "16", "B": "18", "C": "20", "D": "22"}, "B",
     "宪法第三十四条：年满十八周岁公民享有选举权与被选举权。", "法学基础自编-2026"),
    ("single_choice", "medium", "我国最高国家权力机关是？",
     {"A": "国务院", "B": "全国人民代表大会", "C": "最高人民法院", "D": "中共中央"}, "B",
     "全国人大是最高国家权力机关。", "法学基础自编-2026"),
    ("true_false", "medium", "我国实行两党制。",
     {"A": "正确", "B": "错误"}, "B",
     "我国实行中国共产党领导的多党合作和政治协商制度，非两党制。", "法学基础自编-2026"),
    ("single_choice", "medium", "下列属于实体法的是？",
     {"A": "民事诉讼法", "B": "刑事诉讼法", "C": "刑法", "D": "行政诉讼法"}, "C",
     "刑法规定犯罪与刑罚的实体内容，属实体法；其余为程序法。", "法学基础自编-2026"),
    ("single_choice", "hard", "“法律事件”与“法律行为”的划分标准是？",
     {"A": "是否以当事人意志为转移", "B": "是否合法", "C": "是否产生后果", "D": "主体是否特定"}, "A",
     "法律事件是不以当事人意志为转移的客观事实；法律行为以意志为转移。", "法学基础自编-2026"),
    ("single_choice", "medium", "我国第一部社会主义类型的宪法颁布于哪一年？",
     {"A": "1949", "B": "1954", "C": "1975", "D": "1982"}, "B",
     "1954 年宪法是第一部社会主义类型宪法。", "法学基础自编-2026"),
    ("single_choice", "easy", "“依法治国，建设社会主义法治国家”写入宪法是在哪次宪法修正案？",
     {"A": "1988", "B": "1993", "C": "1999", "D": "2004"}, "C",
     "1999 年第二次宪法修正案写入“依法治国”。", "法学基础自编-2026"),
]


def normalize(text: str) -> str:
    """去掉空白与标点符号，仅保留字母/数字/汉字等，并转小写，用于内容比对。"""
    if not text:
        return ""
    out = []
    for ch in text:
        cat = unicodedata.category(ch)
        if cat.startswith("P") or cat.startswith("Z"):
            continue
        out.append(ch.lower())
    return "".join(out)


def api(method: str, path: str, token: str | None = None, body=None):
    url = BASE + path
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def login() -> str:
    resp = api("POST", "/api/v1/auth/login",
               body={"email": ADMIN_EMAIL, "password": ADMIN_PWD})
    return resp["access_token"]


def get_subject_ids(token: str) -> dict:
    subs = api("GET", "/api/v1/subjects", token=token)
    return {s["code"]: s["id"] for s in subs}


def get_existing_normals(subject_id: str) -> set:
    """读取库中该科目已有题目的归一化 content 集合（只读 DB）。"""
    con = sqlite3.connect(DB_PATH, timeout=10)
    try:
        con.execute("PRAGMA busy_timeout=10000")
        cur = con.cursor()
        cur.execute(
            "SELECT content FROM questions WHERE subject_id = ?", (subject_id,))
        return {normalize(row[0]) for row in cur.fetchall() if row[0]}
    finally:
        con.close()


def get_count(subject_id: str) -> int:
    return int(api("GET", f"/api/v1/questions/count?subject_id={subject_id}")["count"])


def build_plan(subject_id: str):
    """返回 (to_add 列表, current_count, skipped_target, skipped_dup)。"""
    existing = get_existing_normals(subject_id)
    current = get_count(subject_id)
    added_norm: set = set()
    to_add = []
    skipped_dup = 0
    skipped_target = 0
    for cand in LAW_BASE_QUESTIONS + EXTRA_LAW_BASE:
        nn = normalize(cand[2])
        if nn in existing or nn in added_norm:
            skipped_dup += 1
            continue
        if current + len(to_add) >= TARGET:
            skipped_target += 1
            continue
        to_add.append(cand)
        added_norm.add(nn)
    return to_add, current, skipped_target, skipped_dup


def main():
    parser = argparse.ArgumentParser(description="幂等补齐 law_base 至 30 题")
    parser.add_argument("--apply", action="store_true", help="真实入库（默认仅 dry-run）")
    parser.add_argument("--dry-run", action="store_true", help="仅预览（默认行为）")
    args = parser.parse_args()
    apply_mode = args.apply

    token = login()
    print("[OK] 登录成功（token 已获取，不打印）")
    subj_ids = get_subject_ids(token)
    subject_id = subj_ids.get(SUBJECT_CODE)
    if not subject_id:
        print(f"[ERROR] 未找到科目 {SUBJECT_CODE}", file=sys.stderr)
        sys.exit(1)

    to_add, current, skipped_target, skipped_dup = build_plan(subject_id)

    print(f"\n=== law_base 当前计数：{current} ，目标：{TARGET} ===")
    print(f"将新增 {len(to_add)} 条；因目标已达而跳过 {skipped_target} 条；"
          f"因与库重复而跳过 {skipped_dup} 条")
    print("--- 待新增题目预览 ---")
    for i, (qtype, diff, content, _opts, answer, _analysis, source) in enumerate(to_add, 1):
        print(f"  {i:>2}. [{qtype}/{diff}] {answer} | {content}")

    if not apply_mode:
        print("\n[DRY-RUN] 未做任何修改。加 --apply 以真实入库。")
        return

    ok = 0
    fail = 0
    for (qtype, diff, content, options, answer, analysis, source) in to_add:
        body = {
            "subject_id": subject_id,
            "type": qtype,
            "difficulty": diff,
            "content": content,
            "options": options,
            "answer": answer,
            "analysis": analysis,
            "source": source,
            "year": 2025,
        }
        try:
            api("POST", "/api/v1/admin/questions", token=token, body=body)
            ok += 1
            print(f"  [ADD] {content[:24]} ...")
        except Exception as e:  # noqa: BLE001
            fail += 1
            print(f"  [FAIL] {content[:24]} -> {e}", file=sys.stderr)

    final = get_count(subject_id)
    print(f"\n=== 入库结果：成功 {ok}，失败 {fail} ===")
    print(f"=== law_base 最终计数：{final} （目标 {TARGET}）===")
    if final != TARGET:
        print(f"[WARN] 最终计数 {final} != 目标 {TARGET}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
