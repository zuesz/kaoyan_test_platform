"""考研测试平台 - 题目解析器。

将爬取的原始内容解析为结构化题目数据。
"""
import re
import json
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from enum import Enum

from app.models.question import QuestionType, Difficulty


class AnswerType(Enum):
    """答案类型。"""
    CHOICE = "choice"  # 选择题
    TEXT = "text"  # 文本
    MULTI_CHOICE = "multi_choice"  # 多选题
    TRUE_FALSE = "true_false"  # 判断题
    FILL_BLANK = "fill_blank"  # 填空题
    CALCULATION = "calculation"  # 计算题
    SHORT_ANSWER = "short_answer"  # 简答题


@dataclass
class ParsedQuestion:
    """解析后的题目。"""
    type: QuestionType
    stem: str
    options: List[Dict[str, str]]  # [{"key": "A", "text": "..."}]
    correct_answer: str
    analysis: Optional[str]
    difficulty: Difficulty
    score: float
    knowledge_points: List[str]
    source: str
    year: int


class QuestionParser:
    """题目解析器。"""
    # 选择题正则
    CHOICE_PATTERN = re.compile(r'([A-D])[.、]\s*([^\n]+?)(?=(?:[A-D][.、])|\Z)', re.MULTILINE)

    # 填空题标记
    FILL_BLANK_MARKERS = ['____', '______', '________', '（___）', '（_____）']

    # 难度关键词
    DIFFICULTY_KEYWORDS = {
        Difficulty.EASY: ['基础', '简单', '容易', '通识', '必考'],
        Difficulty.MEDIUM: ['中等', '常规', '典型', '一般'],
        Difficulty.HARD: ['困难', '难题', '综合', '创新', '拓展'],
    }

    def __init__(self):
        self.raw_content = ""
        self.parsed_questions: List[ParsedQuestion] = []

    def parse(self, content: str, metadata: Dict) -> List[ParsedQuestion]:
        """解析内容为题目列表。

        Args:
            content: 原始内容
            metadata: 元数（来源、年份、科目等）

        Returns:
            解析后的题目列表
        """
        self.raw_content = content
        self.parsed_questions = []

        # 根据科目类型选择解析方法
        subject = metadata.get("subject", "")

        if "choice" in subject.lower() or self._is_choice_content(content):
            self._parse_choice_questions(content, metadata)
        elif "fill" in subject.lower() or self._is_fill_blank_content(content):
            self._parse_fill_blank_questions(content, metadata)
        elif "calculation" in subject.lower() or "计算" in content:
            self._parse_calculation_questions(content, metadata)
        else:
            # 默认按混合策略尝试
            self._parse_mixed_questions(content, metadata)

        return self.parsed_questions

    def _is_choice_content(self, content: str) -> bool:
        """判断是否为选择题内容。"""
        choice_markers = ['A.', 'B.', 'C.', 'D.', 'A、', 'B、', 'C、', 'D、']
        return any(marker in content for marker in choice_markers)

    def _is_fill_blank_content(self, content: str) -> bool:
        """判断是否为填空题内容。"""
        return any(marker in content for marker in self.FILL_BLANK_MARKERS)

    def _parse_choice_questions(self, content: str, metadata: Dict):
        """解析选择题。"""
        # 切分题目块
        question_blocks = self._split_questions(content)

        for block in question_blocks:
            if not block.strip():
                continue

            # 提取题干
            stem, options = self._extract_stem_and_options(block)
            if not stem:
                continue

            # 提取答案
            answer = self._extract_answer(block)

            # 提取解析
            analysis = self._extract_analysis(block)

            # 估算难度
            difficulty = self._estimate_difficulty(stem + " " + analysis)

            question = ParsedQuestion(
                type=QuestionType.SINGLE_CHOICE,
                stem=stem,
                options=options,
                correct_answer=answer,
                analysis=analysis,
                difficulty=difficulty,
                score=metadata.get("score", 5.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", ""),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)

    def _parse_fill_blank_questions(self, content: str, metadata: Dict):
        """解析填空题。"""
        # 将变体标记替换为标准标记
        for marker in self.FILL_BLANK_MARKERS:
            content = content.replace(marker, "______")

        question_blocks = self._split_questions(content)

        for block in question_blocks:
            if "______" not in block:
                continue

            stem = block.strip()
            answer = self._extract_answer(block)
            analysis = self._extract_analysis(block)

            question = ParsedQuestion(
                type=QuestionType.BLANK,
                stem=stem,
                options=[],
                correct_answer=answer,
                analysis=analysis,
                difficulty=self._estimate_difficulty(stem),
                score=metadata.get("score", 5.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", ""),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)

    def _parse_calculation_questions(self, content: str, metadata: Dict):
        """解析计算题。"""
        question_blocks = self._split_questions(content)

        for block in question_blocks:
            if len(block) < 20:  # 跳过太短的块
                continue

            question = ParsedQuestion(
                type=QuestionType.SHORT_ANSWER,
                stem=block.strip(),
                options=[],
                correct_answer="",
                analysis="",
                difficulty=self._estimate_difficulty(block),
                score=metadata.get("score", 10.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", ""),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)

    def _parse_mixed_questions(self, content: str, metadata: Dict):
        """混合解析（无法判定类型时）。"""
        # 尝试多种解析方法
        if self._is_choice_content(content):
            self._parse_choice_questions(content, metadata)
        elif self._is_fill_blank_content(content):
            self._parse_fill_blank_questions(content, metadata)
        else:
            # 作为计算题处理
            self._parse_calculation_questions(content, metadata)

    def _split_questions(self, content: str) -> List[str]:
        """切分题目块。"""
        # 按数字编号切分
        blocks = re.split(r'\n\d+[.、]\s*', content)
        return [b.strip() for b in blocks if b.strip()]

    def _extract_stem_and_options(self, block: str) -> Tuple[str, List[Dict[str, str]]]:
        """提取题干和选项。"""
        # 查找选项位置
        options_match = re.search(r'[A-D][.、]\s', block)

        if options_match:
            stem = block[:options_match.start()].strip()
            options_text = block[options_match.start():]
        else:
            stem = block
            options_text = ""

        options = []
        # Parse options line-by-line (avoids non-greedy backtracking issue)
        line_re = re.compile(r'^([A-D])[.、]\s*(.+)$', re.MULTILINE)
        for match in line_re.finditer(options_text):
            options.append({
                "key": match.group(1),
                "text": match.group(2).strip()
            })

        return stem, options

    def _extract_answer(self, block: str) -> str:
        """提取答案。"""
        # 尝试多种答案格式
        patterns = [
            r'答案[：:]\s*([A-D])',
            r'参考答案[：:]\s*([A-D])',
            r'答[：:]\s*([A-D])',
            r'【答案】\s*([A-D])',
            r'Answer[：:]\s*([A-D])',
        ]

        for pattern in patterns:
            match = re.search(pattern, block)
            if match:
                return match.group(1)

        return ""

    def _extract_analysis(self, block: str) -> str:
        """提取解析。"""
        patterns = [
            r'【解析】\s*(.+?)(?=【|$)',
            r'解析[：:]\s*(.+?)(?=【|$)',
            r'分析[：:]\s*(.+?)(?=【|$)',
            r'Explanation[：:]\s*(.+?)(?=【|$)',
        ]

        for pattern in patterns:
            match = re.search(pattern, block, re.DOTALL)
            if match:
                return match.group(1).strip()

        return ""

    def _estimate_difficulty(self, text: str) -> Difficulty:
        """估算难度。"""
        for difficulty, keywords in self.DIFFICULTY_KEYWORDS.items():
            for keyword in keywords:
                if keyword in text:
                    return difficulty

        return Difficulty.MEDIUM  # 默认中等难度

    def validate(self, question: ParsedQuestion) -> Tuple[bool, str]:
        """验证题目是否有效。

        Returns:
            (是否有效, 错误信息)
        """
        if not question.stem:
            return False, "题干不能为空"
        if question.type == QuestionType.SINGLE_CHOICE:
            if not question.options:
                return False, "选择题必须有选项"
            if len(question.options) < 2:
                return False, "选择题至少需要两个选项"
            if not question.correct_answer:
                return False, "选择题必须有正确答案"
        if question.score <= 0:
            return False, "分值必须为正数"
        return True, ""
