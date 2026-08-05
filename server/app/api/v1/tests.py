"""Test session management API endpoints."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.test import TestSession, TestAnswer, TestStatus, AnswerType
from app.schemas.test import TestSessionCreate, TestSessionResponse, TestAnswerCreate, TestAnswerResponse
from typing import List

router = APIRouter(prefix="/tests", tags=["Tests"])


@router.post("/sessions", response_model=TestSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_test_session(
    test_data: TestSessionCreate,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Create a new test session."""
    new_session = TestSession(
        user_id=str(current_user.id),
        mode=test_data.mode,
        subject_ids=test_data.subject_ids,
        question_count=test_data.question_count,
        time_limit=test_data.time_limit
    )

    db.add(new_session)
    await db.commit()
    await db.refresh(new_session)

    return new_session


@router.get("/sessions", response_model=List[TestSessionResponse])
async def list_test_sessions(
    skip: int = 0,
    limit: int = 20,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """List current user's test sessions."""
    result = await db.execute(
        select(TestSession)
        .where(TestSession.user_id == str(current_user.id))
        .order_by(TestSession.created_at.desc())
        .offset(skip)
        .limit(limit)
    )
    sessions = result.scalars().all()

    return sessions


@router.get("/sessions/{session_id}", response_model=TestSessionResponse)
async def get_test_session(
    session_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get test session by ID."""
    result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == str(current_user.id)
        )
    )
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found"
        )

    return session


@router.post("/sessions/{session_id}/submit", response_model=TestSessionResponse)
async def submit_test_session(
    session_id: str,
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Submit/complete a test session."""
    result = await db.execute(
        select(TestSession).where(
            TestSession.id == session_id,
            TestSession.user_id == str(current_user.id)
        )
    )
    session = result.scalar_one_or_none()

    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Test session not found"
        )

    session.status = TestStatus.COMPLETED
    session.completed_at = datetime.utcnow()

    await db.commit()
    await db.refresh(session)

    return session
