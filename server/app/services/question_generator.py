"""
AI-free question generator for the 考研刷题平台.

Uses pure template / rule-based generation — no external AI API required.
"""
import re
import json
import random
from typing import Optional

# ─────────────────────────────────────────────────────────────────────────────
# Public API
# ─────────────────────────────────────────────────────────────────────────────

def generate_questions_from_content(
    content: str,
    subject_id: str,
    count: int = 5,
    types: Optional[list[str]] = None,
    difficulty: str = "medium",
) -> list[dict]:
    """
    Generate multiple-choice / true-false / blank-fill questions from input content.

    Args:
        content      – knowledge description / textbook excerpt (raw text)
        subject_id   – UUID of the parent subject
        count        – target total question count (default 5)
        types        – list of question types to generate; defaults to standard set
        difficulty   – "easy" | "medium" | "hard" (default "medium")

    Returns:
        List[dict], each dict conforms to the platform's Question schema:
        {
            "type", "difficulty", "content", "options", "answer",
            "analysis", "knowledge_point", "source", "year"
        }
    """
    if types is None:
        types = ["single_choice", "multiple_choice", "true_false", "blank_fill"]

    # Normalise difficulty
    diff = _norm_difficulty(difficulty)

    # IMPORTANT: do NOT replace short user content with a hard-coded CS/408
    # topic pool. A short topic phrase (e.g. "中国特色社会主义") must stay
    # on-topic for the selected subject; sentence extraction below handles
    # short phrases gracefully. Sentence extraction then runs on the user's
    # own words so generated questions match the chosen subject.

    # Extract facts / key sentences
    sentences = _extract_sentences(content)
    if len(sentences) < 2:
        sentences = _split_long_sentences(content)

    # Distribute question slots across requested types
    slots = _distribute_slots(count, types)

    questions = []
    used_indices: set[int] = set()

    for qtype, n in slots.items():
        for _ in range(n):
            # Pick a sentence we haven't used yet
            idx = _pick_unused(used_indices, len(sentences))
            if idx is None:
                break
            used_indices.add(idx)
            sentence = sentences[idx]

            try:
                q = _generate_one(sentence, qtype, diff)
                questions.append(q)
            except Exception:
                # If generation fails for one sentence, skip silently
                pass

    # If we fell short (e.g. too few sentences), backfill by RE-USING the user's
    # own content so generated questions stay on-topic for the selected subject
    # instead of drifting to a hard-coded CS/408 topic pool.
    while len(questions) < count and sentences:
        idx = _pick_unused(used_indices, len(sentences))
        if idx is None:
            # exhausted unique sentences — allow reuse with a random pick
            idx = random.randrange(len(sentences))
        used_indices.add(idx)
        sentence = sentences[idx]
        qtype = random.choice(types)
        prev_len = len(questions)
        try:
            q = _generate_one(sentence, qtype, diff)
            questions.append(q)
        except Exception:
            pass
        # Safety: avoid an infinite loop if generation keeps failing
        if len(questions) == prev_len:
            break

    # Absolute last resort: only when there is genuinely no usable content.
    while len(questions) < count:
        q = _generate_fallback_question(types, diff)
        questions.append(q)

    return questions


# ─────────────────────────────────────────────────────────────────────────────
# Sentence extraction
# ─────────────────────────────────────────────────────────────────────────────

def _extract_sentences(text: str) -> list[str]:
    """
    Split text into declarative sentences suitable for question generation.
    Filters out very short fragments and pure connective phrases.
    """
    # Split on Chinese / English sentence terminators
    raw = re.split(r'[。！？\n]+', text)
    sentences = []
    for s in raw:
        s = s.strip()
        # Skip empty / pure connective fragments
        if len(s) >= 4 and not _is_connective(s):
            sentences.append(s)
    if not sentences:
        # Whole input may be a short topic/phrase without sentence terminators.
        t = text.strip()
        if len(t) >= 2:
            sentences.append(t)
    return sentences


def _split_long_sentences(text: str) -> list[str]:
    """If we only have 1-2 sentences, try splitting on commas / enumeration markers."""
    parts = re.split(r'[,，、；;]+', text)
    return [p.strip() for p in parts if len(p.strip()) >= 8]


def _is_connective(s: str) -> bool:
    """Return True for pure connective / transitional phrases."""
    connectors = {
        '因此', '所以', '但是', '然而', '并且', '而且', '不过', '此外',
        '同时', '另外', '综上所述', '总之', '由此可见', '从而', '由于',
    }
    return any(s.startswith(c) for c in connectors)


# ─────────────────────────────────────────────────────────────────────────────
# Slot distribution
# ─────────────────────────────────────────────────────────────────────────────

def _distribute_slots(total: int, types: list[str]) -> dict[str, int]:
    """Roughly evenly distribute `total` questions across `types`."""
    result: dict[str, int] = {t: 0 for t in types}
    for i, t in enumerate(types):
        result[t] = total // len(types) + (1 if i < total % len(types) else 0)
    return result


def _pick_unused(used: set[int], total: int) -> Optional[int]:
    """Return a random index not in `used`, or None if exhausted."""
    remaining = [i for i in range(total) if i not in used]
    return random.choice(remaining) if remaining else None


# ─────────────────────────────────────────────────────────────────────────────
# Difficulty helpers
# ─────────────────────────────────────────────────────────────────────────────

DIFFICULTY_LEVELS = ["easy", "medium", "hard"]

def _norm_difficulty(d: str) -> str:
    d = d.lower().strip()
    return d if d in DIFFICULTY_LEVELS else "medium"


def _random_distractors_wrong(sentence: str, count: int = 3) -> list[str]:
    """
    Generate `count` plausible wrong answers by transforming the key fact.
    Strategies applied randomly:
      - Negate the key assertion
      - Shift a numeric modifier
      - Swap subject / object
      - Pick an adjacent unrelated concept
    """
    strategies = [
        _distractor_negate,
        _distractor_shift_number,
        _distractor_swap_subject,
        _distractor_exaggerate,
        _distractor_adjacent_term,
    ]
    results = []
    for _ in range(count):
        strat = random.choice(strategies)
        d = strat(sentence)
        if d and d != sentence and len(d) >= 4:
            results.append(d)
    # Fallback generic wrong answers if strategies produced too few
    while len(results) < count:
        results.append(f"该说法不符合{sentence[:6]}的实际情况")
    return results[:count]


# ── Distractor strategies ────────────────────────────────────────────────────

def _distractor_negate(sentence: str) -> str:
    """Make a correct statement sound incorrect."""
    # Try to find a negative word to insert
    negation_patterns = [
        (r'是', '不是'),
        (r'可以', '不可以'),
        (r'能够', '不能'),
        (r'有', '没有'),
        (r'会', '不会'),
        (r'必须', '不必'),
        (r'所有', '并非所有'),
        (r'一定', '不一定'),
        (r'必须', '无需'),
        (r'只能', '不仅'),
    ]
    for pattern, replacement in negation_patterns:
        if re.search(pattern, sentence):
            return re.sub(pattern, replacement, sentence, count=1)
    return f"该说法不正确，{sentence}"


def _distractor_shift_number(sentence: str) -> str:
    """Shift a numeric value up or down."""
    m = re.search(r'(\d+)\s*(倍|次|个|%|％|年|月|日|万|亿|千)', sentence)
    if m:
        num = int(m.group(1))
        unit = m.group(2)
        new_num = num * 2 if random.random() > 0.5 else max(1, num // 2)
        return re.sub(r'\d+\s*' + re.escape(unit), f'{new_num}{unit}', sentence, count=1)
    # Shift embedded years
    m2 = re.search(r'(19|20)\d{2}', sentence)
    if m2:
        yr = int(m2.group())
        return sentence.replace(m2.group(), str(yr + random.choice([-10, 10])))
    return sentence


def _distractor_swap_subject(sentence: str) -> str:
    """Swap the subject of a sentence."""
    # Find "X的Y" or "X是Y" patterns
    m = re.search(r'([^，。,，]+)的([^，。,，]+)', sentence)
    if m:
        return f"{m.group(2)}的{m.group(1)}"
    return sentence


def _distractor_exaggerate(sentence: str) -> str:
    """Exaggerate a claim."""
    exaggerations = [
        (r'可能', '必然'),
        (r'有时', '总是'),
        (r'部分', '全部'),
        (r'一般', '所有'),
        (r'通常', '一定'),
        (r'可以', '只能'),
    ]
    for pattern, replacement in exaggerations:
        if re.search(pattern, sentence):
            return re.sub(pattern, replacement, sentence, count=1)
    return f"{sentence}，且影响范围极广"


def _distractor_adjacent_term(sentence: str) -> str:
    """Replace a key term with an adjacent wrong one from a topic map."""
    # Common subject-adjacent wrong terms
    adjacent_map = {
        'cpu': 'gpu',
        '进程': '线程',
        '线程': '协程',
        '内存': '缓存',
        '算法': '数据结构',
        'tcp': 'udp',
        'http': 'https',
        '数据库': '数据仓库',
        '线性表': '链表',
        '二叉树': '二叉堆',
        '排序': '查找',
        '递归': '迭代',
        '面向对象': '面向过程',
        '编译': '解释',
        '汇编': '机器码',
        '操作系统': '编译器',
        '进程': '程序',
        '死锁': '活锁',
        '同步': '异步',
        '缓存': '寄存器',
        '栈': '队列',
    }
    for key, wrong in adjacent_map.items():
        if key in sentence:
            return sentence.replace(key, wrong)
    return sentence


# ─────────────────────────────────────────────────────────────────────────────
# Per-type question generators
# ─────────────────────────────────────────────────────────────────────────────

def _generate_one(sentence: str, qtype: str, difficulty: str) -> dict:
    """Route to the appropriate type-specific generator."""
    dispatch = {
        "single_choice": _gen_single_choice,
        "multiple_choice": _gen_multiple_choice,
        "true_false": _gen_true_false,
        "blank_fill": _gen_blank_fill,
        "short_answer": _gen_short_answer,
        "essay": _gen_essay,
    }
    # Normalise type key
    key = qtype.lower().replace(" ", "_")
    generator = dispatch.get(key, _gen_single_choice)
    return generator(sentence, difficulty)


def _gen_single_choice(sentence: str, difficulty: str) -> dict:
    """Generate a single-choice question from a factual sentence."""
    # Identify a key fact to turn into a question
    question_stem = _make_stem(sentence)
    correct = _extract_fact(sentence)

    # Build 4 options: correct + 3 plausible distractors
    distractors = _random_distractors_wrong(sentence, count=3)
    all_options = [correct] + distractors
    random.shuffle(all_options)

    keys = ["A", "B", "C", "D"]
    options = [{"key": keys[i], "text": all_options[i]} for i in range(len(all_options))]
    answer_key = keys[all_options.index(correct)]

    return {
        "type": "single_choice",
        "difficulty": difficulty,
        "content": question_stem,
        "options": options,
        "answer": answer_key,
        "analysis": f"根据题干描述，{correct}。{_get_distractor_hint(distractors, answer_key, keys)}",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


def _gen_multiple_choice(sentence: str, difficulty: str) -> dict:
    """Generate a multiple-choice question."""
    # Extract 2-3 facts from the sentence
    facts = _extract_multiple_facts(sentence)
    if len(facts) < 2:
        facts = [sentence, _distractor_negate(sentence)]

    correct_count = min(len(facts), random.randint(2, 3))
    correct_facts = random.sample(facts, correct_count)

    all_options = correct_facts[:]
    # Add wrong distractors to reach 4-5 total
    remaining = [f for f in facts if f not in correct_facts]
    distractors = _random_distractors_wrong(sentence, count=max(0, 4 - len(all_options)))
    all_options += distractors[: 5 - len(all_options)]

    random.shuffle(all_options)
    keys = ["A", "B", "C", "D", "E"]
    options = [{"key": keys[i], "text": all_options[i]} for i in range(len(all_options))]
    answer_keys = sorted([keys[all_options.index(f)] for f in correct_facts])

    return {
        "type": "multiple_choice",
        "difficulty": difficulty,
        "content": _make_stem(sentence, multi=True),
        "options": options,
        "answer": ",".join(answer_keys),
        "analysis": f"本题涉及多个知识点，正确答案为{','.join(answer_keys)}，其余选项与题干描述不符。",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


def _gen_true_false(sentence: str, difficulty: str) -> dict:
    """Generate a true/false question from a statement."""
    # Sometimes flip the statement to make it false
    is_true = random.random() > 0.3
    if is_true:
        statement = sentence
        answer = "true"
    else:
        statement = _distractor_negate(sentence)
        answer = "false"

    return {
        "type": "true_false",
        "difficulty": difficulty,
        "content": statement,
        "options": [
            {"key": "A", "text": "正确"},
            {"key": "B", "text": "错误"},
        ],
        "answer": answer,
        "analysis": f"该判断{'正确' if is_true else '错误'}，原因是{_extract_fact(sentence)}。",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


def _gen_blank_fill(sentence: str, difficulty: str) -> dict:
    """Generate a blank-fill question."""
    # Replace a key number or specific term with ____
    blank_content = _insert_blank(sentence)
    answer_text = _extract_blank_answer(sentence)

    return {
        "type": "blank",
        "difficulty": difficulty,
        "content": blank_content,
        "options": None,
        "answer": json.dumps({"answers": [answer_text], "tolerance": None}, ensure_ascii=False),
        "analysis": f"根据题干描述，空缺部分应填入「{answer_text}」。",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


def _gen_short_answer(sentence: str, difficulty: str) -> dict:
    """Generate a short-answer question with a rubric."""
    question = _make_stem(sentence, ask=True)
    answer_data = {
        "rubric": f"答案要点：{_extract_fact(sentence)}",
        "keywords": [_extract_knowledge_point(sentence)],
        "max_score": 5,
    }
    return {
        "type": "short_answer",
        "difficulty": difficulty,
        "content": question,
        "options": None,
        "answer": json.dumps(answer_data, ensure_ascii=False),
        "analysis": "本题需结合相关知识点进行回答，言之有理即可。",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


def _gen_essay(sentence: str, difficulty: str) -> dict:
    """Generate an essay question with rubric."""
    question = _make_stem(sentence, ask=True) + "，请结合相关理论进行论述。"
    answer_data = {
        "rubric": f"参考答案：{_extract_fact(sentence)}",
        "structure": ["引入", "论点展开", "总结"],
        "max_score": 15,
    }
    return {
        "type": "essay",
        "difficulty": difficulty,
        "content": question,
        "options": None,
        "answer": json.dumps(answer_data, ensure_ascii=False),
        "analysis": "本题需展开论述，要求观点明确、论据充分、逻辑清晰。",
        "knowledge_point": _extract_knowledge_point(sentence),
        "source": "AI生成",
        "year": 2025,
    }


# ─────────────────────────────────────────────────────────────────────────────
# Fallback question generator
# ─────────────────────────────────────────────────────────────────────────────

GENERIC_TOPICS = [
    ("CPU的中文名称是中央处理器，负责执行指令和处理数据。", "中央处理器", "计算机组成原理"),
    ("进程是程序的一次执行实例，是系统进行资源分配和调度的基本单位。", "进程与程序", "操作系统"),
    ("TCP协议是面向连接的可靠传输协议，提供可靠的数据流服务。", "TCP特性", "计算机网络"),
    ("算法的复杂度分为时间复杂度和空间复杂度，用于衡量算法效率。", "算法复杂度", "数据结构与算法"),
    ("数据库事务具有ACID特性：原子性、一致性、隔离性、持久性。", "ACID特性", "数据库原理"),
    ("HTTP是无状态的应用层协议，基于请求-响应模式进行通信。", "HTTP特性", "计算机网络"),
    ("操作系统的主要功能包括进程管理、存储管理、设备管理和文件管理。", "操作系统功能", "操作系统"),
    ("排序算法可以分为内部排序和外部排序两大类。", "排序分类", "数据结构与算法"),
    ("计算机网络分层模型中，TCP/IP协议栈包括网络接口层、网络层、传输层和应用层。", "网络分层", "计算机网络"),
    ("进程同步的方法包括互斥锁、信号量、管程和消息传递等。", "进程同步", "操作系统"),
]


def _generic_kaoyan_fallback(content_hint: str) -> str:
    """Use a generic topic when input content is too short."""
    # Try to pick a relevant topic based on keyword match
    for sentence, _, _ in GENERIC_TOPICS:
        if any(kw in content_hint for kw in ['cpu', 'CPU', '处理器', '计算机']):
            return sentence
        if any(kw in content_hint for kw in ['进程', '线程', '操作', '系统']):
            return sentence
        if any(kw in content_hint for kw in ['网络', '协议', 'TCP', 'HTTP']):
            return sentence
        if any(kw in content_hint for kw in ['数据库', 'SQL', '事务']):
            return sentence
    # Default: pick random
    sentence, _, _ = random.choice(GENERIC_TOPICS)
    return sentence


def _generate_fallback_question(types: list[str], difficulty: str) -> dict:
    """Generate a question from the generic topic pool."""
    sentence, fact, kp = random.choice(GENERIC_TOPICS)
    qtype = random.choice(types)
    return _generate_one(sentence, qtype, difficulty)


# ─────────────────────────────────────────────────────────────────────────────
# Sentence → question helpers
# ─────────────────────────────────────────────────────────────────────────────

def _make_stem(sentence: str, multi: bool = False, ask: bool = False) -> str:
    """
    Turn a factual sentence into a question stem.

    Patterns:
      - "X是Y" → "关于X的说法正确的是？"
      - "X具有Y" → "以下关于X的描述，正确的是？"
      - "X包括Y" → "以下哪项属于X的范畴？"
      - general → "以下关于本知识点的描述，正确的是？"
    """
    if ask:
        # Short-answer / essay style
        if '是' in sentence:
            m = re.search(r'([^，,。]+)是([^，,。]+)', sentence)
            if m:
                return f"{m.group(1)}是什么？请简述其定义。"
        return f"请结合相关知识，对「{_extract_knowledge_point(sentence)}」进行说明。"

    # Multiple choice stem
    if multi:
        if '包括' in sentence:
            m = re.search(r'([^，,。]+)包括([^，,。]+)', sentence)
            if m:
                return f"以下哪些属于{m.group(1)}的范畴？（多选）"
        return f"以下关于「{_extract_knowledge_point(sentence)}」的描述，正确的有？（多选）"

    # Single choice stem
    if '是' in sentence:
        m = re.search(r'([^，,。]+)是([^，,。]+)', sentence)
        if m:
            return f"关于{m.group(1)}，下列说法正确的是？"
    if '具有' in sentence:
        m = re.search(r'([^，,。]+)具有([^，,。]+)', sentence)
        if m:
            subj = m.group(1)
            return f"以下关于{subj}的描述，正确的是？"
    if '包括' in sentence:
        m = re.search(r'([^，,。]+)包括([^，,。]+)', sentence)
        if m:
            return f"以下哪项属于{m.group(1)}的范畴？"
    return f"以下关于「{_extract_knowledge_point(sentence)}」的描述，正确的是？"


def _extract_fact(sentence: str) -> str:
    """Pull out the core factual assertion from a sentence."""
    # "X是Y" → Y
    m = re.search(r'([^，,。]+)是([^，,。]+)', sentence)
    if m:
        return m.group(2).strip()
    # "X具有Y" → Y
    m = re.search(r'([^，,。]+)具有([^，,。]+)', sentence)
    if m:
        return m.group(2).strip()
    # "X包括Y" → Y
    m = re.search(r'([^，,。]+)包括([^，,。]+)', sentence)
    if m:
        return m.group(2).strip()
    # "X用于Y" → Y
    m = re.search(r'([^，,。]+)用于([^，,。]+)', sentence)
    if m:
        return m.group(2).strip()
    # Fallback: last 60% of the sentence
    return sentence[len(sentence) // 3:].strip()


def _extract_multiple_facts(sentence: str) -> list[str]:
    """Extract multiple facts from a sentence for multiple-choice."""
    facts = []
    # Split on enumeration markers
    parts = re.split(r'[、，,和与及]+', sentence)
    for p in parts:
        p = p.strip()
        if len(p) >= 4:
            facts.append(p)
    return facts if facts else [sentence]


def _insert_blank(sentence: str) -> str:
    """Replace the most specific term in a sentence with ____."""
    # Try to find a specific term (year, number, proper noun)
    m = re.search(r'(19|20)\d{2}', sentence)
    if m:
        return sentence.replace(m.group(), '____', 1)
    m = re.search(r'\d+[倍次个%％]', sentence)
    if m:
        return sentence.replace(m.group(), '____', 1)
    m = re.search(r'([^，,。]{2,6})(是|具有|包括|用于|负责)', sentence)
    if m:
        # Replace the second part
        rest = sentence[sentence.index(m.group(2)):]
        return sentence.replace(rest, '____' + rest[len(m.group(2)):], 1)
    # Default: replace the second half
    mid = len(sentence) // 2
    return sentence[:mid] + '____' + sentence[mid + 4:]


def _extract_blank_answer(sentence: str) -> str:
    """Extract the answer that was blanked out."""
    # Year
    m = re.search(r'(19|20)\d{2}', sentence)
    if m:
        return m.group()
    # Number with unit
    m = re.search(r'(\d+)\s*([倍次个%％])', sentence)
    if m:
        return m.group(1) + m.group(2)
    # "X是Y" → Y
    m = re.search(r'([^，,。]+)是([^，,。]+)', sentence)
    if m:
        return m.group(2).strip()
    return sentence[len(sentence) // 2: len(sentence) // 2 + 6].strip()


def _extract_knowledge_point(sentence: str) -> str:
    """Infer a short knowledge-point name (3-6 chars) from a sentence."""
    # Known keyword → mapped short name
    keyword_map = {
        'CPU': 'CPU', '中央处理器': '中央处理器', '处理器': '处理器',
        '进程': '进程管理', '线程': '线程', '程序': '程序',
        'TCP': 'TCP协议', 'UDP': 'UDP协议', 'HTTP': 'HTTP协议',
        '算法': '算法', '复杂度': '复杂度', '排序': '排序算法',
        '数据库': '数据库', '事务': '事务', 'ACID': 'ACID特性',
        '操作系统': '操作系统', '同步': '同步', '互斥': '互斥',
        '网络': '计算机网络', '分层': '网络分层',
    }
    for kw, name in keyword_map.items():
        if kw in sentence:
            return name
    # Fallback: extract subject of "X是Y"
    m = re.search(r'([^，,。]+)是', sentence)
    if m:
        return m.group(1).strip()[:6]
    return sentence[:6].strip()


def _get_distractor_hint(distractors: list[str], answer_key: str, keys: list[str]) -> str:
    """Generate a brief hint explaining why the distractors are wrong."""
    return "其余选项与题干描述不符，为常见错误理解。"
