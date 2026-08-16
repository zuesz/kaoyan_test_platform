# 考研测试平台 · 详细完善文档

> **文档版本**：v1.0  
> **生成日期**：2026-08-13  
> **基于代码**：commit HEAD（含 P0–P5 全部改动）  
> **环境**：Windows 11 / Python 3.13.12 / Node.js 22.22.2  

---

## 目录

1. [当前项目状态总览](#1-当前项目状态总览)
2. [待完善项清单与优先级](#2-待完善项清单与优先级)
3. [P2-1 seed-questions 幂等保护](#3-p2-1-seed-questions-幂等保护)
4. [P2-2 OCR 后端实现](#4-p2-2-ocr-后端实现)
5. [P2-3 上传安全增强](#5-p2-3-上传安全增强)
6. [P2-4 爬虫任务落地](#6-p2-4-爬虫任务落地)
7. [P2-5 多知识点建模](#7-p2-5-多知识点建模)
8. [P2-6 统一响应格式](#8-p2-6-统一响应格式)
9. [P2-7 速率限制中间件](#9-p2-7-速率限制中间件)
10. [P3 未来演进方向](#10-p3-未来演进方向)
11. [附录：改动文件索引](#11-附录改动文件索引)

---

## 1. 当前项目状态总览

### 1.1 已完成迭代（P0–P5）

| 阶段 | 内容 | 状态 |
|-----|------|------|
| P0-1 | 模拟卷全量入库（23 科目 / 1295 题） | ✅ 已完成 |
| P0-2 | 知识点自动标注体系（73 KP / 标注率 100%） | ✅ 已完成 |
| P1 | LaTeX 解答渲染 + 学生拍照作答 + LaTeX 文字解答 | ✅ 已完成 |
| P2 | 数学/英语细分 + 专业→数学/英语联动 | ✅ 已完成 |
| P3 | 学硕/专硕开关 + 联动完善 | ✅ 已完成 |
| P4 | admin 鉴权 bug 修复 + 学生解答接入薄弱点分析 | ✅ 已完成 |
| P5 | Admin 知识点复核后台 + 上传安全加固 | ✅ 已完成 |

### 1.2 当前技术栈

| 层 | 技术 | 版本 |
|---|------|------|
| 后端框架 | FastAPI | 0.109.0 |
| ORM | SQLAlchemy（Async） | 2.0.52（Python 3.13 兼容） |
| 开发数据库 | SQLite（aiosqlite） | — |
| 生产数据库 | PostgreSQL 16 + Redis 7 | Docker Compose |
| 任务队列 | Celery | 5.3.6（Broker/Backend 已配，Worker 未启用） |
| 前端框架 | React 18 + TypeScript 5.2 | Vite 5 |
| UI 组件 | MUI 5 + Tailwind CSS 3 | — |
| 状态管理 | Zustand 4（persist） | — |
| 图表 | Recharts 2 | — |
| 公式渲染 | react-markdown + KaTeX | — |

### 1.3 当前数据规模

| 维度 | 数值 |
|------|------|
| 活跃科目 | 23 个 |
| 题目总数 | 1295 题 |
| 知识点总数 | 73 个（标注率 100%） |
| 题型 | 7 种（单选/多选/判断/填空/简答/计算/案例分析） |
| 停用科目 | 3 个（political2/political3/politics，题量均为 0） |

### 1.4 代码规模

| 模块 | 文件数 | 关键路径 |
|------|--------|---------|
| 后端 API | 14 个路由文件 | `server/app/api/v1/` |
| 后端模型 | 7 个 Model 文件 | `server/app/models/` |
| 后端 Schema | 6 个 DTO 文件 | `server/app/schemas/` |
| 后端服务 | 3 个 Service 文件 | `server/app/services/` |
| 后端任务 | 1 个 Celery 文件 | `server/app/tasks/crawler_tasks.py` |
| 后端脚本 | 8+ 个运维脚本 | `server/scripts/` |
| 前端页面 | 14 个 Page 组件 | `client/src/pages/` |
| 前端服务 | 11 个 Service 文件 | `client/src/services/` |
| 前端组件 | 4+ 个通用组件 | `client/src/components/` |

---

## 2. 待完善项清单与优先级

| 编号 | 优先级 | 项目 | 现状描述 | 影响面 |
|------|--------|------|---------|--------|
| P2-1 | 🔴 高 | seed-questions 幂等保护 | `/admin/seed-questions` 无去重，重复执行灌入重复题 | 数据质量 |
| P2-2 | 🔴 高 | OCR 后端实现 | `ocr_service.py` 为桩代码，拍照搜题返回模拟数据 | 核心功能 |
| P2-3 | 🟡 中 | 上传安全增强 | `/uploads` 匿名可读；限流为内存态；图片未压缩 | 安全/性能 |
| P2-4 | 🟡 中 | 爬虫任务落地 | `crawler_tasks.py` TODO 标记，未实际入库 | 题库扩充 |
| P2-5 | 🟢 低 | 多知识点建模 | 单 `knowledge_point_id` 仅支持单考点 | 分析精度 |
| P2-6 | 🟢 低 | 统一响应格式 | 接口返回格式不统一（裸数组 / {data,total} / {ok}） | 前端体验 |
| P2-7 | 🟢 低 | 速率限制中间件 | 无全局限流，仅上传接口有内存限流 | 安全防护 |

---

## 3. P2-1 seed-questions 幂等保护

### 3.1 问题描述

**文件**：[admin.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/admin.py#L342-L431)

当前 `POST /admin/seed-questions` 端点每次调用都会无条件创建 5 道种子题，不检查数据库中是否已存在相同内容的题目。管理员误点或脚本重复调用会导致题库出现重复题目。

### 3.2 现状代码分析

```python
# admin.py:342-431 — 当前实现（无幂等）
@router.post("/seed-questions")
async def seed_questions(...):
    require_admin(current_user)
    # 直接取第一个科目，循环创建 5 道题，无任何去重检查
    for item in seed_data:
        q = Question(id=str(uuid.uuid4()), ...)
        db.add(q)
        created += 1
    await db.commit()
    return {"created": created, ...}
```

**问题点**：
1. 无 content 归一化比对——相同题干因空格/标点差异也会被判定为不同题
2. 无 source 去重——同来源的种子题应全局唯一
3. 返回 `created` 始终等于 `len(seed_data)`，无法区分"新增"与"跳过"

### 3.3 完善方案

#### 3.3.1 归一化函数

在 `admin.py` 中新增内容归一化工具函数：

```python
import re
import unicodedata

def _normalize_content(content: str) -> str:
    """归一化题干内容，用于幂等去重比对。

    处理步骤：
    1. Unicode NFKC 归一化（全角→半角、兼容性分解）
    2. 去除所有空白字符（空格/制表符/换行）
    3. 去除常见标点符号（中英文逗号、句号、冒号、分号等）
    4. 转小写

    示例：
      "CPU的中文含义是？" == "ＣＰＵ的中文含义是？"  → True
      "设函数 f(x) 在 x=0 处连续" == "设函数f(x)在x=0处连续" → True
    """
    if not content:
        return ""
    # NFKC 归一化：全角→半角
    text = unicodedata.normalize("NFKC", content)
    # 去除所有空白
    text = re.sub(r"\s+", "", text)
    # 去除常见标点
    text = re.sub(r"[，。、；：！？,.;:!?（）()\[\]【】「」""''\"'`]", "", text)
    # 转小写
    return text.lower()
```

#### 3.3.2 幂等去重逻辑

修改 `seed_questions` 端点：

```python
@router.post("/seed-questions")
async def seed_questions(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Seed 3-5 test questions for development (ADMIN only).

    幂等保护：按归一化 content + subject_id 去重，已存在的种子题自动跳过。
    重复调用不会产生重复数据。
    """
    require_admin(current_user)

    # 取第一个科目
    subj_result = await db.execute(select(Subject).limit(1))
    subject = subj_result.scalar_one_or_none()
    if not subject:
        return {"created": 0, "skipped": 0, "message": "No subject found"}

    seed_data = [...]  # 原有种子数据不变

    # ── 幂等检查：查询该科目下所有题目的归一化 content ──
    existing_result = await db.execute(
        select(Question.content).where(Question.subject_id == subject.id)
    )
    existing_norms = {_normalize_content(row[0]) for row in existing_result.all()}

    created = 0
    skipped = 0
    try:
        for item in seed_data:
            norm = _normalize_content(item["content"])
            if norm in existing_norms:
                skipped += 1
                continue

            q = Question(
                id=str(uuid.uuid4()),
                subject_id=subject.id,
                type=item["type"],
                difficulty=item["difficulty"],
                content=item["content"],
                options=item["options"],
                answer=item["answer"],
                analysis=item["analysis"],
                source=item["source"],
                year=item["year"],
            )
            db.add(q)
            existing_norms.add(norm)  # 防止本批次内重复
            created += 1

        await db.commit()
        return {
            "created": created,
            "skipped": skipped,
            "message": f"Created {created}, skipped {skipped} duplicates under '{subject.name}'"
        }
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Seed failed: {str(e)}")
```

### 3.4 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 首次调用 `POST /admin/seed-questions` | `created=5, skipped=0` |
| 第二次调用 | `created=0, skipped=5` |
| 删除其中 1 题后调用 | `created=1, skipped=4` |
| 修改 1 题的 content（仅空格差异）后调用 | 仍判定为重复，`skipped` 不变 |
| 数据库题目总数 | 不会因重复调用而增长 |

### 3.5 改动文件

| 文件 | 改动内容 |
|------|---------|
| `server/app/api/v1/admin.py` | 新增 `_normalize_content()` 函数；修改 `seed_questions` 端点加入幂等去重 |

---

## 4. P2-2 OCR 后端实现

### 4.1 问题描述

**文件**：[ocr_service.py](file:///d:/rep/kaoyan_test_platform/server/app/services/ocr_service.py)

当前 OCR 服务存在三个层面的问题：

1. **`_recognize_tesseract`**：仅返回占位文本 `"[Tesseract 前端识别模式]"`，未做真实识别
2. **`_recognize_paddle`**：调用 `http://localhost:8001/predict`，但该服务未部署
3. **`QuestionMatchService.find_similar`**：返回硬编码的模拟数据，未查询数据库

**文件**：[ocr.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/ocr.py)

`capture_search` 端点接收 `image_data: str`（base64），但参数未用 Pydantic 包装，且未对接真实题库搜索。

### 4.2 现状代码分析

```python
# ocr_service.py:45-68 — Tesseract 模式（桩）
async def _recognize_tesseract(self, image_data: str) -> OcrResult:
    # 只做 base64 解码验证，不执行实际 OCR
    return OcrResult(
        text="[Tesseract 前端识别模式]",  # ← 占位文本
        confidence=0.95,
        ...
    )

# ocr_service.py:163-191 — 题目匹配（桩）
async def find_similar(self, stem, options, top_k):
    # TODO: 使用 pgvector 语义搜索
    return [
        {"question_id": f"q_{i}", "stem": f"相似题目 {i}", ...}  # ← 模拟数据
        for i in range(top_k)
    ]

# ocr_service.py:193-204 — 相似度计算（字符级 Jaccard，精度极低）
def calculate_similarity(self, text1, text2) -> float:
    text1_set = set(text1.lower())  # ← 字符级集合，非词级
    text2_set = set(text2.lower())
    return intersection / union
```

### 4.3 完善方案

#### 4.3.1 方案选型

| 方案 | 精度 | 依赖 | 适用场景 |
|------|------|------|---------|
| **A. pytesseract（本地 Tesseract）** | 中 | 需安装 Tesseract-OCR + 中文语言包 | dev 环境，零外部服务 |
| **B. PaddleOCR HTTP 服务** | 高 | 需部署 PaddleServing | 生产环境 |
| **C. 云 OCR API（百度/腾讯）** | 高 | 需 API Key + 网络 | 快速接入，按量付费 |

**推荐**：方案 A（dev 零依赖）+ 方案 B（生产环境），通过 `.env` 的 `OCR_MODE` 切换。

#### 4.3.2 改造 OcrService

```python
"""考研测试平台 - OCR 服务。

提供图片文字识别功能，支持多种后端：
  - tesseract_local: 本地 Tesseract-OCR（pytesseract，dev 默认）
  - paddle: PaddleOCR HTTP 服务（生产环境）
  - cloud: 云 OCR API（百度/腾讯，按需配置）

模式通过 .env 的 OCR_MODE 配置，默认 tesseract_local。
"""
import os
import re
import base64
import io
import logging
from typing import Dict, List, Optional
from dataclasses import dataclass
from PIL import Image

from app.core.config import settings

logger = logging.getLogger(__name__)


@dataclass
class OcrResult:
    """OCR 识别结果。"""
    text: str                          # 识别出的全量文本
    confidence: float                  # 平均置信度 0-1
    bounding_box: Dict                 # 图像尺寸/文本框数量
    parsed_questions: List[Dict]       # 从文本中解析出的题目结构


class OcrService:
    """OCR 服务（支持多种后端，按配置切换）。"""

    def __init__(self):
        # 从配置读取 OCR 模式，默认 tesseract_local
        self.mode = getattr(settings, "OCR_MODE", "tesseract_local")
        self.paddle_url = getattr(settings, "PADDLE_OCR_URL", "http://localhost:8001/ocr")

    async def recognize(self, image_data: str, language: str = "chi_sim+eng") -> OcrResult:
        """识别图片中的文字。

        Args:
            image_data: base64 编码的图片数据（可含 data:image/... 前缀）
            language: 识别语言（tesseract 模式使用）

        Returns:
            OcrResult: 识别结果
        """
        # 统一提取 base64 纯数据
        if image_data.startswith("data:image"):
            image_data = image_data.split(",", 1)[1]

        if self.mode == "tesseract_local":
            return await self._recognize_tesseract_local(image_data, language)
        elif self.mode == "paddle":
            return await self._recognize_paddle(image_data, language)
        else:
            logger.warning(f"未知 OCR 模式: {self.mode}，回退到 tesseract_local")
            return await self._recognize_tesseract_local(image_data, language)

    async def _recognize_tesseract_local(self, image_data: str, language: str) -> OcrResult:
        """本地 Tesseract-OCR 识别（dev 默认模式）。

        依赖：
          - 系统安装 Tesseract-OCR（Windows: https://github.com/UB-Mannheim/tesseract/wiki）
          - 中文语言包 chi_sim
          - pip install pytesseract
        """
        try:
            import pytesseract
        except ImportError:
            logger.error("pytesseract 未安装，请执行: pip install pytesseract")
            return OcrResult(
                text="",
                confidence=0.0,
                bounding_box={},
                parsed_questions=[],
            )

        try:
            decoded = base64.b64decode(image_data)
            image = Image.open(io.BytesIO(decoded))

            # 执行 OCR 识别
            text = pytesseract.image_to_string(image, lang=language)

            # 获取详细数据（含置信度）
            data = pytesseract.image_to_data(
                image, lang=language,
                output_type=pytesseract.Output.DICT,
            )
            confidences = [
                int(c) for c in data.get("conf", [])
                if isinstance(c, (int, str)) and str(c).lstrip("-").isdigit() and int(c) > 0
            ]
            avg_conf = sum(confidences) / len(confidences) / 100.0 if confidences else 0.8

            return OcrResult(
                text=text.strip(),
                confidence=round(avg_conf, 3),
                bounding_box={"width": image.width, "height": image.height},
                parsed_questions=self._parse_questions_from_text(text),
            )
        except Exception as e:
            logger.error(f"Tesseract 识别失败: {e}")
            raise

    async def _recognize_paddle(self, image_data: str, language: str) -> OcrResult:
        """PaddleOCR HTTP 服务识别（生产环境）。

        依赖外部部署的 PaddleOCR 服务（如 PaddleServing）。
        服务不可用时自动降级到 tesseract_local。
        """
        try:
            import httpx
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    self.paddle_url,
                    json={"images": [image_data], "lang": language},
                )
                if response.status_code != 200:
                    raise Exception(f"PaddleOCR 返回 {response.status_code}")

                result = response.json()
                return self._parse_paddle_result(result)
        except (ImportError, Exception) as e:
            logger.warning(f"PaddleOCR 不可用 ({e})，降级到 tesseract_local")
            self.mode = "tesseract_local"
            return await self._recognize_tesseract_local(image_data, language)

    def _parse_paddle_result(self, result: Dict) -> OcrResult:
        """解析 PaddleOCR 返回的 JSON 结果。"""
        boxes = result.get("result", [])
        if not boxes:
            return OcrResult(text="", confidence=0.0, bounding_box={}, parsed_questions=[])

        # 合并所有文本行
        all_text = "\n".join([box.get("text", "") for box in boxes])
        confidences = [box.get("confidence", 0) for box in boxes]
        avg_conf = sum(confidences) / len(confidences) if confidences else 0

        return OcrResult(
            text=all_text,
            confidence=round(avg_conf, 3),
            bounding_box={"count": len(boxes)},
            parsed_questions=self._parse_questions_from_text(all_text),
        )

    def _parse_questions_from_text(self, text: str) -> List[Dict]:
        """从 OCR 识别文本中解析题目结构。

        支持格式：
          1. 题号 + 题干 + 选项 + 答案 + 解析
          2. 纯题干（无选项）
        """
        if not text or not text.strip():
            return []

        questions = []
        # 按题号切分：1. / 1、 / 1） 等
        pattern = r'(\d+)[.、)]\s*(.+?)(?=\d+[.、)]|$)'
        matches = re.finditer(pattern, text, re.DOTALL)

        for match in matches:
            question_num = int(match.group(1))
            content = match.group(2).strip()
            if len(content) < 5:  # 过短内容跳过
                continue

            questions.append({
                "number": question_num,
                "raw_text": content[:500],  # 截断防止过长
                "type": self._guess_question_type(content),
            })

        return questions

    def _guess_question_type(self, text: str) -> str:
        """根据文本特征猜测题目类型。"""
        has_options = bool(re.search(r'[A-D][.、]\s', text))
        if has_options:
            if "多选" in text or "（多选）" in text:
                return "multiple_choice"
            return "single_choice"
        if "____" in text:
            return "blank"
        if "正确" in text and "错误" in text:
            return "true_false"
        if len(text) > 200:
            return "essay"
        return "short_answer"
```

#### 4.3.3 改造 QuestionMatchService（真实题库搜索）

```python
class QuestionMatchService:
    """题目匹配服务 - 根据 OCR 结果在题库中搜索相似题目。

    匹配策略（分两层）：
      1. 精确匹配：归一化 content 完全匹配
      2. 模糊匹配：TF-IDF 余弦相似度 / Jaccard 词级相似度
    """

    def __init__(self):
        self.match_threshold = 0.3  # 最低相似度阈值

    async def find_similar(
        self,
        stem: str,
        options: List[str] = None,
        top_k: int = 5,
        db: AsyncSession = None,
    ) -> List[Dict]:
        """在题库中查找相似题目。

        Args:
            stem: OCR 识别出的题干文本
            options: 选项列表（可选，提高匹配精度）
            top_k: 返回前 k 个结果
            db: 数据库会话

        Returns:
            相似题目列表，按相似度降序排列
        """
        if not stem or not db:
            return []

        # 归一化查询文本
        norm_stem = self._normalize(stem)

        # 从数据库加载题目（分批，避免全表加载内存爆炸）
        from app.models.question import Question
        result = await db.execute(
            select(Question.id, Question.content, Question.options,
                   Question.answer, Question.subject_id, Question.source)
            .where(Question.is_active == True)
            .limit(2000)  # 限制扫描量，生产可改为分页
        )
        rows = result.all()

        candidates = []
        for row in rows:
            q_id, q_content, q_options, q_answer, q_subject, q_source = row
            norm_q = self._normalize(q_content)

            # 精确匹配（归一化后完全一致）
            if norm_stem == norm_q:
                candidates.append({
                    "question_id": q_id,
                    "stem": q_content[:100],
                    "similarity": 1.0,
                    "source": q_source or "",
                    "match_type": "exact",
                })
                continue

            # 模糊匹配（Jaccard 词级相似度）
            sim = self._calculate_word_similarity(norm_stem, norm_q)
            if sim >= self.match_threshold:
                candidates.append({
                    "question_id": q_id,
                    "stem": q_content[:100],
                    "similarity": round(sim, 3),
                    "source": q_source or "",
                    "match_type": "fuzzy",
                })

        # 按相似度降序，取 top_k
        candidates.sort(key=lambda x: x["similarity"], reverse=True)
        return candidates[:top_k]

    def _normalize(self, text: str) -> str:
        """归一化文本：去空白/标点/转小写。"""
        import re, unicodedata
        text = unicodedata.normalize("NFKC", text or "")
        text = re.sub(r"\s+", "", text)
        text = re.sub(r"[，。、；：！？,.;:!?（）()\[\]【】]", "", text)
        return text.lower()

    def _calculate_word_similarity(self, text1: str, text2: str) -> float:
        """计算词级 Jaccard 相似度。

        使用 2-gram（二元组）而非单字符，提高中文匹配精度：
          "行列式的值" → {"行列","列式","式的","的值"}
        """
        if not text1 or not text2:
            return 0.0

        # 2-gram 切分
        grams1 = {text1[i:i+2] for i in range(len(text1) - 1)}
        grams2 = {text2[i:i+2] for i in range(len(text2) - 1)}

        if not grams1 or not grams2:
            return 0.0

        intersection = len(grams1 & grams2)
        union = len(grams1 | grams2)
        return intersection / union if union > 0 else 0.0
```

#### 4.3.4 改造 OCR API 端点

```python
# ocr.py — 改造后
"""OCR API endpoints."""
from fastapi import APIRouter, Depends, UploadFile, File, HTTPException, Body
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel
import base64

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.services.ocr_service import OcrService, QuestionMatchService

router = APIRouter(prefix="/ocr", tags=["OCR"])

_service = None
_matcher = None


def get_ocr_service() -> OcrService:
    """单例 OcrService。"""
    global _service
    if _service is None:
        _service = OcrService()
    return _service


def get_matcher() -> QuestionMatchService:
    """单例 QuestionMatchService。"""
    global _matcher
    if _matcher is None:
        _matcher = QuestionMatchService()
    return _matcher


class CaptureSearchRequest(BaseModel):
    """拍照搜题请求体。"""
    image_data: str       # base64 编码的图片（可含 data:image/... 前缀）
    language: str = "chi_sim+eng"


@router.post("/recognize")
async def recognize_text(
    file: UploadFile = File(...),
    language: str = "chi_sim+eng",
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """识别图片中的文字（上传文件方式）。

    返回识别文本、置信度、解析出的题目结构。
    """
    service = get_ocr_service()

    contents = await file.read()
    b64 = base64.b64encode(contents).decode()

    try:
        result = await service.recognize(b64, language)
        return {
            "filename": file.filename,
            "text": result.text,
            "confidence": result.confidence,
            "bounding_box": result.bounding_box,
            "parsed_questions": result.parsed_questions,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OCR 识别失败: {str(e)}")


@router.post("/capture-search")
async def capture_search(
    body: CaptureSearchRequest,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """拍照搜题：上传 base64 图片 → OCR 识别 → 题库匹配。

    完整流程：
      1. base64 图片 → OCR 识别为文本
      2. 文本 → 解析题目结构（题号/题干/选项）
      3. 题干 → 题库搜索（精确 + 模糊）
      4. 返回 Top-5 相似题目

    Returns:
        ocr_text: OCR 识别全文
        confidence: 识别置信度
        parsed_questions: 从文本解析出的题目
        similar_questions: 题库匹配结果（含 question_id / similarity / match_type）
    """
    service = get_ocr_service()
    matcher = get_matcher()

    try:
        # Step 1: OCR 识别
        ocr_result = await service.recognize(body.image_data, body.language)

        # Step 2: 题库匹配（用识别出的文本搜索）
        similar = await matcher.find_similar(
            stem=ocr_result.text[:500],
            options=None,
            top_k=5,
            db=db,
        )

        return {
            "ocr_text": ocr_result.text,
            "confidence": ocr_result.confidence,
            "parsed_questions": ocr_result.parsed_questions,
            "similar_questions": similar,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"拍照搜题失败: {str(e)}")
```

#### 4.3.5 配置项新增

在 `config.py` 和 `.env.example` 中新增：

```python
# config.py — Settings 类新增字段
class Settings(BaseSettings):
    ...
    # OCR Configuration
    OCR_MODE: str = "tesseract_local"  # tesseract_local / paddle / cloud
    PADDLE_OCR_URL: str = "http://localhost:8001/ocr"
    TESSERACT_CMD: str = ""  # Windows 下可能需要指定 tesseract.exe 路径
```

```bash
# .env.example — 新增
OCR_MODE=tesseract_local
# TESSERACT_CMD=C:\Program Files\Tesseract-OCR\tesseract.exe  # Windows
# PADDLE_OCR_URL=http://localhost:8001/ocr
```

#### 4.3.6 依赖更新

```bash
# requirements.txt — 新增（取消注释）
pytesseract==0.3.10
pillow>=10.2.0
```

### 4.4 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 上传清晰的选择题截图 | `ocr_text` 非空，`confidence > 0.5` |
| 上传题库中已有题目的截图 | `similar_questions` 中含 `match_type=exact`，`similarity=1.0` |
| 上传相似但不完全一致的题目 | `similar_questions` 中含 `match_type=fuzzy`，`similarity >= 0.3` |
| 上传无文字图片 | `ocr_text` 为空，`similar_questions` 为空列表 |
| PaddleOCR 服务未启动 | 自动降级到 `tesseract_local`，不报 500 |
| `capture-search` 接口 | 返回结构含 `ocr_text / confidence / parsed_questions / similar_questions` |

### 4.5 改动文件

| 文件 | 改动内容 |
|------|---------|
| `server/app/services/ocr_service.py` | 重写 OcrService（3 种模式）+ QuestionMatchService（真实 DB 搜索） |
| `server/app/api/v1/ocr.py` | `capture_search` 改为 Pydantic Body；传入 db 给 matcher |
| `server/app/core/config.py` | 新增 `OCR_MODE` / `TESSERACT_CMD` 配置 |
| `server/.env.example` | 新增 OCR 配置示例 |
| `server/requirements.txt` | 新增 `pytesseract` |

---

## 5. P2-3 上传安全增强

### 5.1 问题描述

**文件**：[upload.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/upload.py)

当前上传安全存在三个缺口：

| 缺口 | 当前状态 | 风险 |
|------|---------|------|
| `/uploads` 静态服务匿名可读 | `main.py` 用 `StaticFiles` 无条件挂载 | 任何人拿到 URL 即可访问用户图片 |
| 限流为单实例内存态 | `_user_upload_times: dict` 在进程内存 | 多实例部署时限流失效；重启即清零 |
| 图片未压缩/水印 | 原始文件直接落盘 | 存储浪费；无版权保护 |

### 5.2 完善方案

#### 5.2.1 图片压缩（上传时自动压缩）

在 `upload.py` 中新增压缩逻辑：

```python
from PIL import Image
import io

# 压缩配置
_MAX_IMAGE_WIDTH = 1920       # 最大宽度（px）
_MAX_IMAGE_HEIGHT = 1080      # 最大高度（px）
_JPEG_QUALITY = 85            # JPEG 压缩质量（1-100）
_WEBP_QUALITY = 85            # WEBP 压缩质量


def _compress_image(contents: bytes, ext: str) -> tuple[bytes, str]:
    """压缩图片，返回 (压缩后字节, 最终扩展名)。

    策略：
      1. 打开图片
      2. 如果尺寸超过上限，按比例缩小
      3. GIF 保持原样（避免动图损坏）
      4. 其他格式统一转为 JPEG（照片）或保留 PNG（透明背景）

    Args:
        contents: 原始图片字节
        ext: 检测出的扩展名（jpg/png/gif/webp）

    Returns:
        (compressed_bytes, final_ext)
    """
    # GIF 不压缩（避免动图损坏）
    if ext == "gif":
        return contents, ext

    img = Image.open(io.BytesIO(contents))

    # 按比例缩放到最大尺寸
    if img.width > _MAX_IMAGE_WIDTH or img.height > _MAX_IMAGE_HEIGHT:
        ratio = min(_MAX_IMAGE_WIDTH / img.width, _MAX_IMAGE_HEIGHT / img.height)
        new_size = (int(img.width * ratio), int(img.height * ratio))
        img = img.resize(new_size, Image.Resampling.LANCZOS)

    # 统一转 JPEG（除非有透明通道）
    output = io.BytesIO()
    if img.mode in ("RGBA", "LA", "P"):
        # 有透明通道，保留 PNG
        img.save(output, format="PNG", optimize=True)
        final_ext = "png"
    else:
        # 无透明通道，转 JPEG 节省空间
        if img.mode != "RGB":
            img = img.convert("RGB")
        img.save(output, format="JPEG", quality=_JPEG_QUALITY, optimize=True)
        final_ext = "jpg"

    compressed = output.getvalue()

    # 如果压缩后反而更大，用原始数据
    if len(compressed) >= len(contents):
        return contents, ext

    return compressed, final_ext
```

#### 5.2.2 Redis 限流（替换内存限流）

```python
import redis.asyncio as aioredis
from app.core.config import settings

# Redis 限流配置
_UPLOAD_LIMIT = 20          # 每用户上限
_UPLOAD_WINDOW = 600        # 10 分钟窗口
_REDIS_KEY_PREFIX = "upload_limit:"


async def _get_redis() -> aioredis.Redis:
    """获取 Redis 连接（懒初始化）。"""
    if not hasattr(_get_redis, "_pool"):
        _get_redis._pool = aioredis.from_url(
            settings.REDIS_URL,
            max_connections=settings.REDIS_MAX_CONNECTIONS,
            decode_responses=True,
        )
    return _get_redis._pool


async def _check_upload_rate_limit_redis(user_id: str) -> None:
    """Redis 滑动窗口限流（多实例安全）。

    使用 Redis Sorted Set 实现：
      - key: upload_limit:{user_id}
      - member: 时间戳
      - score: 时间戳

    每次上传：清理过期成员 → 检查计数 → 添加当前时间戳
    """
    r = await _get_redis()
    key = f"{_REDIS_KEY_PREFIX}{user_id}"
    now = time.time()

    pipe = r.pipeline()
    # 1. 移除窗口外的旧记录
    pipe.zremrangebyscore(key, 0, now - _UPLOAD_WINDOW)
    # 2. 获取当前窗口内的记录数
    pipe.zcard(key)
    # 3. 添加当前时间戳
    pipe.zadd(key, {str(now): now})
    # 4. 设置 key 过期时间（自动清理）
    pipe.expire(key, _UPLOAD_WINDOW + 60)
    results = await pipe.execute()

    current_count = results[1]
    if current_count >= _UPLOAD_LIMIT:
        raise HTTPException(
            status_code=429,
            detail=f"上传过于频繁，请 {_UPLOAD_WINDOW // 60} 分钟后再试"
                   f"（每用户上限 {_UPLOAD_LIMIT} 次/{_UPLOAD_WINDOW // 60} 分钟）",
        )


async def _check_upload_rate_limit(user_id: str) -> None:
    """限流入口：优先使用 Redis，降级到内存。"""
    try:
        await _check_upload_rate_limit_redis(user_id)
    except Exception as e:
        logger.warning(f"Redis 限流不可用 ({e})，降级到内存限流")
        _check_upload_rate_limit_memory(user_id)


def _check_upload_rate_limit_memory(user_id: str) -> None:
    """内存限流（降级方案，单实例）。"""
    now = time.time()
    times = _user_upload_times.setdefault(user_id, [])
    times[:] = [t for t in times if now - t < _UPLOAD_WINDOW]
    if len(times) >= _UPLOAD_LIMIT:
        raise HTTPException(status_code=429, detail="上传过于频繁，请稍后再试")
    times.append(now)
```

#### 5.2.3 上传端点改造

```python
@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
):
    """上传图片，自动压缩并存储。

    安全措施：
      1. 魔数校验（防伪装）
      2. 文件大小限制（5MB）
      3. 每用户滑动窗口限流（Redis，降级内存）
      4. 自动压缩（最大 1920x1080，JPEG quality=85）
      5. 文件名 UUID 化（防路径遍历）

    Returns:
        {"url": "/uploads/xxx.jpg", "filename": "xxx.jpg", "size": N}
    """
    user_id = str(current_user.id)
    await _check_upload_rate_limit(user_id)

    contents = await file.read()
    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(400, "文件过大（上限 5MB）")

    ext = _detect_image_ext(contents)
    if ext is None:
        raise HTTPException(400, "不支持的文件类型，仅允许 JPEG / PNG / GIF / WEBP")

    # 压缩图片
    compressed, final_ext = _compress_image(contents, ext)

    fname = f"{uuid.uuid4().hex}.{final_ext}"
    fpath = UPLOAD_DIR / fname
    with open(fpath, "wb") as f:
        f.write(compressed)

    return {
        "url": f"/uploads/{fname}",
        "filename": fname,
        "size": len(compressed),
        "original_size": len(contents),
        "compressed": len(compressed) < len(contents),
    }
```

#### 5.2.4 /uploads 静态服务鉴权（可选方案）

**方案 A：中间件鉴权（推荐）**

```python
# main.py — 替换无条件 StaticFiles 挂载
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import Response

class UploadAuthMiddleware(BaseHTTPMiddleware):
    """对 /uploads/* 路径要求登录认证。

    游客无法直接访问上传文件 URL；
    登录用户可访问任意上传文件（简化权限模型）。
    """

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        if path.startswith("/uploads/"):
            # 检查 Authorization header
            auth = request.headers.get("Authorization", "")
            if not auth.startswith("Bearer "):
                return Response("Unauthorized", status_code=401)
            # 验证 token（复用 security 模块）
            token = auth[7:]
            try:
                from app.core.security import decode_token
                payload = decode_token(token)
                if not payload:
                    return Response("Invalid token", status_code=401)
            except Exception:
                return Response("Token validation failed", status_code=401)

        return await call_next(request)

# 在 app 创建后添加中间件
app.add_middleware(UploadAuthMiddleware)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
```

> **注意**：此中间件会影响 `<img src="/uploads/xxx">` 标签的加载（浏览器不会自动带 Authorization header）。前端需改用 `fetch + blob URL` 方式加载图片，或在 img 标签前通过 JS 注入 token。如果优先考虑用户体验，可暂不实现此鉴权，改为"URL 不可猜测（UUID 文件名）+ 定期清理"策略。

### 5.3 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 上传 4000x3000 PNG（5MB） | 压缩为 1920x1080 JPEG，`compressed=true`，`size` 显著减小 |
| 上传 100x100 PNG（10KB） | 压缩后可能更大，返回原始数据，`compressed=false` |
| 上传 GIF 动图 | 不压缩，原样存储 |
| 连续上传 21 次 | 第 21 次返回 429 |
| Redis 未启动 | 降级到内存限流，不报 500 |
| 重启服务后再上传 | Redis 限流计数仍在（内存方式会清零） |

### 5.4 改动文件

| 文件 | 改动内容 |
|------|---------|
| `server/app/api/v1/upload.py` | 新增 `_compress_image()`；限流改 Redis+降级内存；上传端点返回压缩信息 |
| `server/app/main.py` | 新增 `UploadAuthMiddleware`（可选） |
| `server/requirements.txt` | 确认 `pillow` 已在依赖中 |

---

## 6. P2-4 爬虫任务落地

### 6.1 问题描述

**文件**：[crawler_tasks.py](file:///d:/rep/kaoyan_test_platform/server/app/tasks/crawler_tasks.py)

当前 Celery 任务存在以下 TODO：

| 任务 | TODO 位置 | 问题 |
|------|----------|------|
| `run_full_crawl` | 第 101 行 `# TODO: 存入数据库` | 爬取结果不持久化 |
| `run_incremental_crawl` | 无 DB 保存逻辑 | 同上 |
| `send_study_reminder` | 第 172-173 行 | 无实际通知发送 |
| `send_weekly_report` | 第 197-199 行 | 无报告生成与发送 |
| `sync_question_embeddings` | 第 235-236 行 | 无向量生成 |
| `notify_question_added` | 第 219 行 | 无通知发送 |

**文件**：[crawler_manager.py](file:///d:/rep/kaoyan_test_platform/server/app/services/crawler_manager.py)

爬虫管理器目前为桩实现（`_crawl_kaoyanbang` 等返回硬编码模拟数据），未请求真实网站。

### 6.2 完善方案

#### 6.2.1 爬虫任务 DB 持久化

在 `crawler_tasks.py` 中新增数据库保存逻辑：

```python
@celery_app.task(bind=True, max_retries=3, default_retry_delay=300)
def run_full_crawl(self):
    """全量爬取任务。

    流程：
      1. 运行所有已启用爬虫（CrawlerManager.run_all）
      2. 解析爬取结果（QuestionParser.parse）
      3. 幂等入库（按归一化 content 去重）
      4. 返回统计信息
    """
    logger.info("开始全量爬取任务")

    try:
        import asyncio
        from app.services.crawler_manager import CrawlerManager
        from app.services.question_parser import QuestionParser

        crawler_manager = CrawlerManager()
        parser = QuestionParser()

        # Step 1: 运行爬虫
        async def _run():
            await crawler_manager.run_all()
            return crawler_manager.get_results()

        results = asyncio.run(_run())
        logger.info(f"爬取完成，获取 {len(results)} 条原始数据")

        # Step 2: 解析 + 入库
        imported, skipped, errors = asyncio.run(_save_parsed_questions(results, parser))

        logger.info(
            f"全量爬取入库完成: imported={imported}, skipped={skipped}, errors={errors}"
        )

        return {
            "status": "success",
            "crawled": len(results),
            "imported": imported,
            "skipped": skipped,
            "errors": errors,
            "timestamp": datetime.now().isoformat(),
        }

    except Exception as e:
        logger.error(f"全量爬取失败: {e}")
        raise self.retry(exc=e)


async def _save_parsed_questions(results, parser) -> tuple[int, int, int]:
    """解析爬取结果并幂等入库。

    使用独立数据库会话（非 FastAPI Depends），适合 Celery worker 上下文。

    Returns:
        (imported, skipped, errors)
    """
    import uuid
    import re
    import unicodedata
    from app.core.database import AsyncSessionLocal
    from app.models.question import Question, QuestionType, Difficulty
    from app.models.subject import Subject, SubjectCategory
    from sqlalchemy import select

    # 来源 → 科目映射
    source_subject_map = {
        "考研帮": ("math_1", "考研数学一", SubjectCategory.MATH),
        "新东方在线": ("english_1", "考研英语一", SubjectCategory.ENGLISH),
        "中公考研": ("political_2024", "考研政治", SubjectCategory.POLITICAL),
        "统考专业课": ("computer_408", "计算机408", SubjectCategory.SPECIALIZED),
    }

    def _normalize(text: str) -> str:
        text = unicodedata.normalize("NFKC", text or "")
        text = re.sub(r"\s+", "", text)
        text = re.sub(r"[，。、；：！？,.;:!?}", "", text)
        return text.lower()

    imported = 0
    skipped = 0
    errors = 0

    async with AsyncSessionLocal() as db:
        # 加载已有科目
        subjects_result = await db.execute(select(Subject))
        subjects = {s.code: s for s in subjects_result.scalars().all()}

        # 加载已有题目的归一化 content（按科目分组，避免全表加载）
        existing_result = await db.execute(
            select(Question.content, Question.subject_id)
        )
        existing_keys = {
            (_normalize(row[0]), row[1])
            for row in existing_result.all()
        }

        for r in results:
            if r.error:
                errors += 1
                continue

            parsed_list = parser.parse(r.content, r.metadata)
            for pq in parsed_list:
                is_valid, err_msg = parser.validate(pq)
                if not is_valid:
                    skipped += 1
                    continue

                # 解析目标科目
                subj_code, subj_name, subj_cat = source_subject_map.get(
                    r.source, ("math_1", "考研数学一", SubjectCategory.MATH)
                )
                subj = subjects.get(subj_code)
                if not subj:
                    subj = Subject(
                        id=str(uuid.uuid4()),
                        name=subj_name, code=subj_code,
                        category=subj_cat,
                        year=r.metadata.get("year", 2024),
                    )
                    db.add(subj)
                    await db.flush()
                    subjects[subj_code] = subj

                # 幂等检查
                norm_content = _normalize(pq.stem)
                key = (norm_content, subj.id)
                if key in existing_keys:
                    skipped += 1
                    continue

                # 入库
                qtype = pq.type if isinstance(pq.type, str) else pq.type.value
                diff = pq.difficulty if isinstance(pq.difficulty, str) else pq.difficulty.value

                question = Question(
                    id=str(uuid.uuid4()),
                    subject_id=subj.id,
                    type=qtype,
                    difficulty=diff,
                    content=pq.stem,
                    options=pq.options if isinstance(pq.options, dict) else None,
                    answer=pq.correct_answer,
                    analysis=pq.analysis or "",
                    source=r.source,
                    year=pq.year or r.metadata.get("year", 2024),
                )
                db.add(question)
                existing_keys.add(key)
                imported += 1

        await db.commit()

    return imported, skipped, errors
```

#### 6.2.2 增量爬取任务

```python
@celery_app.task(bind=True, max_retries=3)
def run_incremental_crawl(self, source: str = None):
    """增量爬取任务。

    每小时运行，只爬取指定源或高优先级源的最新内容。
    """
    logger.info(f"开始增量爬取 source={source}")

    try:
        import asyncio
        from app.services.crawler_manager import CrawlerManager
        from app.services.question_parser import QuestionParser

        manager = CrawlerManager()
        parser = QuestionParser()

        async def _run():
            if source:
                return await manager.run_crawler(source) or []
            else:
                # 只运行高优先级爬虫（priority >= 4）
                tasks = []
                for name, config in manager.crawlers.items():
                    if config.enabled and config.priority >= 4:
                        tasks.append(manager.run_crawler(name))
                all_results = await asyncio.gather(*tasks, return_exceptions=True)
                return [r for sublist in all_results if isinstance(sublist, list)
                        for r in sublist]

        results = asyncio.run(_run())
        imported, skipped, errors = asyncio.run(_save_parsed_questions(results, parser))

        logger.info(f"增量爬取完成: imported={imported}, skipped={skipped}")

        return {
            "status": "success",
            "crawled": len(results),
            "imported": imported,
            "skipped": skipped,
            "errors": errors,
            "timestamp": datetime.now().isoformat(),
        }
    except Exception as e:
        logger.error(f"增量爬取失败: {e}")
        raise self.retry(exc=e)
```

#### 6.2.3 真实 HTTP 爬虫（替换桩实现）

在 `crawler_manager.py` 中用 `httpx` 替换桩代码：

```python
import httpx
from tenacity import retry, stop_after_attempt, wait_exponential

class CrawlerManager:
    """爬虫管理器（支持真实 HTTP 请求 + 桩降级）。"""

    # ... 原有配置不变 ...

    async def _crawl_kaoyanbang(self, config: CrawlerConfig) -> List[CrawlResult]:
        """考研帮爬虫（真实 HTTP + 桩降级）。

        策略：先尝试 HTTP 请求，失败则返回桩数据（保证开发可用）。
        """
        try:
            return await self._fetch_real(config)
        except Exception as e:
            logger.warning(f"考研帮 HTTP 爬取失败 ({e})，降级到桩数据")
            return self._stub_kaoyanbang(config)

    @retry(stop=stop_after_attempt(3), wait=wait_exponential(min=2, max=10))
    async def _fetch_real(self, config: CrawlerConfig) -> List[CrawlResult]:
        """执行真实 HTTP 请求（通用方法）。

        使用 tenacity 重试：最多 3 次，指数退避 2-10 秒。
        """
        results = []
        async with httpx.AsyncClient(
            timeout=30.0,
            headers=config.headers,
            follow_redirects=True,
        ) as client:
            # 请求题目列表页
            resp = await client.get(f"{config.base_url}/questions")
            if resp.status_code != 200:
                raise Exception(f"HTTP {resp.status_code}")

            # 解析 HTML（按站点定制）
            # TODO: 各站点 HTML 结构不同，需逐站适配
            # 当前用桩数据兜底
            results = self._parse_html(resp.text, config)

        return results

    def _parse_html(self, html: str, config: CrawlerConfig) -> List[CrawlResult]:
        """解析 HTML 页面提取题目（各站点需定制）。

        当前为通用占位实现，返回空列表。
        各站点的具体解析规则需根据实际 HTML 结构实现。
        """
        # TODO: 按站点实现 BeautifulSoup 解析
        return []

    def _stub_kaoyanbang(self, config: CrawlerConfig) -> List[CrawlResult]:
        """考研帮桩数据（降级方案）。"""
        # ... 原有桩代码 ...
        return []
```

#### 6.2.4 学习提醒任务实现

```python
@celery_app.task
def send_study_reminder():
    """发送每日学习提醒（群发）。

    流程：
      1. 查询所有活跃用户
      2. 查询每个用户今日未完成的 PlanTask
      3. 发送提醒（邮件 / 站内信 / Webhook）
    """
    import asyncio
    from app.core.database import AsyncSessionLocal
    from app.models.user import User
    from app.models.study_plan import StudyPlan, PlanTask
    from sqlalchemy import select, and_

    async def _run():
        async with AsyncSessionLocal() as db:
            # 查询有活跃学习计划的用户
            result = await db.execute(
                select(User, StudyPlan)
                .join(StudyPlan, StudyPlan.user_id == User.id)
                .where(User.is_active == True)
                .where(StudyPlan.status == "active")
            )
            rows = result.all()

            sent_count = 0
            for user, plan in rows:
                # 查询今日未完成任务
                today_tasks = await db.execute(
                    select(PlanTask)
                    .where(PlanTask.study_plan_id == plan.id)
                    .where(PlanTask.status == "pending")
                    .limit(5)
                )
                pending = today_tasks.scalars().all()

                if pending:
                    # 发送提醒（当前仅日志，后续接邮件/Webhook）
                    logger.info(
                        f"提醒用户 {user.email}: 今日有 {len(pending)} 个待完成任务"
                    )
                    # TODO: 调用邮件服务发送
                    sent_count += 1

            return sent_count

    sent = asyncio.run(_run())
    logger.info(f"学习提醒发送完成: {sent} 人")
    return {"status": "success", "sent": sent}
```

#### 6.2.5 Celery Beat 配置修正

```python
# 定时任务配置
celery_app.conf.beat_schedule = {
    # 每天凌晨 2 点全量爬取
    "crawl-daily-full": {
        "task": "app.tasks.crawler_tasks.run_full_crawl",
        "schedule": crontab(hour=2, minute=0),
        "options": {"queue": "crawler"},
    },
    # 每小时增量爬取（高优先级源）
    "crawl-hourly-incremental": {
        "task": "app.tasks.crawler_tasks.run_incremental_crawl",
        "schedule": crontab(minute=30),  # 每小时 30 分
        "options": {"queue": "crawler"},
    },
    # 每天早上 8 点发送学习提醒
    "send-study-reminder": {
        "task": "app.tasks.crawler_tasks.send_study_reminder",
        "schedule": crontab(hour=8, minute=0),
        "options": {"queue": "notification"},
    },
}
```

### 6.3 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 手动触发 `run_full_crawl` | `imported > 0`（首次），`skipped > 0`（重复） |
| 二次触发 | `imported=0`（幂等生效） |
| Redis 未启动 | Celery worker 启动失败（预期行为，需 Redis） |
| 爬虫 HTTP 请求失败 | 降级到桩数据，不报错 |
| `send_study_reminder` 执行 | 日志输出提醒用户数 |

### 6.4 改动文件

| 文件 | 改动内容 |
|------|---------|
| `server/app/tasks/crawler_tasks.py` | 新增 `_save_parsed_questions()`；改造 `run_full_crawl` / `run_incremental_crawl` 入库；实现 `send_study_reminder` |
| `server/app/services/crawler_manager.py` | 新增 `_fetch_real()` / `_parse_html()`；HTTP 请求 + 桩降级 |

---

## 7. P2-5 多知识点建模

### 7.1 问题描述

**文件**：[question.py](file:///d:/rep/kaoyan_test_platform/server/app/models/question.py)

当前 `Question` 模型仅有 `knowledge_point_id`（单字段外键），一道题只能关联一个知识点。实际考研题目常涉及多个知识点（如"矩阵特征值在概率论中的应用"同时关联线性代数和概率论）。

### 7.2 完善方案

#### 7.2.1 新增中间表

```python
# server/app/models/question.py — 新增

from sqlalchemy import Table, Column, ForeignKey

# 题目-知识点多对多关联表
question_knowledge_points = Table(
    "question_knowledge_points",
    Base.metadata,
    Column("question_id", ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
    Column("knowledge_point_id", ForeignKey("knowledge_points.id", ondelete="CASCADE"), primary_key=True),
    Column("weight", Integer, default=1),  # 该知识点在此题中的权重（1=主考点, 2=次考点）
    Column("created_at", DateTime, server_default=func.now()),
)
```

#### 7.2.2 Question 模型更新

```python
class Question(Base):
    __tablename__ = "questions"

    # 保留原有 knowledge_point_id（向后兼容，作为主知识点）
    knowledge_point_id = Column(Char(36), ForeignKey("knowledge_points.id"), nullable=True, index=True)

    # 新增：多知识点关联（ORM relationship）
    knowledge_points = relationship(
        "KnowledgePoint",
        secondary=question_knowledge_points,
        backref="questions",
        lazy="selectin",  # 查询时自动加载关联
    )
```

#### 7.2.3 迁移脚本

```python
# alembic/versions/002_add_question_knowledge_points.py

def upgrade():
    op.create_table(
        "question_knowledge_points",
        sa.Column("question_id", sa.String(36), sa.ForeignKey("questions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("knowledge_point_id", sa.String(36), sa.ForeignKey("knowledge_points.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("weight", sa.Integer, default=1),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    # 数据迁移：将现有 knowledge_point_id 导入中间表
    op.execute("""
        INSERT INTO question_knowledge_points (question_id, knowledge_point_id, weight)
        SELECT id, knowledge_point_id, 1
        FROM questions
        WHERE knowledge_point_id IS NOT NULL
    """)

def downgrade():
    op.drop_table("question_knowledge_points")
```

#### 7.2.4 WeakPointAnalyzer 适配

```python
# analyzer.py — 修改 _aggregate_knowledge_point_stats

async def _aggregate_knowledge_point_stats(self, answers, solutions, db):
    """
    改造：不再只取 question.knowledge_point_id，
    而是查询 question_knowledge_points 中间表，获取该题关联的所有知识点。
    """
    from app.models.question import question_knowledge_points, Question, KnowledgePoint

    kp_stats = {}

    for answer in answers:
        # 查询该题的所有知识点（通过中间表）
        kp_result = await db.execute(
            select(question_knowledge_points.c.knowledge_point_id)
            .where(question_knowledge_points.c.question_id == answer.question_id)
        )
        kp_ids = [row[0] for row in kp_result.all()]

        # 如果中间表无数据，降级到 question.knowledge_point_id
        if not kp_ids:
            q = await db.get(Question, answer.question_id)
            if q and q.knowledge_point_id:
                kp_ids = [q.knowledge_point_id]

        for kp_id in kp_ids:
            # ... 原有聚合逻辑 ...
            pass

    return kp_stats
```

### 7.3 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 给一道题关联 2 个知识点 | 中间表有 2 条记录 |
| 查询某知识点的所有题目 | 含主关联和次关联的题目 |
| WeakPointAnalyzer 聚合 | 一道题作答错误，其关联的所有知识点正确率均下降 |
| 旧数据（仅 knowledge_point_id） | 中间表已自动迁移，向后兼容 |

---

## 8. P2-6 统一响应格式

### 8.1 问题描述

当前各 API 端点返回格式不统一：

| 端点 | 返回格式 | 问题 |
|------|---------|------|
| `GET /subjects` | 裸数组 `[{...}]` | 无分页/总数 |
| `GET /admin/questions` | `{data: [...], total: N}` | 格式正确但未全局统一 |
| `DELETE /solutions/{id}` | `{ok: true}` | 字段名不一致 |
| `POST /auth/login` | `{access_token, token_type, user}` | 无包装层 |
| `POST /upload` | `{url, filename}` | 无包装层 |

### 8.2 完善方案

#### 8.2.1 统一响应 Schema

```python
# server/app/schemas/common.py
from pydantic import BaseModel
from typing import TypeVar, Generic, Optional, List
from datetime import datetime

T = TypeVar("T")

class ApiResponse(BaseModel, Generic[T]):
    """统一 API 响应格式。"""
    code: int = 0           # 0=成功, 非0=错误码
    message: str = "success"
    data: Optional[T] = None
    timestamp: int          # Unix 时间戳

class PagedData(BaseModel, Generic[T]):
    """分页数据包装。"""
    list: List[T]
    total: int
    page: int = 1
    size: int = 20

class ErrorDetail(BaseModel):
    """错误详情。"""
    code: int               # 错误码（如 40001）
    message: str            # 错误消息
    detail: Optional[str]   # 详细信息
    timestamp: int
```

#### 8.2.2 响应中间件

```python
# server/app/middleware.py
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse
import time

class UnifiedResponseMiddleware(BaseHTTPMiddleware):
    """统一响应格式中间件。

    将所有 API 端点的返回值包装为 {code, message, data, timestamp}。
    排除 /docs、/openapi.json、/health 等系统端点。
    """

    SKIP_PATHS = {"/", "/health", "/docs", "/openapi.json", "/redoc"}

    async def dispatch(self, request, call_next):
        response = await call_next(request)

        # 跳过非 API 路径
        path = request.url.path
        if path in self.SKIP_PATHS or not path.startswith("/api/"):
            return response

        # 跳过非 JSON 响应（如文件下载）
        content_type = response.headers.get("content-type", "")
        if "application/json" not in content_type:
            return response

        # 包装响应
        if response.status_code == 200:
            import json
            body = b""
            async for chunk in response.body_iterator:
                body += chunk
            original = json.loads(body)
            wrapped = {
                "code": 0,
                "message": "success",
                "data": original,
                "timestamp": int(time.time()),
            }
            return JSONResponse(wrapped)

        return response
```

> **注意**：此改造为破坏性变更（前端需同步适配）。建议在新版本中渐进式推进：新接口默认使用统一格式，旧接口通过 `?wrap=true` 参数控制。

### 8.3 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| `GET /api/v1/subjects` | `{"code":0, "data":[...], "timestamp":...}` |
| `POST /api/v1/auth/login` | `{"code":0, "data":{"access_token":"..."}, ...}` |
| 错误请求（如 404） | `{"code":404, "message":"Not found", "data":null}` |
| `/health` | 不包装（跳过） |

---

## 9. P2-7 速率限制中间件

### 9.1 问题描述

当前仅上传接口有内存限流，其他 API 端点无任何限流保护。暴力破解登录、爬虫刷接口等行为无法阻止。

### 9.2 完善方案

#### 9.2.1 全局限流中间件

```python
# server/app/middleware.py
from collections import defaultdict
import time

class RateLimitMiddleware(BaseHTTPMiddleware):
    """全局速率限制中间件。

    基于 IP + 路径的滑动窗口限流。
    支持按路径配置不同限流策略。

    配置示例：
        RATE_LIMIT_RULES = {
            "/api/v1/auth/login": (5, 60),       # 5次/分钟
            "/api/v1/auth/register": (3, 60),    # 3次/分钟
            "/api/v1/questions/random": (60, 60), # 60次/分钟
        }
        DEFAULT_LIMIT = (1000, 60)               # 默认 1000次/分钟
    """

    RATE_LIMIT_RULES = {
        "/api/v1/auth/login": (5, 60),
        "/api/v1/auth/register": (3, 60),
        "/api/v1/ocr/recognize": (10, 60),
        "/api/v1/ocr/capture-search": (10, 60),
    }
    DEFAULT_LIMIT = (1000, 60)

    def __init__(self, app):
        super().__init__(app)
        self._requests: dict[str, list[float]] = defaultdict(list)

    async def dispatch(self, request, call_next):
        path = request.url.path
        client_ip = request.client.host if request.client else "unknown"
        key = f"{client_ip}:{path}"

        # 查找限流规则
        max_count, window = self.RATE_LIMIT_RULES.get(path, self.DEFAULT_LIMIT)

        # 滑动窗口检查
        now = time.time()
        times = self._requests[key]
        times[:] = [t for t in times if now - t < window]

        if len(times) >= max_count:
            return JSONResponse(
                status_code=429,
                content={
                    "detail": f"请求过于频繁，请 {window} 秒后再试"
                              f"（上限 {max_count} 次/{window} 秒）"
                },
            )

        times.append(now)
        return await call_next(request)
```

#### 9.2.2 在 main.py 中注册

```python
# main.py
from app.middleware import RateLimitMiddleware

app.add_middleware(RateLimitMiddleware)
```

### 9.3 验收标准

| 测试场景 | 预期结果 |
|---------|---------|
| 1 分钟内连续 6 次 `/auth/login` | 第 6 次返回 429 |
| 1 分钟内连续 4 次 `/auth/register` | 第 4 次返回 429 |
| 正常刷题（60 次/分钟以内） | 不受限 |
| 不同 IP 的请求 | 独立计数 |

---

## 10. P3 未来演进方向

### 10.1 短期（1-2 个迭代）

| 方向 | 说明 | 优先级 |
|------|------|--------|
| **pgvector 语义搜索** | 替换 Jaccard 模糊匹配，题库搜索精度从 60% 提升到 90%+ | 高 |
| **AI 评卷** | 简答/论述题接入 LLM 自动评分，替代学生自评 | 高 |
| **学习计划智能推荐** | 基于用户画像 + 薄弱点 + 时间预算，动态调整每日任务 | 中 |
| **错题导出 PDF** | 支持按科目/知识点导出错题本为 PDF 打印练习 | 中 |
| **WebSocket 实时通知** | 学习计划提醒、错题复习提醒的实时推送 | 低 |

### 10.2 中期（3-6 个迭代）

| 方向 | 说明 |
|------|------|
| **多角色权限** | 教师/学生/管理员三级权限，教师可出题/批改 |
| **题库版本管理** | 题目修改历史追踪，支持回滚 |
| **数据分析仪表盘** | 管理员可查看平台运营数据（DAU/留存/题库增长趋势） |
| **移动端适配** | 响应式设计优化或开发小程序/H5 |
| **多语言支持** | i18n 国际化，支持英语界面 |

### 10.3 长期（架构演进）

| 方向 | 说明 |
|------|------|
| **微服务拆分** | 按领域拆分：题库服务 / 考试服务 / 用户服务 / 分析服务 |
| **K8s 部署** | 容器编排、自动扩缩容、蓝绿发布 |
| **AI 智能出卷** | 基于用户薄弱点 + 难度分布 + 知识点覆盖率的智能组卷算法 |
| **学习路径推荐** | 知识图谱 + 协同过滤，推荐最优学习路径 |
| **社区功能** | 用户可分享笔记/解答，问答社区 |

---

## 11. 附录：改动文件索引

### 11.1 P2-1 seed-questions 幂等保护

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| [admin.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/admin.py) | 修改 | 新增 `_normalize_content()`；`seed_questions` 加幂等去重 |

### 11.2 P2-2 OCR 后端实现

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| [ocr_service.py](file:///d:/rep/kaoyan_test_platform/server/app/services/ocr_service.py) | 重写 | OcrService 3 模式 + QuestionMatchService 真实 DB 搜索 |
| [ocr.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/ocr.py) | 修改 | `capture_search` 改 Pydantic Body；传入 db |
| [config.py](file:///d:/rep/kaoyan_test_platform/server/app/core/config.py) | 修改 | 新增 `OCR_MODE` / `TESSERACT_CMD` |
| [requirements.txt](file:///d:/rep/kaoyan_test_platform/server/requirements.txt) | 修改 | 新增 `pytesseract` |

### 11.3 P2-3 上传安全增强

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| [upload.py](file:///d:/rep/kaoyan_test_platform/server/app/api/v1/upload.py) | 修改 | 新增 `_compress_image()`；Redis 限流；返回压缩信息 |
| [main.py](file:///d:/rep/kaoyan_test_platform/server/app/main.py) | 修改 | 新增 `UploadAuthMiddleware`（可选） |

### 11.4 P2-4 爬虫任务落地

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| [crawler_tasks.py](file:///d:/rep/kaoyan_test_platform/server/app/tasks/crawler_tasks.py) | 重写 | 新增 `_save_parsed_questions()`；任务入库；学习提醒 |
| [crawler_manager.py](file:///d:/rep/kaoyan_test_platform/server/app/services/crawler_manager.py) | 修改 | 新增 `_fetch_real()` / `_parse_html()`；HTTP+桩降级 |

### 11.5 P2-5 多知识点建模

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| [question.py](file:///d:/rep/kaoyan_test_platform/server/app/models/question.py) | 修改 | 新增 `question_knowledge_points` 中间表 + relationship |
| [analyzer.py](file:///d:/rep/kaoyan_test_platform/server/app/engine/analyzer.py) | 修改 | 聚合逻辑改为查询中间表 |
| 新增 `alembic/versions/002_*.py` | 新增 | 迁移脚本 |

### 11.6 P2-6 统一响应格式

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| 新增 `server/app/schemas/common.py` | 新增 | `ApiResponse` / `PagedData` Schema |
| 新增 `server/app/middleware.py` | 新增 | `UnifiedResponseMiddleware` |
| [main.py](file:///d:/rep/kaoyan_test_platform/server/app/main.py) | 修改 | 注册中间件 |

### 11.7 P2-7 速率限制中间件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| 新增 `server/app/middleware.py` | 新增 | `RateLimitMiddleware` |
| [main.py](file:///d:/rep/kaoyan_test_platform/server/app/main.py) | 修改 | 注册中间件 |

---

## 12. 实施路线图

```
Phase 1（高优先级，立即实施）
├── P2-1 seed-questions 幂等保护       ──── 改动小，独立可完成
├── P2-2 OCR 后端实现                  ──── 核心功能，依赖 pytesseract 安装
└── P2-4 爬虫任务落地                  ──── DB 持久化 + 真实 HTTP

Phase 2（中优先级，下一迭代）
├── P2-3 上传安全增强                  ──── 图片压缩 + Redis 限流
├── P2-7 速率限制中间件                ──── 全局限流
└── P2-5 多知识点建模                  ──── 中间表 + 迁移

Phase 3（低优先级，后续迭代）
├── P2-6 统一响应格式                  ──── 破坏性变更，需前端同步
├── pgvector 语义搜索                  ──── 需切 Postgres
└── AI 评卷                            ──── 需接入 LLM API
```

---

> 本文档为考研测试平台完善迭代规划 v1.0，基于 2026-08-13 代码库实际状态编写。所有方案均附带具体代码实现和验收标准，可直接进入开发。
