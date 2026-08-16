# -*- coding: utf-8 -*-
"""
知识点自动标注脚本（考研测试平台）
- 直接操作 SQLite (server/kaoyan_dev.db)，改库前自动备份。
- 步骤：
  1. 备份 kaoyan_dev.db -> kaoyan_dev.db.bak
  2. 去重：同科目同名知识点(归一化)合并，题目迁到规范 KP，删冗余行
  3. 标注：对每科未标注题目，用关键词打分分配到最合适已有 KP；
     单 KP 科目直接全量分配；无命中回退到该科首个 KP（保证覆盖率 100%）
- 用法：
  python tag_knowledge_points.py            # 执行标注
  python tag_knowledge_points.py --dry-run  # 仅统计，不改库
"""
import os
import re
import json
import shutil
import sqlite3

DB = os.path.join(os.path.dirname(__file__), "..", "kaoyan_dev.db")
DB = os.path.abspath(DB)
BAK = DB + ".bak"

norm = lambda s: re.sub(r"\s+", "", s or "")


def backup():
    if not os.path.exists(BAK):
        shutil.copyfile(DB, BAK)
        print(f"[backup] 已备份 -> {BAK}")
    else:
        print(f"[backup] 备份已存在，跳过: {BAK}")


def text_of(q):
    """拼接题目可检索文本：题干+解析+选项。"""
    parts = [q["content"] or "", q["analysis"] or ""]
    opts = q.get("options")
    if isinstance(opts, str):
        try:
            opts = json.loads(opts)
        except Exception:
            opts = None
    if isinstance(opts, dict):
        parts.append(" ".join(str(v) for v in opts.values()))
    elif isinstance(opts, list):
        for o in opts:
            if isinstance(o, dict):
                parts.append(str(o.get("text", "")))
    return " ".join(parts)


# ---------------- 每科 知识点 -> 关键词 ----------------
# 顺序即优先级；同分时取靠前的。
KEYMAP = {
    "political_2024": [
        ("马克思主义基本原理", ["矛盾", "实践", "认识", "唯物", "辩证", "剩余价值", "资本", "商品", "价值", "劳动", "异化", "唯物史观", "科学社会主义", "政治经济学", "规律", "真理"]),
        ("毛泽东思想和中国特色社会主义理论体系概论", ["社会主义", "中国特色", "改革开放", "新时代", "习近平", "现代化", "初级阶段", "市场经济", "三个代表", "科学发展观", "邓小平", "发展理念", "共同富裕"]),
        ("中国近现代史纲要", ["鸦片", "革命", "辛亥革命", "建国", "共产党", "抗战", "解放战争", "近代", "洋务", "维新", "新民主主义", "五四运动", "洋务运动", "长征", "中共"]),
        ("思想道德修养与法律基础", ["道德", "法律", "法治", "理想", "人生", "宪法", "价值", "诚信", "爱国主义", "权利", "义务", "社会公德", "法治精神", "德治"]),
        ("形势与政策", ["会议", "二十", "报告", "当前", "国际", "2025", "2026", "二十大", "两会", "外交", "政策", "全球", "局势"]),
    ],
    "math_1": [
        ("高等数学", ["极限", "导数", "微分", "积分", "连续", "函数", "中值定理", "多元", "重积分", "级数", "泰勒", "洛必达", "渐近线", "曲率"]),
        ("数学分析", ["极限", "导数", "连续", "函数", "级数", "一致连续", "上确界", "下确界", "黎曼"]),
        ("线性代数", ["矩阵", "行列式", "向量", "线性", "特征值", "特征向量", "二次型", "方程组", "秩", "可逆", "正交", "相似", "对角化"]),
        ("概率论与数理统计", ["概率", "随机", "分布", "期望", "方差", "样本", "正态", "贝叶斯", "泊松", "指数分布", "大数", "中心极限", "协方差", "矩"]),
        ("常微分方程", ["微分方程", "常微分", "初值", "通解", "特解", "欧拉", "可分离", "齐次方程", "一阶线性"]),
    ],
    "math_2": [
        ("高数", ["极限", "导数", "微分", "积分", "连续", "函数", "中值定理", "多元", "重积分", "泰勒", "洛必达", "渐近线"]),
        ("线代", ["矩阵", "行列式", "向量", "线性", "特征值", "二次型", "方程组", "秩", "可逆", "正交"]),
        ("概率", ["概率", "随机", "分布", "期望", "方差", "样本", "正态", "贝叶斯", "泊松"]),
    ],
    "math_3": [
        ("高数", ["极限", "导数", "微分", "积分", "连续", "函数", "中值定理", "多元", "重积分", "级数", "泰勒", "洛必达"]),
        ("线代", ["矩阵", "行列式", "向量", "线性", "特征值", "二次型", "方程组", "秩", "可逆", "正交"]),
        ("概率", ["概率", "随机", "分布", "期望", "方差", "样本", "正态", "贝叶斯", "泊松", "指数分布", "协方差"]),
    ],
    "english_1": [
        ("写作", ["write an essay", "directions:", "you should", "dear", "letter", "作文", "议论文"]),
        ("阅读理解", ["passage", "reading", "according to the passage", "text", "the author", "paragraph", "阅读"]),
        ("翻译", ["translate", "translation", "中文", "译成", "翻译", "chinese"]),
        ("完形填空", ["cloze", "blank", "fill in", "完形", "appropriate word"]),
        ("词汇与语法", ["grammar", "vocabulary", "synonym", "choose the word", "best completes", "语法", "词汇"]),
    ],
    "english_2": [
        ("写作", ["write an essay", "directions:", "you should", "dear", "letter", "作文"]),
        ("阅读理解", ["passage", "reading", "according to the passage", "the author", "paragraph", "阅读"]),
        ("翻译", ["translate", "translation", "中文", "译成", "翻译", "chinese"]),
        ("完形填空", ["cloze", "blank", "fill in", "完形", "appropriate word"]),
    ],
    "computer_408": [
        ("数据结构", ["树", "图", "栈", "队列", "排序", "查找", "哈希", "链表", "线性表", "二叉树", "堆", "串", "冒泡", "折半", "平衡树", "红黑"]),
        ("计算机组成原理", ["指令", "CPU", "存储", "寄存器", "流水线", "cache", "总线", "寻址", "ALU", "微程序", "主存", "MAR", "MDR", "Cache"]),
        ("操作系统", ["进程", "线程", "调度", "死锁", "内存", "虚拟", "文件系统", "中断", "信号量", "页面", "PV", "并发", "临界"]),
        ("计算机网络", ["TCP", "IP", "HTTP", "路由", "协议", "拥塞", "子网", "OSI", "UDP", "ARP", "DNS", "传输层", "以太网", "握手"]),
        ("数据库原理", ["SQL", "范式", "事务", "索引", "查询", "锁", "ER", "关系", "主键", "外键", "视图", "规范化", "死锁", "并发"]),
    ],
    "431": [
        ("货币金融学", ["货币", "利率", "央行", "商业银行", "通胀", "货币政策", "信用", "准备金", "基础货币", "M2", "贴现", "金融市场"]),
        ("公司金融", ["资本", "股利", "NPV", "融资", "资本结构", "期权", "估值", "现金流", "杠杆", "ROE", "IRR", "并购", "加权平均", "WACC"]),
        ("国际金融", ["汇率", "国际收支", "外汇", "国际", "避险", "套汇", "远期", "离岸", "经常账户", "资本账户"]),
        ("投资学", ["资产", "组合", "CAPM", "风险", "收益", "有效市场", "β", "套利", "夏普", "证券", "市场组合", "系统风险"]),
    ],
    "199": [
        ("199逻辑", ["推理", "命题", "论证", "结论", "前提", "逻辑", "削弱", "加强", "假设", "谬误", "归纳", "演绎"]),
        ("199初等数学", ["函数", "方程", "几何", "数列", "排列", "组合", "概率", "不等式", "绝对值", "三角", "解析几何"]),
        ("199写作", ["论证有效性", "论说文", "写作", "题干", "谬误分析"]),
    ],
    "396": [
        ("396逻辑", ["推理", "命题", "论证", "结论", "前提", "逻辑", "削弱", "加强", "假设", "谬误"]),
        ("396微积分", ["函数", "极限", "导数", "积分", "微分", "级数", "连续", "中值定理"]),
        ("396写作", ["论证有效性", "论说文", "写作", "题干"]),
    ],
    "mechanics": [
        ("材料力学", ["应力", "应变", "强度", "梁", "弯曲", "扭转", "轴向", "截面", "拉压", "剪切"]),
        ("结构力学", ["弯矩", "剪力", "支座", "节点", "桁架", "位移法", "力法", "静定", "超静定", "影响线"]),
    ],
    "subj_306": [
        ("生理学", ["神经", "循环", "呼吸", "消化", "泌尿", "内分泌", "血液", "细胞", "心肌", "突触", "肾小球"]),
        ("病理学", ["炎症", "肿瘤", "坏死", "凋亡", "血栓", "梗死", "肉芽肿", "硬化", "病理"]),
        ("生物化学", ["蛋白", "酶", "糖代谢", "脂代谢", "DNA", "RNA", "基因", "代谢", "三羧酸", "糖酵解"]),
        ("内科学", ["心", "肺", "肝", "肾", "诊断", "临床", "高血压", "糖尿病", "肺炎"]),
        ("外科学", ["手术", "创伤", "感染", "肿瘤外科", "麻醉", "切口", "引流"]),
    ],
    "subj_311": [
        ("教育学原理", ["教育", "教学", "学生", "教师", "学习理论", "德育", "课程", "教育目的"]),
        ("教育原理", ["教育", "教学", "学生", "教师", "学习理论", "课程"]),
        ("课程与教学", ["课程", "教学", "设计", "目标", "教学模式", "课程标准"]),
        ("心理学基础", ["心理", "认知", "动机", "发展", "人格", "行为主义", "建构"]),
    ],
    "subj_312": [
        ("认知心理学", ["注意", "记忆", "思维", "语言", "知觉", "表征", "认知"]),
        ("发展心理学", ["发展", "儿童", "年龄", "阶段", "皮亚杰", "依恋"]),
        ("社会心理学", ["社会", "群体", "态度", "从众", "人际", "刻板"]),
        ("心理学", ["心理", "行为", "实验", "被试", "变量"]),
    ],
    "subj_313": [
        ("中国古代史", ["秦汉", "唐宋", "明清", "封建", "王朝", "古代", "科举", "郡县"]),
        ("中国近代史", ["鸦片", "洋务", "辛亥", "民国", "近代", "五四运动", "北洋"]),
        ("世界史", ["罗马", "希腊", "文艺复兴", "工业革命", "二战", "欧洲", "美国", "法国大革命"]),
        ("历史学", ["历史", "史料", "史学", "编年", "纪传"]),
    ],
    "subj_414": [
        ("植物学", ["根", "茎", "叶", "花", "种子", "光合", "植物", "组织", "器官"]),
        ("植物生理", ["蒸腾", "光合", "激素", "植物生理", "呼吸作用", "光周期"]),
        ("生物化学", ["酶", "代谢", "蛋白", "核酸", "糖代谢", "三羧酸"]),
        ("遗传学", ["基因", "遗传", "染色体", "变异", "孟德尔", "DNA", "分离定律"]),
    ],
    "subj_415": [
        ("动物学", ["动物", "门", "纲", "物种", "进化", "分类", "昆虫"]),
        ("动物生理", ["循环", "呼吸", "神经", "内分泌", "动物", "血液", "排泄"]),
        ("免疫学", ["免疫", "抗体", "抗原", "淋巴", "疫苗", "T细胞", "B细胞"]),
        ("生物化学", ["酶", "蛋白", "代谢", "核酸", "糖代谢"]),
    ],
}


def dedup_kps(cur):
    """同科目同名(归一化)知识点合并，保留首个，其余题目迁过去并删除。"""
    cur.execute("SELECT id, subject_id, name FROM knowledge_points")
    rows = cur.fetchall()
    by_key = {}
    dup_ids = []
    canonical = {}
    for kp_id, subj_id, name in rows:
        key = (subj_id, norm(name))
        if key in by_key:
            # 重复：把本行题目迁到 canonical
            canon_id = by_key[key]
            cur.execute("UPDATE questions SET knowledge_point_id=? WHERE knowledge_point_id=?", (canon_id, kp_id))
            dup_ids.append(kp_id)
        else:
            by_key[key] = kp_id
            canonical[key] = kp_id
    if dup_ids:
        cur.execute("DELETE FROM knowledge_points WHERE id IN (%s)" % ",".join("?" * len(dup_ids)), dup_ids)
    return len(dup_ids)


def load_kps(cur, subj_id):
    """返回 [(kp_id, kp_name), ...] 按 KEYMAP 顺序优先。"""
    cur.execute("SELECT id, name FROM knowledge_points WHERE subject_id=?", (subj_id,))
    rows = cur.fetchall()
    # 按 KEYMAP 顺序排序，未命中的放到后面
    order = {name: i for i, (name, _) in enumerate(KEYMAP.get("", []))}
    return rows


def main():
    dry = "--dry-run" in __import__("sys").argv
    if not dry:
        backup()
    conn = sqlite3.connect(DB)
    conn.execute("PRAGMA busy_timeout=30000")
    cur = conn.cursor()

    # 1) 去重
    n_dup = dedup_kps(cur)
    print(f"[dedup] 合并重复知识点 {n_dup} 行")

    # 2) 加载活跃科目与知识点
    cur.execute("SELECT id, code, name FROM subjects WHERE is_active=1 ORDER BY code")
    subjects = cur.fetchall()

    total_tagged = 0
    total_untagged_before = 0
    report = []

    for subj_id, code, sname in subjects:
        # 该科知识点
        cur.execute("SELECT id, name FROM knowledge_points WHERE subject_id=?", (subj_id,))
        kps = cur.fetchall()
        if not kps:
            report.append((code, 0, 0, "无KP(跳过)"))
            continue
        kp_by_name = {norm(n): i for i, n in kps}
        # 按 KEYMAP 顺序构造 (kp_id, keywords) 列表
        keymap = KEYMAP.get(code, [])
        scored = []
        for kname, kws in keymap:
            kid = kp_by_name.get(norm(kname))
            if kid:
                scored.append((kid, kws))
        # 任何未在 keymap 的 KP 作为兜底（默认首个）
        default_kid = kps[0][0]

        # 取未标注题目
        cur.execute("SELECT id, content, analysis, options, type FROM questions WHERE subject_id=? AND knowledge_point_id IS NULL", (subj_id,))
        untagged = cur.fetchall()
        total_untagged_before += len(untagged)

        assigned = 0
        for qid, content, analysis, options, qtype in untagged:
            q = {"content": content, "analysis": analysis, "options": options}
            txt = text_of(q).lower()
            best_kid, best_score = default_kid, 0
            for kid, kws in scored:
                score = 0
                for kw in kws:
                    score += txt.count(kw.lower())
                if score > best_score:
                    best_score, best_kid = score, kid
            if not dry:
                cur.execute("UPDATE questions SET knowledge_point_id=? WHERE id=?", (best_kid, qid))
            assigned += 1

        # 统计
        cur.execute("SELECT COUNT(*) FROM questions WHERE subject_id=?", (subj_id,))
        tot = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM questions WHERE subject_id=? AND knowledge_point_id IS NOT NULL", (subj_id,))
        tagged = cur.fetchone()[0]
        pct = (tagged / tot * 100) if tot else 0
        total_tagged += tagged
        report.append((code, tot, tagged, f"{pct:.0f}%"))

    if not dry:
        conn.commit()
    conn.close()

    print("\n=== 标注结果（按科目）===")
    print(f"{'code':<20}{'总题':>6}{'已标':>6}{'覆盖率':>8}")
    for code, tot, tagged, pct in report:
        print(f"{code:<20}{tot:>6}{tagged:>6}{pct:>8}")
    cur2 = sqlite3.connect(DB)
    total = cur2.execute("SELECT COUNT(*) FROM questions q JOIN subjects s ON q.subject_id=s.id WHERE s.is_active=1").fetchone()[0]
    tagged_all = cur2.execute("SELECT COUNT(*) FROM questions q JOIN subjects s ON q.subject_id=s.id WHERE s.is_active=1 AND q.knowledge_point_id IS NOT NULL").fetchone()[0]
    cur2.close()
    print(f"\n活跃题目总计 {total}，已标注 {tagged_all}，整体覆盖率 {tagged_all/total*100:.1f}%")
    if dry:
        print("[dry-run] 未改库")


if __name__ == "__main__":
    main()
