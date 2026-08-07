"""考研测试平台 - OCR 服务。

提供图片文字识别功能（支持多种后端）。
"""
import base64
import io
import httpx
import logging
from typing import Dict, List, Optional
from dataclasses import dataclass
from PIL import Image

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
        self.mode = "tesseract"  # 默认使用 tesseract.js（前端）
        self.paddle_url = "http://localhost:8001/predict"  # PaddleOCR 地址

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
        """Tesseract 模式（用于 MVP，前端实现）。

        返回识别提示，实际识别由前端 tesseract.js 完成。
        """
        # 检查是否是 base64 数据
        if image_data.startswith("data:image"):
            # 提取 base64 部分
            image_data = image_data.split(",")[1]

        try:
            # 尝试解码验证格式
            decoded = base64.b64decode(image_data)
            image = Image.open(io.BytesIO(decoded))

            return OcrResult(
                text="[Tesseract 前端识别模式]",
                confidence=0.95,
                bounding_box={"width": image.width, "height": image.height},
                parsed_questions=[],
            )
        except Exception as e:
            logger.error(f"Tesseract 预处理失败: {e}")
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
        top_k: int = 5
    ) -> List[Dict]:
        """在题库中查找相似题目。

        Args:
            stem: 题干
            options: 选项列表
            top_k: 返回前 k 个结果

        Returns:
            相似题目列表
        """
        # TODO: 使用 pgvector 语义搜索
        # 实际实现需要调用数据库服务

        # 模拟返回结果
        return [
            {
                "question_id": f"q_{i}",
                "stem": f"相似题目 {i}",
                "similarity": 0.9 - i * 0.05,
                "source": "题库",
            }
            for i in range(top_k)
        ]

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
