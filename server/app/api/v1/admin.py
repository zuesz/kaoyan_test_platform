"""Admin API endpoints for platform management."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import Optional
import uuid

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User, UserRole
from app.models.subject import Subject, SubjectCategory
from app.models.question import Question, QuestionType, Difficulty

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
    name: str,
    code: str,
    category: str,
    year: int,
    total_score: int = 100,
    pass_score: int = 60,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new subject (ADMIN only)."""
    require_admin(current_user)

    # Validate category
    try:
        cat_enum = SubjectCategory(category)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid category. Valid values: {[c.value for c in SubjectCategory]}"
        )

    # Check duplicate code
    existing = await db.execute(select(Subject).where(Subject.code == code))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Subject code already exists")

    try:
        subject = Subject(
            id=str(uuid.uuid4()),
            name=name,
            code=code,
            category=cat_enum,
            year=year,
            total_score=total_score,
            pass_score=pass_score,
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
            "created_at": subject.created_at.isoformat(),
        }
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create subject: {str(e)}")


# ── Questions ─────────────────────────────────────────────────────────────────

@router.post("/questions")
async def create_question(
    subject_id: str,
    type: str,
    difficulty: str,
    content: str,
    answer: str,
    options: Optional[list] = None,
    analysis: Optional[str] = None,
    knowledge_point_id: Optional[str] = None,
    source: Optional[str] = None,
    year: Optional[int] = None,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new question (ADMIN only)."""
    require_admin(current_user)

    # Validate subject exists
    subj_result = await db.execute(select(Subject).where(Subject.id == subject_id))
    if not subj_result.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Subject not found")

    # Validate type and difficulty
    valid_types = [t.value for t in QuestionType]
    valid_diffs = [d.value for d in Difficulty]
    if type not in valid_types:
        raise HTTPException(status_code=400, detail=f"Invalid type. Valid: {valid_types}")
    if difficulty not in valid_diffs:
        raise HTTPException(status_code=400, detail=f"Invalid difficulty. Valid: {valid_diffs}")

    try:
        question = Question(
            id=str(uuid.uuid4()),
            subject_id=subject_id,
            knowledge_point_id=knowledge_point_id,
            type=type,
            difficulty=difficulty,
            content=content,
            options=options,
            answer=answer,
            analysis=analysis,
            source=source,
            year=year,
        )
        db.add(question)
        await db.commit()
        await db.refresh(question)

        return {
            "id": question.id,
            "subject_id": question.subject_id,
            "type": question.type,
            "difficulty": question.difficulty,
            "content": question.content[:50] + "..." if len(question.content) > 50 else question.content,
            "created_at": question.created_at.isoformat(),
        }
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to create question: {str(e)}")


# ── Seed Questions ────────────────────────────────────────────────────────────

@router.post("/seed-questions")
async def seed_questions(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Seed 3-5 test questions for development (ADMIN only)."""
    require_admin(current_user)

    # Find first subject
    subj_result = await db.execute(select(Subject).limit(1))
    subject = subj_result.scalar_one_or_none()
    if not subject:
        return {"created": 0, "message": "No subject found, skipping seed"}

    seed_data = [
        {
            "type": "single_choice",
            "difficulty": "easy",
            "content": "计算机系统中，CPU的中文含义是？",
            "options": [
                {"key": "A", "text": "中央处理器"},
                {"key": "B", "text": "图形处理器"},
                {"key": "C", "text": "数字信号处理器"},
                {"key": "D", "text": "嵌入式处理器"},
            ],
            "answer": "A",
            "analysis": "CPU = Central Processing Unit，即中央处理器，是计算机的核心部件。",
            "source": "计算机基础题库",
            "year": 2024,
        },
        {
            "type": "single_choice",
            "difficulty": "medium",
            "content": "关于进程与线程的区别，以下说法错误的是？",
            "options": [
                {"key": "A", "text": "进程是资源分配的最小单位"},
                {"key": "B", "text": "线程是CPU调度的最小单位"},
                {"key": "C", "text": "同一进程内的线程共享进程的地址空间"},
                {"key": "D", "text": "进程间不能通信"},
            ],
            "answer": "D",
            "analysis": "进程间可以通过管道、消息队列、共享内存等方式通信，D选项错误。",
            "source": "操作系统题库",
            "year": 2024,
        },
        {
            "type": "true_false",
            "difficulty": "easy",
            "content": "TCP协议是面向连接的可靠传输协议。",
            "options": None,
            "answer": "True",
            "analysis": "TCP提供面向连接、可靠、有序的字节流服务。",
            "source": "计算机网络题库",
            "year": 2023,
        },
        {
            "type": "single_choice",
            "difficulty": "hard",
            "content": "在MySQL的InnoDB存储引擎中，以下哪种索引数据结构支持范围查询且最节省空间？",
            "options": [
                {"key": "A", "text": "哈希索引"},
                {"key": "B", "text": "B+树索引"},
                {"key": "C", "text": "全文索引"},
                {"key": "D", "text": "R树索引"},
            ],
            "answer": "B",
            "analysis": "B+树索引是InnoDB的默认索引类型，非叶子节点不存储数据，所有数据都在叶子节点，适合范围查询且空间效率高。",
            "source": "数据库原理题库",
            "year": 2024,
        },
        {
            "type": "multiple_choice",
            "difficulty": "medium",
            "content": "以下哪些属于HTTP请求方法？",
            "options": [
                {"key": "A", "text": "GET"},
                {"key": "B", "text": "POST"},
                {"key": "C", "text": "PUT"},
                {"key": "D", "text": "DROP"},
            ],
            "answer": "A,B,C",
            "analysis": "HTTP常用方法包括GET、POST、PUT、DELETE等，DROP不是标准HTTP方法。",
            "source": "计算机网络题库",
            "year": 2023,
        },
    ]

    created = 0
    try:
        for item in seed_data:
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

        await db.commit()
        return {"created": created, "message": f"Successfully created {created} test questions under subject '{subject.name}'"}
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Seed failed: {str(e)}")
