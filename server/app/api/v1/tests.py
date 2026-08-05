from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
from uuid import UUID
from datetime import datetime
import random
import time

from app.core.database import get_db
from app.models.user import User
from app.models.question import Question
from app.models.test import TestSession, TestAnswer, TestMode, TestStatus, AnswerType
from app.schemas.test import (
    TestSessionStart,
    TestAnswerSubmit,
    TestSessionSubmit,
    TestSessionResponse,
    TestSessionDetailResponse,
    TestSessionListResponse,
)
from app.api.deps import get_current_user

router = APIRouter(prefix="/tests", tags=["测试"])

@router.post("/sessions/start", response_model=TestSessionResponse, status_code=status.HTTP_201_CREATED)
async def start_test_session(
    session_start: TestSessionStart,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""开始测试"""""""""# 获取题目
    query = select(Question).where(Question.subject_id == session_start.subject_id)
    result = await db.execute(query)
    all_questions = result.scalars().all()
    
    if len(all_questions) < session_start.question_count:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f""""题目数量不足仅 {len(all_questions)} 道题"""")
    
    # 随机选择题目
    shuffle_seed = f""""{current_user.id}{time.time()}""""if session_start.shuffle else None
    if session_start.shuffle:
        random.seed(shuffle_seed)
        selected_questions = random.sample(all_questions, session_start.question_count)
    else:
        selected_questions = all_questions[:session_start.question_count]
    
    # 创建测试会话
    session = TestSession(
        user_id=current_user.id,
        subject_id=session_start.subject_id,
        mode=TestMode(session_start.mode),
        question_count=session_start.question_count,
        shuffle_seed=shuffle_seed,
        question_ids=[str(q.id) for q in selected_questions],
        max_score=sum(q.score for q in selected_questions),
    )
    
    db.add(session)
    await db.commit()
    await db.refresh(session)
    
    return TestSessionResponse.model_validate(session)

@router.get(""""/sessions/{session_id}", response_model=TestSessionDetailResponse)
async def get_test_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""获取测试会话详情"""""""""result = await db.execute(
        select(TestSession).where(TestSession.id == UUID(session_id))
    )
    session = result.scalar_one_or_none()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""测试会话不存在"""")
    
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=""""无权访问此测试会话"""")
    
    # 获取答案列表
    answers_result = await db.execute(
        select(TestAnswer).where(TestAnswer.session_id == session.id)
    )
    answers = answers_result.scalars().all()
    
    return TestSessionDetailResponse(
        **TestSessionResponse.model_validate(session).model_dump(),
        question_ids=session.question_ids,
        answers=[],
    )

@router.post(""""/sessions/{session_id}/answer", status_code=status.HTTP_201_CREATED)
async def submit_single_answer(
    session_id: str,
    answer_submit: TestAnswerSubmit,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""提交单题答案"""""""""# 获取测试会话
    result = await db.execute(
        select(TestSession).where(TestSession.id == UUID(session_id))
    )
    session = result.scalar_one_or_none()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""测试会话不存在"""")
    
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=""""无权访问此测试会话"""")
    
    if session.status != TestStatus.IN_PROGRESS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=""""测试会话已结束"""")
    
    # 获取题目
    question_result = await db.execute(
        select(Question).where(Question.id == UUID(answer_submit.question_id))
    )
    question = question_result.scalar_one_or_none()
    
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""题目不存在"""")
    
    # 判断答案是否正确简化版
    is_correct = False
    score = 0.0
    
    if question.type.value in [""""choice", "true_false"]:
        correct = question.correct_answer.strip().upper()
        submitted = "".join(answer_submit.selected_options or []).strip().upper()
        is_correct = correct == submitted
        score = question.score if is_correct else 0
    elif question.type.value == "multi_choice":
        correct = set(question.correct_answer.strip().upper().split(","))
        submitted = set((answer_submit.selected_options or []))
        is_correct = correct == submitted
        score = question.score if is_correct else 0
    
    # 创建答案记录
    answer = TestAnswer(
        session_id=session.id,
        question_id=question.id,
        answer_type=AnswerType(answer_submit.answer_type),
        selected_options=answer_submit.selected_options or [],
        text_content=answer_submit.text_content,
        is_correct=is_correct,
        score=score,
        max_score=question.score,
        time_spent=answer_submit.time_spent,
    )
    
    db.add(answer)
    await db.commit()
    
    return {"success": True, "is_correct": is_correct, "score": score}

@router.post("/sessions/{session_id}/submit", response_model=TestSessionResponse)
async def submit_test_session(
    session_id: str,
    submit_data: TestSessionSubmit,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""提交整个测试"""""""""# 获取测试会话
    result = await db.execute(
        select(TestSession).where(TestSession.id == UUID(session_id))
    )
    session = result.scalar_one_or_none()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=""""测试会话不存在"""")
    
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=""""无权访问此测试会话"""")
    
    # 更新会话状态
    session.status = TestStatus.SUBMITTED
    session.submitted_at = datetime.utcnow()
    session.duration = int((session.submitted_at - session.started_at).total_seconds())
    
    # 计算总分
    answers_result = await db.execute(
        select(TestAnswer).where(TestAnswer.session_id == session.id)
    )
    answers = answers_result.scalars().all()
    
    session.total_score = sum(a.score for a in answers)
    session.accuracy = session.total_score / session.max_score if session.max_score > 0 else 0
    
    await db.commit()
    await db.refresh(session)
    
    return TestSessionResponse.model_validate(session)

@router.get(""""/sessions/", response_model=TestSessionListResponse)
async def list_test_sessions(
    page: int = 1,
    page_size: int = 20,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """"""获取测试历史""""""
    # 计算总数
    count_result = await db.execute(
        select(TestSession).where(TestSession.user_id == current_user.id)
    )
    total = len(count_result.scalars().all())
    
    # 分页查询
    offset = (page - 1) * page_size
    result = await db.execute(
        select(TestSession)
        .where(TestSession.user_id == current_user.id)
        .order_by(TestSession.created_at.desc())
        .offset(offset)
        .limit(page_size)
    )
    sessions = result.scalars().all()
    
    return TestSessionListResponse(
        items=[TestSessionResponse.model_validate(s) for s in sessions],
        total=total,
        page=page,
        page_size=page_size,
    )
