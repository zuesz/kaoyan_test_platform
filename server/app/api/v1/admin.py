"""Admin API endpoints for platform management."""
from fastapi import APIRouter, Depends, HTTPException, Body, status, UploadFile, File
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional, Any
import uuid
import io
import openpyxl

from app.core.database import get_db
from app.core.security import get_current_active_user, get_password_hash
from app.models.user import User, UserRole
from app.models.subject import Subject, SubjectCategory, KnowledgePoint
from app.models.question import Question, QuestionType, Difficulty
from app.schemas.question import QuestionCreate, QuestionAdminCreate
from app.services.question_generator import generate_questions_from_content
from pydantic import BaseModel

import csv as _csv

router = APIRouter(prefix="/admin", tags=["Admin"])


def require_admin(user: User) -> None:
    """Raise 403 if user is not admin."""
    if user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin access required"
        )


# ── Users ────────────────────────────────────────────────────────────────────

@router.get("/users")
async def list_users(
    skip: int = 0,
    limit: int = 50,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List all users (ADMIN only)."""
    require_admin(current_user)

    result = await db.execute(
        select(User)
        .order_by(User.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    users = result.scalars().all()

    return [
        {
            "id": u.id,
            "email": u.email,
            "nickname": u.nickname,
            "role": u.role.value if u.role else None,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        }
        for u in users
    ]


@router.get("/users/{user_id}")
async def get_user_detail(
    user_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get user detail by ID (ADMIN only)."""
    require_admin(current_user)

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "id": user.id,
        "email": user.email,
        "nickname": user.nickname,
        "avatar": user.avatar,
        "role": user.role.value if user.role else None,
        "is_active": user.is_active,
        "is_verified": user.is_verified,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
        "last_login": user.last_login.isoformat() if user.last_login else None,
        "settings": user.settings,
    }


# ── Stats ────────────────────────────────────────────────────────────────────

@router.get("/stats")
async def get_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get platform-wide statistics (ADMIN only)."""
    require_admin(current_user)

    try:
        total_users = await db.scalar(select(func.count(User.id)))
        total_subjects = await db.scalar(select(func.count(Subject.id)))
        total_questions = await db.scalar(select(func.count(Question.id)))

        # Count test sessions and study plans via subqueries
        from app.models.test import TestSession
        from app.models.study_plan import StudyPlan

        total_sessions = await db.scalar(select(func.count(TestSession.id)))
        total_plans = await db.scalar(select(func.count(StudyPlan.id)))

        return {
            "total_users": total_users or 0,
            "total_subjects": total_subjects or 0,
            "total_questions": total_questions or 0,
            "total_sessions": total_sessions or 0,
            "total_plans": total_plans or 0,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database error: {str(e)}")


# ── Subjects ─────────────────────────────────────────────────────────────────

@router.post("/subjects")
async def create_subject(
    body: "SubjectCreateAdmin",
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new subject (ADMIN only)."""
    require_admin(current_user)

    try:
        cat_enum = SubjectCategory(body.category)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid category. Valid values: {[c.value for c in SubjectCategory]}",
        )

    existing = await db.execute(select(Subject).where(Subject.code == body.code))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Subject code already exists")

    try:
        subject = Subject(
            id=str(uuid.uuid4()),
            name=body.name,
            code=body.code,
            category=cat_enum,
            year=body.year,
            total_score=body.total_score,
            pass_score=body.pass_score,
            description=body.description,
            is_active=body.is_active,
            weight=body.weight,
        )
        db.add(subject)
        await db.commit()
        await db.refresh(subject)

        return {
            "id": subject.id,
            "name": subject.name,
            "code": subject.code,
            "category": subject.category.value,
            "year": subject.year,
            "total_score": subject.total_score,
            "pass_score": subject.pass_score,
            "is_active": subject.is_active,
            "created_at": subject.created_at.isoformat(),
        }
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create subject: {str(e)}")


class SubjectCreateAdmin(BaseModel):
    """Body for subject creation (all fields)."""
    name: str
    code: str
    category: str
    year: int
    total_score: int = 100
    pass_score: int = 60
    description: Optional[str] = None
    is_active: bool = True
    weight: Optional[float] = None


# ── Questions ─────────────────────────────────────────────────────────────────

def _serialize_question(q: "Question") -> dict:
    """Serialize a Question row for the admin list/detail views."""
    return {
        "id": q.id,
        "subject_id": q.subject_id,
        "knowledge_point_id": q.knowledge_point_id,
        "type": q.type,
        "difficulty": q.difficulty,
        "content": q.content,
        "options": q.options,
        "answer": q.answer,
        "analysis": q.analysis,
        "source": q.source,
        "year": q.year,
        "is_active": q.is_active,
        "created_at": q.created_at.isoformat() if q.created_at else None,
    }


@router.get("/questions")
async def list_admin_questions(
    skip: int = 0,
    limit: int = 100,
    subject_id: Optional[str] = None,
    type: Optional[str] = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_active_user),
):
    """List all questions with pagination/filters (ADMIN only).

    Returns {data: [...], total: N} so the frontend can render a paginated table.
    """
    require_admin(current_user)

    query = select(Question)
    count_query = select(func.count(Question.id))
    if subject_id:
        query = query.where(Question.subject_id == subject_id)
        count_query = count_query.where(Question.subject_id == subject_id)
    if type:
        query = query.where(Question.type == type)
        count_query = count_query.where(Question.type == type)

    total = await db.scalar(count_query) or 0
    result = await db.execute(
        query.order_by(Question.created_at.desc()).offset(skip).limit(limit)
    )
    questions = result.scalars().all()
    return {"data": [_serialize_question(q) for q in questions], "total": total}


@router.post("/questions")
async def create_question(
    body: QuestionAdminCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a new question (ADMIN only).
    options accepts {"A":"...","B":"..."} (dict) or [{"key":"A","text":"..."}] (list).
    """
    require_admin(current_user)

    # Validate subject exists
    subj_result = await db.execute(select(Subject).where(Subject.id == body.subject_id))
    if not subj_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Subject not found")

    # Validate type and difficulty
    valid_types = [t.value for t in QuestionType]
    valid_diffs = [d.value for d in Difficulty]
    if body.type not in valid_types:
        raise HTTPException(status_code=400, detail=f"Invalid type. Valid: {valid_types}")
    if body.difficulty not in valid_diffs:
        raise HTTPException(status_code=400, detail=f"Invalid difficulty. Valid: {valid_diffs}")

    # Normalise options: list of {key,text} -> dict {"A":"..."}
    opts: Optional[dict] = body.options
    if opts is not None and not isinstance(opts, dict):
        # treat non-dict as list-ish
        opts = opts

    try:
        question = Question(
            id=str(uuid.uuid4()),
            subject_id=body.subject_id,
            knowledge_point_id=body.knowledge_point_id,
            type=body.type,
            difficulty=body.difficulty,
            content=body.content,
            options=opts,
            answer=body.answer,
            analysis=body.analysis,
            source=body.source,
            year=body.year,
        )
        db.add(question)
        await db.commit()
        await db.refresh(question)
        return {"id": question.id, "subject_id": question.subject_id,
                "type": question.type, "difficulty": question.difficulty,
                "content": question.content[:50]+"..." if len(question.content) > 50 else question.content,
                "created_at": question.created_at.isoformat()}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create question: {str(e)}")


# ── Question → Knowledge Point review ──────────────────────────────────────

class QuestionKnowledgePointUpdate(BaseModel):
    """Body to (re)assign a question's knowledge point. Null clears it."""
    knowledge_point_id: Optional[str] = None


@router.patch("/questions/{question_id}/knowledge-point")
async def update_question_knowledge_point(
    question_id: str,
    body: QuestionKnowledgePointUpdate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Reassign a question's knowledge point (ADMIN review after auto-tagging).

    Auto-tagging (P0-2) is a v1 keyword matcher and may assign a sub-optimal
    KP within the same subject. This lets an admin correct the mapping so the
    WeakPointAnalyzer aggregates into the right bucket.
    """
    require_admin(current_user)

    result = await db.execute(select(Question).where(Question.id == question_id))
    question = result.scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=404, detail="Question not found")

    if body.knowledge_point_id:
        kp_result = await db.execute(
            select(KnowledgePoint).where(KnowledgePoint.id == body.knowledge_point_id)
        )
        if not kp_result.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="Knowledge point not found")

    question.knowledge_point_id = body.knowledge_point_id
    try:
        await db.commit()
        await db.refresh(question)
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Update failed: {str(e)}")

    return {
        "id": question.id,
        "knowledge_point_id": question.knowledge_point_id,
        "updated_at": question.updated_at.isoformat() if question.updated_at else None,
    }


# ── Seed Questions ────────────────────────────────────────────────────────────


def _normalize_content(content: str) -> str:
    """
    归一化题干内容，用于幂等性去重检测。

    归一化规则（运行环境：Windows 11）：
      1. 去除首尾空白字符；
      2. 去除所有空白字符（空格 / 制表符 / 换行符等）；
      3. 转为小写。

    这样即使两道题目的题干在格式上略有差异（如多空格、换行不同），
    只要实质内容相同，归一化后的字符串就一致，从而可被识别为重复。
    """
    # str.split() 不传参数时会按任意空白字符分割并丢弃空串，
    # 再用 ''.join(...) 拼接即可一次性去除所有空白字符（含首尾空白）。
    no_whitespace = "".join(content.split())
    # 转为小写，进一步消除大小写差异带来的误判。
    return no_whitespace.lower()


@router.post("/seed-questions")
async def seed_questions(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Seed 3-5 test questions for development (ADMIN only)."""
    # 鉴权：仅管理员可调用此端点。
    require_admin(current_user)

    # 查询第一条科目记录，作为种子题目的挂载科目。
    subj_result = await db.execute(select(Subject).limit(1))
    subject = subj_result.scalar_one_or_none()
    if not subject:
        # 数据库中没有任何科目，无法挂载种子题目，直接返回。
        return {"created": 0, "skipped": 0, "message": "No subject found, skipping seed"}

    # 种子题目数据（开发/测试环境使用），包含 5 道覆盖不同学科的基础题目。
    seed_data = [
        {
            "type": "single_choice",
            "difficulty": "easy",
            "content": "计算机系统中，CPU的中文含义是？",
            "options": {"A": "中央处理器", "B": "图形处理器", "C": "数字信号处理器", "D": "嵌入式处理器"},
            "answer": "A",
            "analysis": "CPU = Central Processing Unit，即中央处理器，是计算机的核心部件。",
            "source": "计算机基础题库",
            "year": 2024,
        },
        {
            "type": "single_choice",
            "difficulty": "medium",
            "content": "关于进程与线程的区别，以下说法错误的是？",
            "options": {"A": "进程是资源分配的最小单位", "B": "线程是CPU调度的最小单位", "C": "同一进程内的线程共享进程的地址空间", "D": "进程间不能通信"},
            "answer": "D",
            "analysis": "进程间可以通过管道、消息队列、共享内存等方式通信，D选项错误。",
            "source": "操作系统题库",
            "year": 2024,
        },
        {
            "type": "true_false",
            "difficulty": "easy",
            "content": "TCP协议是面向连接的可靠传输协议。",
            "options": {"A": "正确", "B": "错误"},
            "answer": "A",
            "analysis": "TCP提供面向连接、可靠、有序的字节流服务。",
            "source": "计算机网络题库",
            "year": 2023,
        },
        {
            "type": "single_choice",
            "difficulty": "hard",
            "content": "在MySQL的InnoDB存储引擎中，以下哪种索引数据结构支持范围查询且最节省空间？",
            "options": {"A": "哈希索引", "B": "B+树索引", "C": "全文索引", "D": "R树索引"},
            "answer": "B",
            "analysis": "B+树索引是InnoDB的默认索引类型，非叶子节点不存储数据，所有数据都在叶子节点，适合范围查询且空间效率高。",
            "source": "数据库原理题库",
            "year": 2024,
        },
        {
            "type": "multiple_choice",
            "difficulty": "medium",
            "content": "以下哪些属于HTTP请求方法？（多选）",
            "options": {"A": "GET", "B": "POST", "C": "PUT", "D": "DROP"},
            "answer": "A,B,C",
            "analysis": "HTTP常用方法包括GET、POST、PUT、DELETE等，DROP不是标准HTTP方法。",
            "source": "计算机网络题库",
            "year": 2023,
        },
    ]

    # Query all existing question contents for this subject to build a deduplication set.
    existing_result = await db.execute(
        select(Question.content).where(Question.subject_id == subject.id)
    )
    existing_contents = existing_result.scalars().all()
    existing_norms = {_normalize_content(c) for c in existing_contents}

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
            created += 1
            # Add to set to prevent duplicates within the same batch
            existing_norms.add(norm)

        await db.commit()
        return {
            "created": created,
            "skipped": skipped,
            "message": f"Successfully created {created} test questions under subject '{subject.name}'",
        }
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Seed failed: {str(e)}")


# ── Import Questions from Crawler ────────────────────────────────────────────

# Map crawler CrawlResult.source (display name) -> (subject code, name, category)
# used to resolve/auto-create the target Subject for imported questions.
_SOURCE_SUBJECT_MAP = {
    "考研帮": ("math_1", "考研数学一", SubjectCategory.MATH),
    "新东方在线": ("english_1", "考研英语一", SubjectCategory.ENGLISH),
    "中公考研": ("politics", "考研政治", SubjectCategory.POLITICAL),
    "统考专业课": ("computer_408", "计算机408", SubjectCategory.SPECIALIZED),
}

# Map ParsedQuestion.type.value -> QuestionType enum member.
_PARSED_TYPE_MAP = {
    "single_choice": QuestionType.SINGLE_CHOICE,
    "multiple_choice": QuestionType.MULTIPLE_CHOICE,
    "true_false": QuestionType.TRUE_FALSE,
    "blank": QuestionType.BLANK,
    "short_answer": QuestionType.SHORT_ANSWER,
    "essay": QuestionType.ESSAY,
}


@router.post("/import-questions")
async def import_questions(
    source: Optional[str] = None,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Scrape questions from the crawler and save valid ones to the DB (ADMIN only).

    Args:
        source: optional crawler key (e.g. "kaoyanbang"). If None, runs all enabled crawlers.

    Returns:
        {"imported": N, "skipped": M, "details": [...]}

    Notes:
        - A fresh CrawlerManager instance is used per request to avoid singleton
          state pollution between calls.
        - Missing target subjects are auto-created so imports are self-sufficient.
        - Questions already present in the DB (same content + source) are skipped
          as duplicates, so re-running the import is idempotent.
    """
    require_admin(current_user)

    from app.services.crawler_manager import CrawlerManager, CrawlResult
    from app.services.question_parser import QuestionParser

    manager = CrawlerManager()  # fresh instance to avoid singleton state pollution
    parser = QuestionParser()

    try:
        # Run crawler(s). run_crawler(source) returns results directly; run_all()
        # populates internal state which is then read via get_results().
        if source:
            results = await manager.run_crawler(source) or []
        else:
            await manager.run_all()
            results = manager.get_results()

        # Load existing subjects keyed by code (for resolve / auto-create).
        subjects_result = await db.execute(select(Subject))
        subjects = {s.code: s for s in subjects_result.scalars().all()}

        # Load existing (content, source) pairs for duplicate detection.
        existing_result = await db.execute(select(Question.content, Question.source))
        existing_keys = {(row[0], row[1]) for row in existing_result.all()}
        seen_keys = set()  # dedupe within this batch too

        imported = 0
        skipped = 0
        details = []

        for r in results:
            if not isinstance(r, CrawlResult):
                continue

            parsed_list = parser.parse(r.content, r.metadata)
            for pq in parsed_list:
                valid, err = parser.validate(pq)
                if not valid:
                    skipped += 1
                    details.append({"stem": pq.stem[:30], "valid": False, "reason": err})
                    continue

                # Map parsed type / difficulty to model enums.
                qtype = _PARSED_TYPE_MAP.get(pq.type.value, QuestionType.SINGLE_CHOICE)
                diff = pq.difficulty if pq.difficulty else Difficulty.MEDIUM

                # Resolve target subject (auto-create if missing).
                subj_code, subj_name, subj_cat = _SOURCE_SUBJECT_MAP.get(
                    r.source, ("math_1", "考研数学一", SubjectCategory.MATH)
                )
                subj = subjects.get(subj_code)
                if not subj:
                    subj = Subject(
                        id=str(uuid.uuid4()),
                        name=subj_name,
                        code=subj_code,
                        category=subj_cat,
                        year=r.metadata.get("year", 2024),
                    )
                    db.add(subj)
                    await db.flush()  # assign PK so questions can reference it
                    subjects[subj_code] = subj

                # Duplicate detection (content + source).
                key = (pq.stem, r.source)
                if key in existing_keys or key in seen_keys:
                    skipped += 1
                    details.append({"stem": pq.stem[:30], "valid": False, "reason": "duplicate"})
                    continue
                seen_keys.add(key)

                question = Question(
                    id=str(uuid.uuid4()),
                    subject_id=subj.id,
                    type=qtype.value,
                    difficulty=diff.value if hasattr(diff, "value") else str(diff),
                    content=pq.stem,
                    options=pq.options,  # already List[Dict[str, str]] with keys/text
                    answer=pq.correct_answer,
                    analysis=pq.analysis or "",
                    source=r.source,
                    year=pq.year or r.metadata.get("year", 2024),
                )
                db.add(question)
                imported += 1
                details.append({
                    "stem": pq.stem[:40],
                    "type": qtype.value,
                    "answer": pq.correct_answer,
                    "valid": True,
                })

        await db.commit()
        return {"imported": imported, "skipped": skipped, "details": details}

    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Import failed: {str(e)}")


# ── AI Question Generation ────────────────────────────────────────────────────


class AIGenerateRequest(BaseModel):
    content: str
    subject_id: str
    count: int = 5
    types: list[str] = ["single_choice", "multiple_choice", "true_false"]
    difficulty: str = "medium"


@router.post("/questions/generate")
async def ai_generate_questions(
    body: AIGenerateRequest,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Generate questions from content using AI-free template generation (ADMIN only).

    The generated questions are saved to the database.
    """
    require_admin(current_user)

    questions = generate_questions_from_content(
        content=body.content,
        subject_id=body.subject_id,
        count=body.count,
        types=body.types,
        difficulty=body.difficulty,
    )

    # Validate subject exists before saving
    subj_result = await db.execute(select(Subject).where(Subject.id == body.subject_id))
    if not subj_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Subject not found")

    created = []
    for q_data in questions:
        # Try to match a knowledge point by name
        kp_id = None
        if q_data.get("knowledge_point"):
            kp_result = await db.execute(
                select(KnowledgePoint).where(
                    KnowledgePoint.subject_id == body.subject_id,
                    KnowledgePoint.name.like(f"%{q_data['knowledge_point']}%")
                )
            )
            kp = kp_result.scalar_one_or_none()
            if kp:
                kp_id = kp.id

        q = Question(
            id=str(uuid.uuid4()),
            subject_id=body.subject_id,
            knowledge_point_id=kp_id,
            type=q_data["type"],
            difficulty=q_data["difficulty"],
            content=q_data["content"],
            options=q_data.get("options"),
            answer=q_data["answer"],
            analysis=q_data.get("analysis"),
            source=q_data.get("source", "AI生成"),
            year=q_data.get("year"),
        )
        db.add(q)
        created.append(q)

    await db.commit()

    return {
        "generated": len(created),
        "questions": [
            {
                "id": q.id,
                "type": q.type,
                "content": q.content,
                "answer": q.answer,
                "analysis": q.analysis,
            }
            for q in created
        ],
    }


# ── Excel / CSV 批量导入题库 ─────────────────────────────────────────────────

_TYPE_ALIASES = {
    "single_choice": "single_choice", "single": "single_choice",
    "单选": "single_choice", "单选题": "single_choice", "单项选择题": "single_choice",
    "multiple_choice": "multiple_choice", "multiple": "multiple_choice",
    "多选": "multiple_choice", "多选题": "multiple_choice", "多项选择题": "multiple_choice",
    "true_false": "true_false", "truefalse": "true_false", "tf": "true_false",
    "判断": "true_false", "判断题": "true_false", "是非题": "true_false",
    "blank": "blank", "填空": "blank", "填空题": "blank",
    "short_answer": "short_answer", "short": "short_answer",
    "简答": "short_answer", "简答题": "short_answer",
    "essay": "essay", "论述": "essay", "论述题": "essay", "问答": "essay", "问答题": "essay",
}
_DIFF_ALIASES = {
    "easy": "easy", "简单": "easy", "易": "easy",
    "medium": "medium", "中等": "medium", "中": "medium",
    "hard": "hard", "困难": "hard", "难": "hard",
}
_COLUMN_ALIASES = {
    "subject_code": ["subject_code", "科目代码", "科目编码", "subject", "科目", "学科"],
    "type": ["type", "题型"],
    "difficulty": ["difficulty", "难度"],
    "content": ["content", "题干", "题目", "题目内容"],
    "option_a": ["option_a", "选项a", "选项A", "选项一", "选项1", "A"],
    "option_b": ["option_b", "选项b", "选项B", "选项二", "选项2", "B"],
    "option_c": ["option_c", "选项c", "选项C", "选项三", "选项3", "C"],
    "option_d": ["option_d", "选项d", "选项D", "选项四", "选项4", "D"],
    "option_e": ["option_e", "选项e", "选项E", "选项五", "选项5", "E"],
    "answer": ["answer", "答案", "正确选项", "参考答案"],
    "analysis": ["analysis", "解析", "答案解析", "解答"],
    "source": ["source", "来源", "出处"],
    "year": ["year", "年份", "年"],
    "knowledge_point": ["knowledge_point", "知识点", "考点"],
}
_HEADER_TO_FIELD = {}
for _field, _aliases in _COLUMN_ALIASES.items():
    for _a in _aliases:
        _HEADER_TO_FIELD[_a.strip().lower()] = _field
_OPTION_KEYS = ["option_a", "option_b", "option_c", "option_d", "option_e"]
_OPTION_LETTERS = {"option_a": "A", "option_b": "B", "option_c": "C", "option_d": "D", "option_e": "E"}


def _read_rows(file_bytes: bytes, filename: str):
    if filename and filename.lower().endswith(".csv"):
        text = file_bytes.decode("utf-8-sig", errors="ignore")
        rows = [r for r in _csv.reader(io.StringIO(text))]
    else:
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
    if not rows:
        return [], []
    header = [(str(h).strip() if h is not None else "") for h in rows[0]]
    data = []
    for r in rows[1:]:
        if r is None:
            continue
        if all(c is None or str(c).strip() == "" for c in r):
            continue
        row = {}
        for idx, h in enumerate(header):
            if idx < len(r):
                val = r[idx]
                row[h] = "" if val is None else str(val)
        data.append(row)
    return header, data


def _map_row(row: dict) -> dict:
    mapped = {}
    for h, val in row.items():
        field = _HEADER_TO_FIELD.get(str(h).strip().lower())
        if field:
            mapped[field] = val
    return mapped


async def _resolve_subject(db, code_or_name: str):
    code = (code_or_name or "").strip().lower()
    if not code:
        return None
    res = await db.execute(select(Subject))
    subs = res.scalars().all()
    for s in subs:
        if s.code.lower() == code:
            return s
    for s in subs:
        if s.name and s.name.strip().lower() == code:
            return s
    return None


async def _resolve_kp(db, subject_id: str, name: str) -> object:
    name = (name or "").strip()
    if not name:
        return None
    res = await db.execute(
        select(KnowledgePoint).where(KnowledgePoint.subject_id == subject_id)
    )
    for kp in res.scalars().all():
        if kp.name and kp.name.strip() == name:
            return kp
    return None


async def _parse_row(db, m: dict):
    errors = []
    code = (m.get("subject_code") or "").strip()
    subj = await _resolve_subject(db, code) if code else None
    if not subj:
        errors.append("科目不存在: %r" % code)
    raw_type = (m.get("type") or "").strip()
    qtype = _TYPE_ALIASES.get(raw_type.lower())
    if not qtype:
        errors.append("题型无效: %r" % raw_type)
    raw_diff = (m.get("difficulty") or "medium").strip()
    qdiff = _DIFF_ALIASES.get(raw_diff.lower())
    if not qdiff:
        errors.append("难度无效: %r（已按 medium 处理）" % raw_diff)
        qdiff = "medium"
    content = (m.get("content") or "").strip()
    if not content:
        errors.append("题干不能为空")
    answer = (m.get("answer") or "").strip()
    if not answer:
        errors.append("答案不能为空")
    options = {}
    for f in _OPTION_KEYS:
        v = (m.get(f) or "").strip()
        if v:
            options[_OPTION_LETTERS[f]] = v
    options = options or None
    kp_name = (m.get("knowledge_point") or "").strip()
    kp = await _resolve_kp(db, subj.id, kp_name) if (subj and kp_name) else None
    year_str = (m.get("year") or "").strip()
    year = None
    if year_str:
        try:
            year = int(year_str)
        except ValueError:
            errors.append("年份无效: %r" % year_str)
    analysis = (m.get("analysis") or "").strip() or None
    source = (m.get("source") or "").strip() or None
    if errors:
        return None, "; ".join(errors)
    return {
        "subject_id": subj.id,
        "knowledge_point_id": kp.id if kp else None,
        "type": qtype,
        "difficulty": qdiff,
        "content": content,
        "options": options,
        "answer": answer,
        "analysis": analysis,
        "source": source,
        "year": year,
    }, None


@router.post("/questions/preview")
async def preview_questions_excel(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Excel/CSV 导入预览（不入库）。"""
    require_admin(current_user)
    try:
        data = await file.read()
        _, raw_rows = _read_rows(data, file.filename or "")
    except Exception as e:
        raise HTTPException(status_code=400, detail="无法解析文件: %s" % str(e))
    out = []
    for i, row in enumerate(raw_rows, start=2):
        m = _map_row(row)
        q, err = await _parse_row(db, m)
        parsed = {
            "subject_code": (m.get("subject_code") or "").strip(),
            "type": (m.get("type") or "").strip(),
            "difficulty": (m.get("difficulty") or "").strip(),
            "content": (m.get("content") or "").strip(),
            "option_a": (m.get("option_a") or "").strip(),
            "option_b": (m.get("option_b") or "").strip(),
            "option_c": (m.get("option_c") or "").strip(),
            "option_d": (m.get("option_d") or "").strip(),
            "option_e": (m.get("option_e") or "").strip(),
            "answer": (m.get("answer") or "").strip(),
            "analysis": (m.get("analysis") or "").strip(),
            "source": (m.get("source") or "").strip(),
            "year": (m.get("year") or "").strip(),
            "knowledge_point": (m.get("knowledge_point") or "").strip(),
            "_valid": "true" if q else "false",
            "_error": err or "",
        }
        out.append({"row_num": i, "parsed": parsed})
    return {"rows": out, "total_rows": len(out)}


@router.post("/questions/import")
async def import_questions_excel(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Excel/CSV 批量导入题目（入库）。"""
    require_admin(current_user)
    try:
        data = await file.read()
        _, raw_rows = _read_rows(data, file.filename or "")
    except Exception as e:
        raise HTTPException(status_code=400, detail="无法解析文件: %s" % str(e))
    created = 0
    skipped = 0
    errors = []
    questions = []
    for i, row in enumerate(raw_rows, start=2):
        m = _map_row(row)
        q, err = await _parse_row(db, m)
        if not q:
            skipped += 1
            errors.append({"row": i, "message": err or "解析失败"})
            continue
        questions.append(Question(id=str(uuid.uuid4()), **q))
    if questions:
        db.add_all(questions)
        try:
            await db.commit()
            created = len(questions)
        except Exception as e:
            await db.rollback()
            raise HTTPException(status_code=500, detail="导入失败: %s" % str(e))
    return {"created": created, "updated": 0, "skipped": skipped, "errors": errors, "total": len(raw_rows)}


@router.get("/questions/template")
async def download_questions_template(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """下载 Excel 导入模板。"""
    require_admin(current_user)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "题目导入"
    headers = [
        "subject_code", "type", "difficulty", "content",
        "option_a", "option_b", "option_c", "option_d", "option_e",
        "answer", "analysis", "source", "year", "knowledge_point",
    ]
    ws.append(headers)
    ws.append([
        "political_2024", "single_choice", "medium",
        "示例：马克思主义哲学的根本特征是？",
        "实践性", "科学性", "革命性", "人民性", "",
        "A", "本题考查马克思主义哲学特征", "考研真题", "2024", "哲学基本问题",
    ])
    widths = [16, 16, 12, 40, 14, 14, 14, 14, 14, 10, 30, 14, 8, 16]
    for idx, w in enumerate(widths, start=1):
        ws.column_dimensions[openpyxl.utils.get_column_letter(idx)].width = w
    stream = io.BytesIO()
    wb.save(stream)
    stream.seek(0)
    return StreamingResponse(
        stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=import_template.xlsx"},
    )


# ── 用户 CRUD ──────────────────────────────────────────────────────────────
class UserCreateAdmin(BaseModel):
    email: str
    password: str
    nickname: Optional[str] = None
    role: str = "student"


class UserUpdateAdmin(BaseModel):
    role: Optional[str] = None
    is_active: Optional[bool] = None


@router.post("/users")
async def admin_create_user(
    body: UserCreateAdmin,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    """Create a user (ADMIN only)."""
    require_admin(current_user)
    if body.role not in (UserRole.ADMIN.value, UserRole.STUDENT.value):
        raise HTTPException(status_code=400, detail="Invalid role")
    existing = await db.execute(select(User).where(User.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")
    try:
        user = User(
            email=body.email,
            password=get_password_hash(body.password),
            nickname=body.nickname,
            role=UserRole(body.role),
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return {"id": user.id, "email": user.email, "role": user.role.value, "is_active": user.is_active}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Failed to create user: %s" % str(e))


@router.patch("/users/{user_id}")
async def admin_update_user(
    user_id: str,
    body: UserUpdateAdmin,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if body.role is not None:
        if body.role not in (UserRole.ADMIN.value, UserRole.STUDENT.value):
            raise HTTPException(status_code=400, detail="Invalid role")
        user.role = UserRole(body.role)
    if body.is_active is not None:
        user.is_active = body.is_active
    try:
        await db.commit()
        return {"id": user.id, "email": user.email, "role": user.role.value, "is_active": user.is_active}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update user: %s" % str(e))


@router.delete("/users/{user_id}")
async def admin_delete_user(
    user_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete yourself")
    res = await db.execute(select(User).where(User.id == user_id))
    user = res.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    await db.delete(user)
    await db.commit()
    return {"deleted": user_id}


# ── 科目 CRUD (更新/删除) ──────────────────────────────────────────────────
class SubjectUpdateAdmin(BaseModel):
    name: Optional[str] = None
    code: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    year: Optional[int] = None
    is_active: Optional[bool] = None
    total_score: Optional[int] = None
    pass_score: Optional[int] = None
    weight: Optional[float] = None


@router.patch("/subjects/{subject_id}")
async def admin_update_subject(
    subject_id: str,
    body: SubjectUpdateAdmin,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    res = await db.execute(select(Subject).where(Subject.id == subject_id))
    subj = res.scalar_one_or_none()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found")
    if body.code is not None and body.code != subj.code:
        dup = await db.execute(select(Subject).where(Subject.code == body.code, Subject.id != subject_id))
        if dup.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="Subject code already exists")
        subj.code = body.code
    if body.category is not None:
        try:
            subj.category = SubjectCategory(body.category)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid category. Valid: %s" % str([c.value for c in SubjectCategory]))
    for f in ("name", "description", "year", "is_active", "total_score", "pass_score", "weight"):
        v = getattr(body, f)
        if v is not None:
            setattr(subj, f, v)
    try:
        await db.commit()
        await db.refresh(subj)
        return {"id": subj.id, "name": subj.name, "code": subj.code, "category": subj.category.value,
                "year": subj.year, "total_score": subj.total_score, "pass_score": subj.pass_score,
                "is_active": subj.is_active, "weight": subj.weight}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update subject: %s" % str(e))


@router.delete("/subjects/{subject_id}")
async def admin_delete_subject(
    subject_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    res = await db.execute(select(Subject).where(Subject.id == subject_id))
    subj = res.scalar_one_or_none()
    if not subj:
        raise HTTPException(status_code=404, detail="Subject not found")
    await db.delete(subj)
    await db.commit()
    return {"deleted": subject_id}


# ── 题目 CRUD (更新/删除) ──────────────────────────────────────────────────
class QuestionUpdateAdmin(BaseModel):
    subject_id: Optional[str] = None
    type: Optional[str] = None
    difficulty: Optional[str] = None
    content: Optional[str] = None
    options: Optional[Any] = None
    answer: Optional[str] = None
    analysis: Optional[str] = None
    knowledge_point_id: Optional[str] = None
    source: Optional[str] = None
    year: Optional[int] = None
    is_active: Optional[bool] = None


@router.patch("/questions/{question_id}")
async def admin_update_question(
    question_id: str,
    body: QuestionUpdateAdmin,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    res = await db.execute(select(Question).where(Question.id == question_id))
    q = res.scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    if body.subject_id is not None:
        sres = await db.execute(select(Subject).where(Subject.id == body.subject_id))
        if not sres.scalar_one_or_none():
            raise HTTPException(status_code=404, detail="Subject not found")
        q.subject_id = body.subject_id
    if body.type is not None:
        if body.type not in [t.value for t in QuestionType]:
            raise HTTPException(status_code=400, detail="Invalid type")
        q.type = body.type
    if body.difficulty is not None:
        if body.difficulty not in [d.value for d in Difficulty]:
            raise HTTPException(status_code=400, detail="Invalid difficulty")
        q.difficulty = body.difficulty
    for f in ("content", "options", "answer", "analysis", "knowledge_point_id", "source", "year", "is_active"):
        v = getattr(body, f)
        if v is not None:
            setattr(q, f, v)
    try:
        await db.commit()
        await db.refresh(q)
        return _serialize_question(q)
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail="Failed to update question: %s" % str(e))


@router.delete("/questions/{question_id}")
async def admin_delete_question(
    question_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    require_admin(current_user)
    res = await db.execute(select(Question).where(Question.id == question_id))
    q = res.scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=404, detail="Question not found")
    await db.delete(q)
    await db.commit()
    return {"deleted": question_id}

