"""Question management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.question import Question
from app.models.subject import KnowledgePoint
from app.schemas.question import QuestionCreate, QuestionResponse, KnowledgePointCreate, KnowledgePointResponse
from typing import List, Optional

router = APIRouter(prefix="/questions", tags=["Questions"])


@router.get("/random", response_model=List[QuestionResponse])
async def get_random_questions(
    subject_id: Optional[str] = None,
    difficulty: Optional[str] = None,
    count: int = 5,
    db: AsyncSession = Depends(get_db)
):
    """Get random questions, optionally filtered by subject and difficulty."""
    query = select(Question).where(Question.is_active == True)
    if subject_id:
        query = query.where(Question.subject_id == subject_id)
    if difficulty:
        query = query.where(Question.difficulty == difficulty)
    # Works on both SQLite and PostgreSQL
    query = query.order_by(func.random()).limit(count)
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/count")
async def count_questions(
    subject_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """Count questions, optionally filtered by subject. Public endpoint (guest-friendly)."""
    query = select(func.count()).select_from(Question).where(Question.is_active == True)
    if subject_id:
        query = query.where(Question.subject_id == subject_id)
    result = await db.execute(query)
    return {"count": result.scalar() or 0}


@router.get("/stats")
async def get_question_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get question statistics for the current user."""
    from sqlalchemy import func, case
    result = await db.execute(select(Question))
    questions = result.scalars().all()
    total = len(questions)
    by_difficulty = {"easy": 0, "medium": 0, "hard": 0}
    mastered = 0
    for q in questions:
        d = q.difficulty or "medium"
        if d in by_difficulty:
            by_difficulty[d] += 1
        if q.is_master:
            mastered += 1
    return {"total": total, "by_difficulty": by_difficulty, "mastered": mastered}


@router.get("/knowledge-points/stats")
async def get_knowledge_point_stats(
    subject_id: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """Get statistics per knowledge point."""
    from sqlalchemy import func, case
    result = await db.execute(select(KnowledgePoint))
    kps = result.scalars().all()
    stats = []
    for kp in kps:
        if subject_id and kp.subject_id != subject_id:
            continue
        kp_result = await db.execute(
            select(Question).where(Question.knowledge_point_id == kp.id)
        )
        q_list = kp_result.scalars().all()
        q_count = len(q_list)
        mastered = sum(1 for q in q_list if q.is_master)
        mastery_rate = (mastered / q_count * 100) if q_count > 0 else 0.0
        stats.append({
            "id": kp.id,
            "name": kp.name,
            "question_count": q_count,
            "mastery_rate": round(mastery_rate, 1)
        })
    return stats


@router.get("", response_model=List[QuestionResponse])
async def list_questions(
    subject_id: Optional[str] = None,
    knowledge_point_id: Optional[str] = None,
    difficulty: Optional[str] = None,
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    """List questions with optional filters."""
    query = select(Question)

    if subject_id:
        query = query.where(Question.subject_id == subject_id)
    if knowledge_point_id:
        query = query.where(Question.knowledge_point_id == knowledge_point_id)
    if difficulty:
        query = query.where(Question.difficulty == difficulty)

    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    questions = result.scalars().all()

    return questions


@router.get("/{question_id}", response_model=QuestionResponse)
async def get_question(
    question_id: str,
    db: AsyncSession = Depends(get_db)
):
    """Get question by ID."""
    result = await db.execute(select(Question).where(Question.id == question_id))
    question = result.scalar_one_or_none()

    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Question not found"
        )

    return question


@router.post("", response_model=QuestionResponse, status_code=status.HTTP_201_CREATED)
async def create_question(
    question_data: QuestionCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new question."""
    new_question = Question(
        subject_id=question_data.subject_id,
        knowledge_point_id=question_data.knowledge_point_id,
        type=question_data.question_type,
        difficulty=question_data.difficulty,
        content=question_data.content,
        options=question_data.options,
        answer=question_data.correct_answer,
        analysis=question_data.analysis,
        source=question_data.source,
        year=question_data.year
    )

    db.add(new_question)
    await db.commit()
    await db.refresh(new_question)

    return new_question


@router.get("/knowledge-points/", response_model=List[KnowledgePointResponse])
async def list_knowledge_points(
    subject_id: str = Query(..., description="Subject ID"),
    parent_id: Optional[str] = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db)
):
    """List knowledge points for a subject."""
    query = select(KnowledgePoint).where(KnowledgePoint.subject_id == subject_id)

    if parent_id:
        query = query.where(KnowledgePoint.parent_id == parent_id)
    else:
        query = query.where(KnowledgePoint.parent_id == None)

    query = query.offset(skip).limit(limit)
    result = await db.execute(query)
    points = result.scalars().all()

    return points


@router.post("/knowledge-points", response_model=KnowledgePointResponse, status_code=status.HTTP_201_CREATED)
async def create_knowledge_point(
    kp_data: KnowledgePointCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new knowledge point."""
    new_kp = KnowledgePoint(
        subject_id=kp_data.subject_id,
        parent_id=kp_data.parent_id,
        code=kp_data.code,
        name=kp_data.name,
        level=kp_data.level,
        weight=kp_data.weight,
        description=kp_data.description
    )

    db.add(new_kp)
    await db.commit()
    await db.refresh(new_kp)

    return new_kp
