"""考研测试平台 - OCR 服务。

提供图片文字识别功能（支持多种后端）。
运行环境：Windows 11
"""
import base64
import io
import httpx
import logging
from typing import Dict, List, Optional
from dataclasses import dataclass
from PIL import Image

# ===== Tesseract OCR 引擎导入（try/except 包裹，未安装则降级）=====
# pytesseract 是 Tesseract OCR 的 Python 封装
# Windows 11 下需单独安装 Tesseract-OCR 可执行程序：
#   下载地址：https://github.com/UB-Mannheim/tesseract/wiki
#   并安装中文语言包 chi_sim
try:
    import pytesseract  # Tesseract OCR Python 封装库
    _HAS_PYTESSERACT = True  # 标记 pytesseract 是否可用
except ImportError:
    _HAS_PYTESSERACT = False  # 未安装，后续降级处理
    pytesseract = None

# ===== 文本相似度计算（Python 标准库，无需额外安装）=====
from difflib import SequenceMatcher  # 用于计算两段文本的相似度比值

# ===== 数据库相关导入 =====
from sqlalchemy import select  # SQLAlchemy 查询构造器
from sqlalchemy.ext.asyncio import AsyncSession  # 异步数据库会话类型

logger = logging.getLogger(__name__)


@dataclass
class OcrResult:
    """OCR 识别结果。"""
    text: str
    confidence: float
    bounding_box: Dict  # 边界框
    parsed_questions: List[Dict]  # 解析出的题目


class OcrService:
    """OCR 服务（支持多种后端）。"""
    def __init__(self):
        from app.core.config import settings
        # 默认使用 tesseract 模式（后端本地 pytesseract / Tesseract-OCR）
        self.mode = getattr(settings, "OCR_MODE", "tesseract")
        # PaddleOCR 地址（生产环境后端）
        self.paddle_url = getattr(settings, "PADDLE_OCR_URL", "http://localhost:8001/predict")

    async def recognize(self, image_data: str, language: str = "chi_sim+eng") -> OcrResult:
        """识别图片中的文字。

        Args:
            image_data: base64 编码的图片数据或 URL
            language: 识别语言
        """
        if self.mode == "tesseract":
            return await self._recognize_tesseract(image_data)
        elif self.mode == "paddle":
            return await self._recognize_paddle(image_data, language)
        else:
            raise ValueError(f"未知的 OCR 模式: {self.mode}")

    async def _recognize_tesseract(self, image_data: str) -> OcrResult:
        """Tesseract 模式 - 使用 pytesseract 真正识别图片中的文字。

        Windows 11 环境下使用说明：
        1. 安装 Tesseract-OCR 可执行程序（UB-Mannheim 版本）
        2. 安装时勾选中文语言包 chi_sim 和英文 eng
        3. pip install pytesseract Pillow
        4. 若 Tesseract 未加入 PATH，需手动设置：
           pytesseract.pytesseract.tesseract_cmd = r'C:\\Program Files\\Tesseract-OCR\\tesseract.exe'

        异常处理策略：
        - pytesseract 未安装：返回空文本 + 低置信度，不崩溃
        - Tesseract 可执行文件未找到：返回空文本 + 低置信度，不崩溃
        - 其他 OCR 异常（如语言包缺失）：返回空文本 + 低置信度，不崩溃
        """
        # 检查是否是 data URI 格式（data:image/xxx;base64,...）
        if image_data.startswith("data:image"):
            # 提取 base64 部分（逗号后的内容）
            image_data = image_data.split(",")[1]

        try:
            # ===== 第一步：解码 base64 并用 PIL 打开图片 =====
            decoded = base64.b64decode(image_data)
            image = Image.open(io.BytesIO(decoded))

            # ===== 第二步：检查 pytesseract 是否可用 =====
            if not _HAS_PYTESSERACT:
                # pytesseract 未安装，降级返回空文本 + 低置信度
                logger.warning("pytesseract 未安装，无法执行 OCR 识别。请运行: pip install pytesseract")
                return OcrResult(
                    text="",  # 空文本
                    confidence=0.1,  # 低置信度表示识别失败
                    bounding_box={"width": image.width, "height": image.height},
                    parsed_questions=[],
                )

            try:
                # ===== 第三步：调用 pytesseract 进行真正的 OCR 识别 =====
                # lang='chi_sim+eng' 表示同时识别简体中文和英文
                # 返回识别到的全部文本字符串
                text = pytesseract.image_to_string(image, lang='chi_sim+eng')

                # 去除首尾空白字符
                text = text.strip()

                # 根据是否识别到文本来估算置信度
                # 有文本则给中等置信度（0.85），无文本则给低置信度（0.2）
                confidence = 0.85 if text else 0.2

                return OcrResult(
                    text=text,
                    confidence=confidence,
                    bounding_box={"width": image.width, "height": image.height},
                    parsed_questions=self._parse_questions_from_text(text) if text else [],
                )
            except pytesseract.TesseractNotFoundError:
                # Tesseract 可执行文件未找到（Windows 下常见：未安装或未配置 PATH）
                logger.error(
                    "Tesseract 可执行文件未找到。请安装 Tesseract-OCR 并确保其在 PATH 中，"
                    "或手动设置 pytesseract.pytesseract.tesseract_cmd 路径"
                )
                return OcrResult(
                    text="",
                    confidence=0.1,
                    bounding_box={"width": image.width, "height": image.height},
                    parsed_questions=[],
                )
            except Exception as e:
                # 其他 OCR 识别异常（如语言包未安装、图片格式不支持等）
                logger.error(f"Tesseract OCR 识别失败: {e}")
                return OcrResult(
                    text="",
                    confidence=0.1,
                    bounding_box={"width": image.width, "height": image.height},
                    parsed_questions=[],
                )
        except Exception as e:
            # base64 解码或图片打开失败（图片格式错误等）
            logger.error(f"Tesseract 预处理失败（base64 解码或图片打开失败）: {e}")
            raise

    async def _recognize_paddle(self, image_data: str, language: str) -> OcrResult:
        """PaddleOCR 模式（生产环境）。

        调用本地 PaddleOCR 服务。
        """
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    self.paddle_url,
                    json={
                        "images": [image_data],
                        "lang": language,
                    }
                )

                if response.status_code != 200:
                    raise Exception(f"PaddleOCR 服务错误: {response.status_code}")

                result = response.json()
                return self._parse_paddle_result(result)
        except httpx.ConnectError:
            logger.warning("PaddleOCR 服务未启动，切换到 Tesseract 模式")
            self.mode = "tesseract"
            return await self._recognize_tesseract(image_data)

    def _parse_paddle_result(self, result: Dict) -> OcrResult:
        """解析 PaddleOCR 返回结果。"""
        boxes = result.get("result", [])

        if not boxes:
            return OcrResult(
                text="",
                confidence=0.0,
                bounding_box={},
                parsed_questions=[],
            )

        # 合并所有文本
        all_text = "\n".join([box.get("text", "") for box in boxes])

        # 计算平均置信度
        confidences = [box.get("confidence", 0) for box in boxes]
        avg_confidence = sum(confidences) / len(confidences) if confidences else 0

        return OcrResult(
            text=all_text,
            confidence=avg_confidence,
            bounding_box={"count": len(boxes)},
            parsed_questions=self._parse_questions_from_text(all_text),
        )

    def _parse_questions_from_text(self, text: str) -> List[Dict]:
        """从识别文本中解析题目。"""
        import re

        questions = []

        # 按序号分割
        pattern = r'(\d+)[.、](.+?)(?=\d+[.、]|$)'
        matches = re.finditer(pattern, text, re.DOTALL)

        for match in matches:
            question_num = match.group(1)
            content = match.group(2).strip()

            questions.append({
                "number": int(question_num),
                "raw_text": content,
                "type": self._guess_question_type(content),
            })

        return questions

    def _guess_question_type(self, text: str) -> str:
        """猜测题目类型。"""
        if "A." in text or "B." in text:
            if "（多选）" in text or "多选" in text:
                return "multi_choice"
            return "choice"
        if "______" in text or "____" in text:
            return "fill_blank"
        if "正确" in text and "错误" in text:
            return "true_false"
        if len(text) > 200:
            return "calculation"
        return "unknown"


class QuestionMatchService:
    """题目匹配服务 - 根据 OCR 结果匹配已有题库。"""
    def __init__(self):
        self.match_threshold = 0.75  # 匹配阈值

    async def find_similar(
        self,
        stem: str,
        options: List[str] = None,
        top_k: int = 5,
        db: AsyncSession = None,
    ) -> List[Dict]:
        """在题库中查找相似题目。

        实现逻辑：
        1. 从 questions 表中查询 is_active=True 的题目
        2. 对每道题的 content 与输入 stem 计算文本相似度（difflib.SequenceMatcher）
        3. 按相似度降序排序，返回 top_k 个结果
        4. 过滤掉相似度低于 0.15 的结果

        Args:
            stem: 题干文本（通常来自 OCR 识别结果）
            options: 选项列表（当前未使用，预留接口）
            top_k: 返回前 k 个最相似的结果
            db: 异步数据库会话（AsyncSession），由调用方传入

        Returns:
            相似题目列表，每个结果包含以下字段：
            - question_id: 题目 ID
            - stem: 题目内容（content）
            - similarity: 相似度（0~1，保留 4 位小数）
            - source: 题目来源
            - type: 题目类型
            - answer: 题目答案
        """
        # ===== 校验：未传入数据库会话则返回空列表 =====
        if db is None:
            logger.warning("find_similar 未传入 db 参数，无法查询数据库")
            return []

        # ===== 校验：输入题干为空则直接返回空列表 =====
        if not stem or not stem.strip():
            return []

        # ===== 延迟导入 Question 模型，避免循环导入问题 =====
        from app.models.question import Question

        # ===== 第一步：查询数据库中所有激活状态的题目 =====
        # 查询 is_active=True 的题目，获取 id、content、source、type、answer 等字段
        result = await db.execute(
            select(Question).where(Question.is_active == True)  # noqa: E712
        )
        questions = result.scalars().all()

        # ===== 第二步：对每道题计算与输入题干的文本相似度 =====
        # 用于存储带相似度分数的题目列表
        scored_questions = []

        # 创建 SequenceMatcher 实例（isjunk=None 表示不忽略任何字符）
        matcher = SequenceMatcher(None)

        # 对输入题干进行预处理：去除首尾空白 + 转小写，提高匹配鲁棒性
        normalized_stem = stem.strip().lower()

        for question in questions:
            # 获取题目内容，处理可能的 None 值
            content = question.content or ""
            # 预处理题目内容：去除首尾空白 + 转小写
            normalized_content = content.strip().lower()

            # 使用 SequenceMatcher 计算两段文本的相似度比值（取值范围 0~1）
            matcher.set_seqs(normalized_stem, normalized_content)
            similarity = matcher.ratio()

            # ===== 过滤：相似度低于 0.15 的结果不返回 =====
            if similarity >= 0.15:
                scored_questions.append({
                    "question_id": question.id,  # 题目 ID
                    "stem": content,  # 题目原始内容
                    "similarity": round(similarity, 4),  # 相似度，保留 4 位小数
                    "source": question.source or "未知来源",  # 题目来源
                    "type": question.type,  # 题目类型（single_choice 等）
                    "answer": question.answer,  # 题目答案
                })

        # ===== 第三步：按相似度降序排序 =====
        scored_questions.sort(key=lambda x: x["similarity"], reverse=True)

        # ===== 第四步：返回 top_k 个结果 =====
        return scored_questions[:top_k]

    def calculate_similarity(self, text1: str, text2: str) -> float:
        """计算两个文本的相似度（简单实现）。"""
        # TODO: 使用更高的文本相似度算法（如 TF-IDF, Jaccard, 编辑距离等）
        text1_set = set(text1.lower())
        text2_set = set(text2.lower())

        if not text1_set or not text2_set:
            return 0.0

        intersection = len(text1_set & text2_set)
        union = len(text1_set | text2_set)

        return intersection / union if union > 0 else 0.0
