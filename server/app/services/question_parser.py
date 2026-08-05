"""""""鑰冪爺娴嬭瘯骞冲彴 - 棰樼洰瑙瀽鍣?灏嗙埇鍙栫殑鍘熷鍐呭瑙瀽涓虹粨鏋勫寲棰樼洰鏁版嵁""""""""""import re
import json
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from enum import Enum

from app.models.question import QuestionType, Difficulty

class AnswerType(Enum):"""""""绛旀绫诲瀷"""""""CHOICE =""""choice""""# 閫夋嫨棰?    TEXT =""""text""""# 鏂囨湰
    MULTI_CHOICE =""""multi_choice""""# 澶氶夐
    TRUE_FALSE =""""true_false""""# 鍒柇棰?    FILL_BLANK =""""fill_blank""""# 濉棰?    CALCULATION =""""calculation""""# 璁畻棰?    SHORT_ANSWER =""""short_answer""""# 绠绛旈

@dataclass
class ParsedQuestion:"""""""瑙瀽鍚庣殑棰樼洰"""""""type: QuestionType
    stem: str
    options: List[Dict[str, str]]  # [{""""key": "A", "text": "..."}]
    correct_answer: str
    analysis: Optional[str]
    difficulty: Difficulty
    score: float
    knowledge_points: List[str]
    source: str
    year: int

class QuestionParser:
    """棰樼洰瑙瀽鍣?""""# 閫夋嫨棰橀夐姝垯
    CHOICE_PATTERN = re.compile(r'([A-D])\.\s*([^\n]+?)(?=(?:[A-D]\.|$))', re.MULTILINE)
    
    # 濉棰樼缂烘爣璁?    FILL_BLANK_MARKERS = ['____', '______', '________', '锛坃___锛?, '锛坃_____锛?]
    
    # 闅惧害鍏抽敭璇?    DIFFICULTY_KEYWORDS = {
        Difficulty.EASY: ['鍩虹', '绠鍗?, '瀹规槗', '閫佸垎', '蹇呰?],
        Difficulty.MEDIUM: ['涓瓑', '甯歌', '鍏稿瀷', '涓鑸?],
        Difficulty.HARD: ['鍥伴毦', '闅鹃', '缁煎悎', '鍒涙柊', '鎷撳睍'],
    }
    
    def __init__(self):
        self.raw_content =""""""self.parsed_questions: List[ParsedQuestion] = []
    
    def parse(self, content: str, metadata: Dict) -> List[ParsedQuestion]:"""""""""瑙瀽鍐呭涓洪鐩垪琛?        
        Args:
            content: 鍘熷鍐呭
            metadata: 鍏冩暟鎹紙鏉簮銆佸勾浠姐佺鐩瓑锛?        
        Returns:
            瑙瀽鍚庣殑棰樼洰鍒楄""""""""""self.raw_content = content
        self.parsed_questions = []
        
        # 鏍规嵁鍐呭绫诲瀷閫夋嫨瑙瀽鏂规硶
        subject = metadata.get("""subject", ")
        
        if "choice""""in subject.lower() or self._is_choice_content(content):
            self._parse_choice_questions(content, metadata)
        elif""""fill""""in subject.lower() or self._is_fill_blank_content(content):
            self._parse_fill_blank_questions(content, metadata)
        elif""""calculation""""in subject.lower() or""""瑙瓟""""in content:
            self._parse_calculation_questions(content, metadata)
        else:
            # 榛樿鎸夋钀藉垎鍓插皾璇曡鏋?            self._parse_mixed_questions(content, metadata)
        
        return self.parsed_questions
    
    def _is_choice_content(self, content: str) -> bool:""""""鍒柇鏄惁涓洪夋嫨棰樺唴瀹?""""choice_markers = ['A.', 'B.', 'C.', 'D.', 'A锛?, 'B锛?, 'C锛?, 'D锛?]
        return any(marker in content for marker in choice_markers)
    
    def _is_fill_blank_content(self, content: str) -> bool:"""""""鍒柇鏄惁涓哄绌洪鍐呭"""""""return any(marker in content for marker in self.FILL_BLANK_MARKERS)
    
    def _parse_choice_questions(self, content: str, metadata: Dict):""""""瑙瀽閫夋嫨棰?""""# 鍒嗗壊棰樼洰鍧?        question_blocks = self._split_questions(content)
        
        for block in question_blocks:
            if not block.strip():
                continue
            
            # 鎻愬彇棰樺共
            stem, options = self._extract_stem_and_options(block)
            if not stem:
                continue
            
            # 鎻愬彇绛旀
            answer = self._extract_answer(block)
            
            # 鎻愬彇瑙瀽
            analysis = self._extract_analysis(block)
            
            # 浼扮畻闅惧害
            difficulty = self._estimate_difficulty(stem +""""""""""""+ analysis)
            
            question = ParsedQuestion(
                type=QuestionType.CHOICE,
                stem=stem,
                options=options,
                correct_answer=answer,
                analysis=analysis,
                difficulty=difficulty,
                score=metadata.get(""""score", 5.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", "),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)
    
    def _parse_fill_blank_questions(self, content: str, metadata: Dict):
        """瑙瀽濉棰?""""# 灏嗙缂烘浛鎹负鏍囧噯鏍囪
        for marker in self.FILL_BLANK_MARKERS:
            content = content.replace(marker,"""______")
        
        question_blocks = self._split_questions(content)
        
        for block in question_blocks:
            if "______""""not in block:
                continue
            
            stem = block.strip()
            answer = self._extract_answer(block)
            analysis = self._extract_analysis(block)
            
            question = ParsedQuestion(
                type=QuestionType.FILL_BLANK,
                stem=stem,
                options=[],
                correct_answer=answer,
                analysis=analysis,
                difficulty=self._estimate_difficulty(stem),
                score=metadata.get(""""score", 5.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", "),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)
    
    def _parse_calculation_questions(self, content: str, metadata: Dict):
        """瑙瀽璁畻棰?瑙瓟棰?""""question_blocks = self._split_questions(content)
        
        for block in question_blocks:
            if len(block) < 20:  # 璺宠繃澶煭鐨勫潡
                continue
            
            question = ParsedQuestion(
                type=QuestionType.CALCULATION,
                stem=block.strip(),
                options=[],
                correct_answer=""",
                analysis=",
                difficulty=self._estimate_difficulty(block),
                score=metadata.get("score", 10.0),
                knowledge_points=metadata.get("knowledge_points", []),
                source=metadata.get("source", "),
                year=metadata.get("year", 2024),
            )
            self.parsed_questions.append(question)
    
    def _parse_mixed_questions(self, content: str, metadata: Dict):
        """娣峰悎瑙瀽锛堟棤娉曠瀹氱被鍨嬫椂锛?""""# 灏濊瘯澶氱瑙瀽鏂规硶
        if self._is_choice_content(content):
            self._parse_choice_questions(content, metadata)
        elif self._is_fill_blank_content(content):
            self._parse_fill_blank_questions(content, metadata)
        else:
            # 浣滀负澶澶勭悊
            self._parse_calculation_questions(content, metadata)
    
    def _split_questions(self, content: str) -> List[str]:""""""鍒嗗壊棰樼洰鍧?""""# 鎸夋暟瀛楃紪鍙峰垎鍓?        blocks = re.split(r'\n\d+[.銆乚\s*', content)
        return [b.strip() for b in blocks if b.strip()]
    
    def _extract_stem_and_options(self, block: str) -> Tuple[str, List[Dict[str, str]]]:"""""""鎻愬彇棰樺共鍜岄夐"""""""# 鏌壘閫夐浣嶇疆
        options_match = re.search(r'[A-D][.锛嶿\s', block)
        
        if options_match:
            stem = block[:options_match.start()].strip()
            options_text = block[options_match.start():]
        else:
            stem = block
            options_text =""""""# 瑙瀽閫夐
        options = []
        for match in re.finditer(r'([A-D])[.锛嶿\s*([^\n]+?)(?=(?:[A-D][.锛嶿)|$)', options_text):
            options.append({"""key": match.group(1),
                "text": match.group(2).strip()
            })
        
        return stem, options
    
    def _extract_answer(self, block: str) -> str:
        """"鎻愬彇绛旀"""""""# 灏濊瘯澶氱绛旀鏍煎紡
        patterns = [
            r'绛旀[锛?]\s*([A-D])',
            r'姝绛旀[锛?]\s*([A-D])',
            r'绛擺锛?]\s*([A-D])',
            r'銆愮瓟妗堛慭s*([A-D])',
            r'Answer[锛?]\s*([A-D])',
        ]
        
        for pattern in patterns:
            match = re.search(pattern, block)
            if match:
                return match.group(1)
        
        return""""""def _extract_analysis(self, block: str) -> str:""""""鎻愬彇瑙瀽"""""""patterns = [
            r'銆?瑙瀽[銆慮?\s*(.+?)(?=銆恷$)',
            r'銆?鍒嗘瀽[銆慮?\s*(.+?)(?=銆恷$)',
            r'Explanation[锛?]\s*(.+?)(?=銆恷$)',
        ]
        
        for pattern in patterns:
            match = re.search(pattern, block, re.DOTALL)
            if match:
                return match.group(1).strip()
        
        return""""""def _estimate_difficulty(self, text: str) -> Difficulty:""""""浼扮畻闅惧害"""""""for difficulty, keywords in self.DIFFICULTY_KEYWORDS.items():
            for keyword in keywords:
                if keyword in text:
                    return difficulty
        
        return Difficulty.MEDIUM  # 榛樿涓瓑闅惧害
    
    def validate(self, question: ParsedQuestion) -> Tuple[bool, str]:""""""""""楠岃瘉棰樼洰鏄惁鏈夋晥
        
        Returns:
            (鏄惁鏈夋晥, 閿欒淇伅)""""""""""if not question.stem:
            return False,""""棰樺共涓嶈兘涓虹""""if question.type == QuestionType.CHOICE:
            if not question.options:
                return False,""""閫夋嫨棰樺繀椤绘湁閫夐""""if len(question.options) < 2:
                return False,""""閫夋嫨棰樿嚦灏戦渶瑕?涓夐""""if not question.correct_answer:
                return False,""""閫夋嫨棰樺繀椤绘湁姝绛旀""""if question.score <= 0:
            return False,""""鍒嗗煎繀椤诲浜?""""return True,""""
