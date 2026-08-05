"""Question management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.question import Question, KnowledgePoint
from app.schemas.question import QuestionCreate, QuestionResponse, KnowledgePointCreate, KnowledgePointResponse
from typing import List, Optional

router = APIRouter(prefix="/questions", tags=["Questions"])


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
        type=question_data.type,
        difficulty=question_data.difficulty,
        content=question_data.content,
        options=question_data.options,
        answer=question_data.answer,
        analysis=question_data.analysis,
        point_value=question_data.point_value,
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
