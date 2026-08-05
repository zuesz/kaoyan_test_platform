from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List, Optional
from uuid import UUID
import random
import time

from app.core.database import get_db
from app.models.user import User
from app.models.question import Question, QuestionType, Difficulty
from app.schemas.question import (
    QuestionCreate,
    QuestionResponse,
    QuestionDetailResponse,
    QuestionListResponse,
)
from app.api.deps import get_current_user

router = APIRouter(prefix="/questions", tags=["题目"])

@router.get("/", response_model=QuestionListResponse)
async def list_questions(
    subject_id: Optional[str] = None,
    knowledge_point_id: Optional[str] = None,
    difficulty: Optional[str] = None,
    question_type: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    """"""获取题目列表分页"""""""""query = select(Question)
    
    # 筛选条件
    if subject_id:
        query = query.where(Question.subject_id == UUID(subject_id))
    
    if difficulty:
        query = query.where(Question.difficulty == Difficulty(difficulty))
    
    if question_type:
        query = query.where(Question.type == QuestionType(question_type))
    
    # 计算总数
    count_query = select(func.count()).select_from(query.subquery())
    total_result = await db.execute(count_query)
    total = total_result.scalar()
    
    # 分页
    offset = (page - 1) * page_size
    query = query.offset(offset).limit(page_size).order_by(Question.created_at.desc())
    
    result = await db.execute(query)
    questions = result.scalars().all()
    
    return QuestionListResponse(
        items=[QuestionResponse.model_validate(q) for q in questions],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=(total + page_size - 1) // page_size
    )

@router.get(""""/{question_id}", response_model=QuestionDetailResponse)
async def get_question(
    question_id: str,
    db: AsyncSession = Depends(get_db)
):
    """"""获取题目详情含答案"""""""""result = await db.execute(select(Question).where(Question.id == UUID(question_id)))
    question = result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""题目不存在"""")
    
    return QuestionDetailResponse.model_validate(question)

@router.post(""""/", response_model=QuestionResponse, status_code=status.HTTP_201_CREATED)
async def create_question(
    question_create: QuestionCreate,
    db: AsyncSession = Depends(get_db)
):
    """"""创建题目管理员"""""""""question = Question(
        subject_id=question_create.subject_id,
        type=QuestionType(question_create.type),
        stem=question_create.stem,
        stem_media=question_create.stem_media or [],
        options=question_create.options or [],
        correct_answer=question_create.correct_answer,
        analysis=question_create.analysis,
        knowledge_point_ids=question_create.knowledge_point_ids or [],
        difficulty=Difficulty(question_create.difficulty),
        score=question_create.score,
        source=question_create.source,
        year=question_create.year,
    )
    
    db.add(question)
    await db.commit()
    await db.refresh(question)
    
    return QuestionResponse.model_validate(question)

@router.post(""""/random", response_model=List[QuestionResponse])
async def get_random_questions(
    subject_id: str,
    count: int = Query(20, ge=5, le=100),
    difficulty: Optional[str] = None,
    knowledge_point_ids: Optional[List[str]] = None,
    shuffle: bool = True,
    seed: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    """"""获取随机题目用于测试"""""""""query = select(Question).where(Question.subject_id == UUID(subject_id))
    
    if difficulty:
        query = query.where(Question.difficulty == Difficulty(difficulty))
    
    if knowledge_point_ids:
        # 知识点筛选简化版实际需要 JSONB 查询
        pass
    
    result = await db.execute(query)
    all_questions = result.scalars().all()
    
    if len(all_questions) < count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f""""题目数量不足仅 {len(all_questions)} 道题"""")
    
    # 随机选择
    if shuffle:
        random.seed(seed or f""""{time.time()}")
        selected = random.sample(all_questions, count)
    else:
        selected = all_questions[:count]
    
    return [QuestionResponse.model_validate(q) for q in selected]
