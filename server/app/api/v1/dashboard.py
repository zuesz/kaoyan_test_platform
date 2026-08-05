"""Dashboard API endpoints."""
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_active_user
from app.models.user import User
from app.models.test import TestSession
from app.models.question import Question
from app.models.error_question import ErrorQuestion

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/stats")
async def get_dashboard_stats(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get dashboard statistics for current user."""
    user_id = str(current_user.id)

    # Count test sessions
    result = await db.execute(
        select(func.count(TestSession.id)).where(TestSession.user_id == user_id)
    )
    total_tests = result.scalar() or 0

    # Count completed tests
    result = await db.execute(
        select(func.count(TestSession.id)).where(
            TestSession.user_id == user_id,
            TestSession.status == "completed"
        )
    )
    completed_tests = result.scalar() or 0

    # Count error questions
    result = await db.execute(
        select(func.count(ErrorQuestion.id)).where(ErrorQuestion.user_id == user_id)
    )
    error_questions = result.scalar() or 0

    return {
        "total_tests": total_tests,
        "completed_tests": completed_tests,
        "error_questions": error_questions,
        "total_questions": 0,  # Placeholder
    }


@router.get("/recent-activity")
async def get_recent_activity(
    current_user: User = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db)
):
    """Get recent activity for current user."""
    user_id = str(current_user.id)

    # Get recent test sessions
    result = await db.execute(
        select(TestSession)
        .where(TestSession.user_id == user_id)
        .order_by(TestSession.created_at.desc())
        .limit(5)
    )
    recent_tests = result.scalars().all()

    return {
        "recent_tests": [
            {
                "id": str(t.id),
                "mode": t.mode,
                "status": t.status,
                "created_at": t.created_at.isoformat() if t.created_at else None
            }
            for t in recent_tests
        ]
    }
